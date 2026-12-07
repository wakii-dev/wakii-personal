// BO-002A — Dependency state contract (plan §18.3): phân lớp 4 trạng thái
// §18.2 thay vì gộp "không đọc được" vào "không có blocker". Lớp contract
// MỚI, không đụng fail-open của autonomy-relations.mjs (legacy cron giữ
// nguyên §18.4): ở đây lỗi đọc Linear → {state:'unknown'}, không fail-open.
//
// Nguồn dependency: (1) Linear blockedBy inbound — qua autonomy-relations.mjs
// (blockersFromIssueJson + blockerIsActiveState dùng lại nguyên văn); (2)
// local tickets.depends_on comma-separated — tiền nhiệm chưa done = active.
// Nguồn KHÔNG áp dụng (ticket ngoài Linear, không khai báo depends_on) →
// 'not_required'; nguồn ÁP DỤNG nhưng đọc hỏng → 'unknown' + reason.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { blockersFromIssueJson, blockerIsActiveState } from './autonomy-relations.mjs'

const RATE_LIMIT_BIN = join(import.meta.dirname, '..', 'bin', 'linear-rate-limit')

// Contract (plan §18.3):
// @typedef {{state:'not_required'}} DependencyNotRequired
// @typedef {{state:'known', blockers:string[], checkedAt:number}} DependencyKnown
// @typedef {{state:'unknown', reason:string, checkedAt:number}} DependencyUnknown
// @typedef {DependencyNotRequired|DependencyKnown|DependencyUnknown} DependencyResult

// tickets.depends_on comma-separated ("HOI-40,HOI-42") → identifiers sạch.
export function parseDependsOn(raw) {
  if (typeof raw !== 'string') {
    return []
  }
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

// Shape `orca linear issue --json [--relations]` (giữ parse tương thích với
// parseIssuePayload của autonomy-relations — không export từ đó để file legacy
// đứng im): JSON hỏng / thiếu result → null (tín hiệu 'không đọc được').
function parseLinearResult(raw) {
  try {
    const result = JSON.parse(raw)?.result
    if (!result) {
      return null
    }
    return { issue: result.issue ?? null, relations: result.relations ?? [] }
  } catch {
    return null
  }
}

export function createDependencyReader({
  exec, // async (args[]) => stdout string — inject để test; prod spawn CLI
  resolveLocalTicket, // async (identifier) => {status}|null — tra tiền nhiệm local
  now = Date.now
} = {}) {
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
  return async function readDependency(ticket) {
    const checkedAt = now()
    const localDeps = parseDependsOn(ticket?.dependsOn)
    // Nguồn Linear chỉ áp dụng cho ticket có identifier; ngoài ra không "đọc
    // hỏng" mà không có nguồn Linear để đọc.
    const linearApplicable = typeof ticket?.identifier === 'string' && ticket.identifier !== ''

    // Linear unreadable → unknown (KHÔNG lẫn với 'không có blocker' §18.2).
    let linearBlockers = []
    if (linearApplicable) {
      const payload = parseLinearResult(
        await runCli(['linear', 'issue', ticket.identifier, '--json', '--relations'])
      )
      if (!payload) {
        return { state: 'unknown', reason: `linear unreadable for ${ticket.identifier}`, checkedAt }
      }
      linearBlockers = blockersFromIssueJson({ result: { relations: payload.relations } })
    }

    // Blocker Linear active khi state chưa completed/canceled; state không đọc
    // được → active (cùng tư thế an toàn legacy blockerIsActiveState(null)).
    const active = []
    for (const blockerId of linearBlockers) {
      const blocker = parseLinearResult(await runCli(['linear', 'issue', blockerId, '--json']))
      if (blockerIsActiveState(blocker?.issue?.state?.type ?? null)) {
        active.push(blockerId)
      }
    }

    // Local depends_on: tiền nhiệm chưa done = active; row không thấy (chưa
    // ingest) → active — chưa có chứng cứ done thì chưa gỡ chặn.
    for (const depId of localDeps) {
      const row = resolveLocalTicket ? await resolveLocalTicket(depId) : null
      if (!row || row.status !== 'done') {
        active.push(depId)
      }
    }

    if (!linearApplicable && localDeps.length === 0) {
      return { state: 'not_required' }
    }
    return { state: 'known', blockers: active, checkedAt }
  }
}
