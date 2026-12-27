// linear-state — (c) Linear issue state cho panel chat.
//
// linearState(issueId) → {identifier, title, state, url, updatedAt}
// - Gọi `orca linear issue <id> --json` qua spawnSync, bọc trong bin
//   linear-rate-limit (`run`) — lỗi khớp signature rate-limit → exit 3.
// - FAIL-OPEN: Linear lỗi bất kỳ (rate-limit, exit khác, JSON hỏng, spawn lỗi)
//   → {state:'unavailable', reason} — KHÔNG crash.
// - Cache in-memory 60s theo issueId để pollPanel không gọi Linear mỗi nhịp.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE_LIMIT_BIN = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '..',
  'bin',
  'linear-rate-limit'
)
const CACHE_TTL_MS = 60_000
const cache = new Map()

export function linearState(issueId, opts = {}) {
  const now = opts.now ?? Date.now
  const spawn = opts.spawnSync ?? defaultSpawn
  const hit = cache.get(issueId)
  if (hit && now() - hit.at < CACHE_TTL_MS) {
    return hit.value
  }
  const value = fetchLinearState(issueId, spawn)
  if (value.state !== 'unavailable') {
    cache.set(issueId, { at: now(), value })
  } // lỗi không cache — poll kế thử lại
  return value
}

export function clearLinearStateCache() {
  cache.clear()
}

function defaultSpawn(cmd, args) {
  return spawnSync(cmd, args, { encoding: 'utf8', timeout: 10_000 })
}

function fetchLinearState(issueId, spawn) {
  if (!issueId || typeof issueId !== 'string') {
    return unavailable('missing-issue-id')
  }
  // Đang cooldown rate-limit máy-level → không gọi Linear
  if (isRateLimited(spawn)) {
    return unavailable('rate-limited')
  }
  let res
  try {
    res = spawn(RATE_LIMIT_BIN, [
      'run',
      '--bin',
      'linear-state',
      '--',
      'orca',
      'linear',
      'issue',
      issueId,
      '--json'
    ])
  } catch {
    return unavailable('spawn-failed')
  }
  // Bin rate-limit không có trên đĩa (kit mới port) → gọi thẳng orca
  if (res && res.error && res.error.code === 'ENOENT') {
    try {
      res = spawn('orca', ['linear', 'issue', issueId, '--json'])
    } catch {
      return unavailable('spawn-failed')
    }
  }
  if (!res || res.error || res.status !== 0) {
    return unavailable(
      res && res.status === 3
        ? 'rate-limited'
        : `exit-${res && typeof res.status === 'number' ? res.status : 'unknown'}`
    )
  }
  let payload
  try {
    payload = JSON.parse(res.stdout)
  } catch {
    return unavailable('bad-json')
  }
  const issue = payload && payload.ok && payload.result ? payload.result.issue : null
  if (!issue) {
    return unavailable('no-issue')
  }
  return {
    identifier: issue.identifier ?? issueId,
    title: issue.title ?? '',
    state:
      typeof issue.state === 'object' && issue.state !== null
        ? issue.state.name
        : (issue.state ?? 'unknown'),
    url: issue.url ?? '',
    updatedAt: issue.updatedAt ?? null
  }
}

function isRateLimited(spawn) {
  try {
    const res = spawn(RATE_LIMIT_BIN, ['check'])
    return Boolean(res && res.status === 3)
  } catch {
    return false
  }
}

function unavailable(reason) {
  return { state: 'unavailable', reason }
}

// ── HOI-59 SF-3 — sync ngược ticket → Linear (verbatim copy từ plugin lib,
// cùng tên file 2 vai trò: phần trên là issue-state fetch cho panel, phần này
// là seam cron/poll/done gọi syncLinearTicketState — kv dedupe claim nguyên tử).
import { execFile } from 'node:child_process'
import { orcaCliEnv } from './orca-cli-bin.mjs'

// DB status → tên workflow state Linear. null = không sync ở seam này
// (blocked/canceled do ticket-recycle phụ trách 2 chiều riêng).
export function linearStateFor(status) {
  switch (status) {
    case 'queued':
      return 'Todo'
    case 'planning':
    case 'building':
    case 'review':
    case 'pr_open':
      return 'In Progress'
    case 'done':
      return 'Done'
    default:
      return null
  }
}

// kv dedupe key 1 lần/ticket/state — cùng pattern claim policy/rewake.
export function linearSyncKey(ticketId, state) {
  return `linear.sync.${ticketId}.${state}`
}

// Text comment mốc lên issue nguồn lúc done (PR link + merge — caller truyền
// prUrl từ ticket row; thiếu prUrl vẫn comment mốc done).
export function buildLinearDoneComment(ticket, room) {
  return `✅ Autonomy room #${room || '?'}: ticket ${ticket.identifier} done — ${
    ticket.prUrl || 'PR: (pr_url trống)'
  } — sync ngược từ DB tickets.`
}

// Sync 1 ticket sang Linear theo opts.linearState (mặc định map từ status).
// opts: { linearState, room, commentText, kvGet, kvSet, kvClaim, runStatusSet,
// runComment, log }. Trả { ok, skipped, state, error? } — KHÔNG throw.
export async function syncLinearTicketState(ticket, opts = {}) {
  const state = opts.linearState || linearStateFor(ticket.status)
  if (!state || !ticket || !ticket.identifier) {
    return { ok: true, skipped: true, state: null }
  }
  const key = linearSyncKey(ticket.id, state)
  const kvClaim = opts.kvClaim
  const kvSet = opts.kvSet || (() => {})
  const log = opts.log || (() => {})
  try {
    if (typeof kvClaim === 'function') {
      if (kvClaim(key, String(Date.now())) !== true) {
        return { ok: true, skipped: true, state }
      }
    }
    const runStatusSet = opts.runStatusSet || defaultRunStatusSet
    await runStatusSet(ticket.identifier, state)
    kvSet(key, String(Date.now()))
    if (opts.commentText) {
      const runComment = opts.runComment || defaultRunComment
      await runComment(ticket.issueId || ticket.identifier, opts.commentText)
    }
    return { ok: true, skipped: false, state }
  } catch (e) {
    log(`[linear-state] sync ${ticket.identifier} → ${state} lỗi: ${(e && e.message) || e}`)
    return { ok: false, skipped: false, state, error: (e && e.message) || String(e) }
  }
}

function defaultRunStatusSet(identifier, state) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'status', 'set', identifier, '--to', state, '--json'],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear status set fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        resolve(stdout)
      }
    )
  })
}

function defaultRunComment(identifier, text) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'comment', 'add', identifier, text],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear comment add fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        resolve(stdout)
      }
    )
  })
}
