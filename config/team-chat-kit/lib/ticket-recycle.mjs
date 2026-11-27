// HOI-45 phần 3 — ticket recycle bin: lệnh room `cancel <identifier> <lý do>` /
// `reopen <identifier>` → state canceled 2 chiều DB tickets + Linear (status set
// + comment lý do). KHÔNG xoá dữ liệu; chỉ CEO/owner ra lệnh (router chỉ chuyển
// tiếp tin owner — captain gọi lib này). Seams inject — KHÔNG gọi orca CLI trực
// tiếp trong lib (test scripted).
import { execFile } from 'node:child_process'
import { orcaCliEnv } from './orca-cli-bin.mjs'
import { cancelTicket, reopenTicket, getTicket } from './team-db.mjs'

// Parse 1 tin room thành lệnh recycle. Trả null khi không khớp — caller bỏ qua.
// `cancel HOI-27 trùng HOI-33` / `reopen HOI-27`.
export function parseRecycleCommand(text) {
  const t = String(text || '').trim()
  let m = t.match(/^cancel\s+([A-Za-z][A-Za-z0-9._-]*)\s+([\s\S]+)$/)
  if (m) return { action: 'cancel', identifier: m[1], reason: m[2].trim() }
  m = t.match(/^reopen\s+([A-Za-z][A-Za-z0-9._-]*)\s*$/)
  if (m) return { action: 'reopen', identifier: m[1], reason: '' }
  return null
}

// Tên workflow state Linear 2 chiều — ghi đè qua opts cho workspace khác tên.
const DEFAULT_LINEAR_STATES = { canceled: 'Canceled', reopen: 'Todo' }

// Cancel: DB (fail-loud terminal) TRƯỚC rồi Linear (status set + comment lý do).
// Linear lỗi → trả linearOk:false (DB đã canceled — caller log, KHÔNG ném để
// tick/captain không crash; comment retry là trách nhiệm caller nếu cần).
export async function recycleCancel(db, identifier, reason, opts = {}) {
  const states = { ...DEFAULT_LINEAR_STATES, ...opts.linearStates }
  const ticket = cancelTicket(db, identifier, reason)
  const runStatusSet = opts.runStatusSet || defaultRunStatusSet
  const runComment = opts.runComment || defaultRunComment
  let linearOk = true
  try {
    await runStatusSet(identifier, states.canceled)
    await runComment(identifier, '🗑 ' + (opts.actor || 'CEO') + ' canceled qua room: ' + (reason || '(không có lý do)') + ' — reopen bằng lệnh `reopen ' + identifier + '`.')
  } catch (e) {
    linearOk = false
    if (opts.log) opts.log('[ticket-recycle] linear cancel ' + identifier + ' lỗi: ' + ((e && e.message) || e))
  }
  return { ticket, linearOk }
}

// Reopen: DB canceled → queued + Linear về state reopen (Todo mặc định) + comment.
export async function recycleReopen(db, identifier, opts = {}) {
  const states = { ...DEFAULT_LINEAR_STATES, ...opts.linearStates }
  const ticket = reopenTicket(db, identifier)
  const runStatusSet = opts.runStatusSet || defaultRunStatusSet
  const runComment = opts.runComment || defaultRunComment
  let linearOk = true
  try {
    await runStatusSet(identifier, states.reopen)
    await runComment(identifier, '♻️ ' + (opts.actor || 'CEO') + ' reopened — lý do cancel đã xoá, ticket xét lại từ queued.')
  } catch (e) {
    linearOk = false
    if (opts.log) opts.log('[ticket-recycle] linear reopen ' + identifier + ' lỗi: ' + ((e && e.message) || e))
  }
  return { ticket, linearOk }
}

// Tiện dụng đọc lại ticket theo identifier (caller hiển thị state sau lệnh).
export function ticketByIdentifier(db, identifier) {
  return getTicket(db, (db.prepare('SELECT id FROM tickets WHERE identifier = ?').get(identifier) || {}).id)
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
