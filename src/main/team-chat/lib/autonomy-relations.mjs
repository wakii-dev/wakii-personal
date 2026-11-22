// Autonomy v2 SLICE 3 — relations DAG nạp TẠI CALLER (decideTick thuần cấm
// network): qua `orca linear issue <identifier> --json --relations` bọc bin
// linear-rate-limit (cùng pattern linear-state.mjs). Blocker = relation
// inbound 'blockedBy'; blocker ACTIVE khi state.type chưa completed/canceled
// (state tra 1 call/blocker). Cache TTL 5' tránh spam GraphQL; fail-open lỗi
// bất kỳ → {} (không chặn claim oan — DAG là tối ưu, không phải hàng rào).
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const RATE_LIMIT_BIN = join(import.meta.dirname, '..', 'bin', 'linear-rate-limit')

// inbound blockedBy identifiers từ payload `orca linear issue --json --relations`
// (shape {result: {relations: LinearIssueRelation[]}}); JSON hỏng → [].
export function blockersFromIssueJson(payload) {
  try {
    const rels = payload?.result?.relations
    if (!Array.isArray(rels)) {
      return []
    }
    return rels
      .filter(
        (r) =>
          r &&
          r.relationship === 'blockedBy' &&
          r.direction === 'inbound' &&
          r.relatedIssue &&
          typeof r.relatedIssue.identifier === 'string'
      )
      .map((r) => r.relatedIssue.identifier)
  } catch {
    return []
  }
}

// state.type Linear: backlog/unstarted/started = đang sống; completed/canceled
// = hết chặn. Không biết state → an toàn coi đang chặn.
export function blockerIsActiveState(stateType) {
  if (stateType === 'completed' || stateType === 'canceled') {
    return false
  }
  return true
}

function parseIssuePayload(raw) {
  try {
    const result = JSON.parse(raw)?.result
    if (!result) {
      return null
    }
    // CLI payload: issue ở result.issue, relations ở result.relations (không
    // lồng trong issue) — giữ cả hai để tra blocker state + DAG 1 pass.
    return { ...result.issue, relations: result.relations ?? [] }
  } catch {
    return null
  }
}

export function createRelationsReader({
  exec, // async (args[]) => stdout string — inject để test; prod spawn CLI
  ttlMs = 5 * 60_000,
  now = Date.now
} = {}) {
  // Cache per identifier: issue JSON (relations khi cần, state khi chỉ tra
  // blocker) TTL 5' — 2 dạng payload chung 1 cache theo identifier.
  const cache = new Map() // identifier → {at, issue}
  const runCli = async (args) => {
    if (exec) {
      return await exec(args)
    }
    const res = spawnSync(RATE_LIMIT_BIN, ['run', '--bin', 'linear-state', '--', 'orca', ...args], {
      encoding: 'utf8',
      timeout: 10_000
    })
    return res && !res.error && res.status === 0 ? res.stdout : ''
  }
  const readIssue = async (identifier, withRelations) => {
    const hit = cache.get(identifier)
    if (hit && now() - hit.at < ttlMs) {
      return hit.issue
    }
    const issue = parseIssuePayload(
      await runCli([
        'linear',
        'issue',
        identifier,
        '--json',
        ...(withRelations ? ['--relations'] : [])
      ])
    )
    cache.set(identifier, { at: now(), issue })
    return issue
  }
  return async function readBlockedBy(tickets) {
    const blockedBy = {}
    for (const ticket of Array.isArray(tickets) ? tickets : []) {
      if (!ticket || ticket.status !== 'queued' || typeof ticket.identifier !== 'string') {
        continue
      }
      const issue = await readIssue(ticket.identifier, true)
      const blockers = blockersFromIssueJson({ result: { relations: issue?.relations ?? [] } })
      const active = []
      for (const blockerId of blockers) {
        const blocker = await readIssue(blockerId, false)
        if (blockerIsActiveState(blocker?.state?.type ?? null)) {
          active.push(blockerId)
        }
      }
      if (active.length > 0) {
        blockedBy[ticket.id] = active
      }
    }
    return blockedBy
  }
}
