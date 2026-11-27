// HOI-46 B3 — Linear sync ngược: ticket claim/done trên DB room PHẢI sync
// Linear (Todo→In Progress→Done). 1 seam chung — mọi caller (poll insert,
// cron spawn = claim, monitorPrs merged = done) gọi syncLinearTicketState.
// Idempotent: kv dedupe per state (claim nguyên tử trước exec — sync 1 lần,
// exec lỗi KHÔNG retry vô hạn; sync thiếu chịu mất, log rõ). Fail-soft:
// lỗi orca CLI không văng ra — pipeline không bao giờ chết vì sync.
// Seams inject (pattern ticket-recycle.mjs) — KHÔNG gọi orca CLI trực tiếp
// trong test.
import { execFile } from 'node:child_process'
import { orcaCliEnv } from './orca-cli-bin.mjs'

// DB status → tên workflow state Linear. null = không sync ở seam này
// (blocked/canceled do ticket-recycle phụ trách 2 chiều riêng).
export function linearStateFor(status) {
  switch (status) {
    case 'queued': return 'Todo'
    case 'planning':
    case 'building':
    case 'review':
    case 'pr_open': return 'In Progress'
    case 'done': return 'Done'
    default: return null
  }
}

// kv dedupe key 1 lần/ticket/state — cùng pattern claim policy/rewake.
export function linearSyncKey(ticketId, state) {
  return 'linear.sync.' + ticketId + '.' + state
}

// Text comment mốc lên issue nguồn lúc done (PR link + merge — caller truyền
// prUrl từ ticket row; thiếu prUrl vẫn comment mốc done).
export function buildLinearDoneComment(ticket, room) {
  return '✅ Autonomy room #' + (room || '?') + ': ticket ' + ticket.identifier + ' done — '
    + (ticket.prUrl || 'PR: (pr_url trống)') + ' — sync ngược từ DB tickets.'
}

// Sync 1 ticket sang Linear theo opts.linearState (mặc định map từ status).
// opts: { linearState, room, commentText, kvGet, kvSet, kvClaim, runStatusSet,
// runComment, log }. Trả { ok, skipped, state, error? } — KHÔNG throw.
export async function syncLinearTicketState(ticket, opts = {}) {
  const state = opts.linearState || linearStateFor(ticket.status)
  if (!state || !ticket || !ticket.identifier) return { ok: true, skipped: true, state: null }
  const key = linearSyncKey(ticket.id, state)
  const kvClaim = opts.kvClaim
  const kvSet = opts.kvSet || (() => {})
  const log = opts.log || (() => {})
  try {
    if (typeof kvClaim === 'function') {
      if (kvClaim(key, String(Date.now())) !== true) return { ok: true, skipped: true, state }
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
    log('[linear-state] sync ' + ticket.identifier + ' → ' + state + ' lỗi: ' + ((e && e.message) || e))
    return { ok: false, skipped: false, state, error: (e && e.message) || String(e) }
  }
}

function defaultRunStatusSet(identifier, state) {
  return new Promise((resolve, reject) => {
    execFile(process.env.ORCA_BIN || 'orca', ['linear', 'status', 'set', identifier, '--to', state, '--json'],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout, stderr) => {
        if (e) return reject(new Error('orca linear status set fail: ' + (String(stderr || '').trim().split('\n').filter(Boolean).pop() || e.message)))
        resolve(stdout)
      })
  })
}

function defaultRunComment(identifier, text) {
  return new Promise((resolve, reject) => {
    execFile(process.env.ORCA_BIN || 'orca', ['linear', 'comment', 'add', identifier, text],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout, stderr) => {
        if (e) return reject(new Error('orca linear comment add fail: ' + (String(stderr || '').trim().split('\n').filter(Boolean).pop() || e.message)))
        resolve(stdout)
      })
  })
}
