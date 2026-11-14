// AUTONOMY PR pipeline (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 6, slice 4): review→pr_open + pr_url vào tickets DB + comment issue nguồn
// (seam — adapter đầy đủ là slice 6) + fail-safe blocked + giám sát merge.
// Pure lib: db + seams (viewPr) inject — KHÔNG gọi gh/network trực tiếp.
// KHÔNG auto-merge ở mọi nhánh (DoD S6): merge là human gate của CEO qua
// story-pr-checks — lib này chỉ ĐỌC state PR để chuyển done khi đã merged.
import { transitionTicket, getTicket } from './team-db.mjs'

// Branch per ticket (mục 6.1): feat/autonomy-<ticketid-lower> — sanitize ký tự
// ngoài a-z0-9- (branch git không nhận space/slash giữa chừng).
export function prBranchFor(ticket) {
  const raw = (ticket && (ticket.identifier || ticket.issueId)) || ''
  return 'feat/autonomy-' + String(raw).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
}

// Bracket DONE + reviewer ok (captain gọi): review→pr_open + pr_url/pr_state
// vào DB. Chỉ hợp lệ từ 'review' — state khác → throw fail-loud (không nuốt).
export function promoteTicketToPr(db, ticketId, { prUrl, prState = 'open' }) {
  const row = getTicket(db, ticketId)
  if (!row) throw new Error('promoteTicketToPr: không thấy ticket ' + ticketId)
  if (row.status !== 'review') {
    throw new Error('promoteTicketToPr: ticket ' + ticketId + ' đang ' + row.status + ' — chỉ promote từ review')
  }
  return transitionTicket(db, ticketId, 'pr_open', { prUrl, prState })
}

// PR tạo lỗi / CI đỏ (brief slice 4.3): review→blocked + lastError. NotifyRoom
// true đúng 1 lần — caller đăng tin READY-FOR-MANUAL-MERGE (CEO merge bằng tay;
// KHÔNG retry vô hạn — blocked là terminal, captain KHÔNG đụng lại).
export function blockTicketForPr(db, ticketId, errorMessage) {
  const row = getTicket(db, ticketId)
  if (!row) throw new Error('blockTicketForPr: không thấy ticket ' + ticketId)
  if (row.status === 'done' || row.status === 'blocked') {
    return { status: row.status, notifyRoom: false }
  }
  transitionTicket(db, ticketId, 'blocked', { lastError: errorMessage })
  return { status: 'blocked', notifyRoom: true }
}

// Text comment lên issue nguồn lúc pr_open (đăng qua adapter seam — slice 6
// đầy đủ; Linear: orca linear comment add).
export function buildPrCommentText(ticket, prUrl) {
  return '🎟 Autonomy: PR cho ' + ticket.identifier + ' ("' + ticket.title + '"): ' + prUrl
    + ' — KHÔNG auto-merge, CEO merge bằng tay sau khi xem story-pr-checks.'
}

// HOI-45 phần 2 — audit trail merge: poll thấy PR merged → comment 1 dòng đủ
// 4 trường {instance} {PR} tests {timestamp} vào issue nguồn. Pure — caller
// (monitorPrs) inject instance + CI summary; pipeline vẫn KHÔNG tự merge.
export function buildMergeAuditText(ticket, { instance, ci, prUrl, ts } = {}) {
  const at = new Date(ts || Date.now()).toISOString()
  return '✅ ' + (instance || 'unknown-instance') + ' merged ' + (prUrl || ticket.prUrl || '(pr_url trống)')
    + ' — tests: ' + (ci || 'không thu được (merge tay CEO)')
    + ' — ' + at + ' — ticket ' + ticket.identifier
}

// Giám sát PR (mục 4, cùng throttle poll): ticket pr_open → viewPr(ticket) →
// 'merged' (CEO đã merge) → done + prState merged; giá trị khác (open/…)
// giữ nguyên. Lỗi viewPr → skip ticket đó + log, KHÔNG crash tick.
export async function pollPrStates(db, room, { viewPr, log = () => {} }) {
  const rows = db.prepare("SELECT * FROM tickets WHERE room = ? AND status = 'pr_open'").all(room)
  const merged = []
  for (const r of rows) {
    const ticket = getTicket(db, r.id)
    try {
      const state = await viewPr(ticket)
      if (state === 'merged') {
        // DoD seam (HOI-25 slice 3): nhánh merged tự có chứng cứ PR merged.
        transitionTicket(db, ticket.id, 'done', { prState: 'merged', dod: { prMerged: true } })
        merged.push(getTicket(db, ticket.id))
        log('[autonomy-pr] ticket ' + ticket.identifier + ' pr_open → done (CEO merged)')
      }
    } catch (e) {
      log('[autonomy-pr] viewPr lỗi cho ' + ticket.identifier + ': ' + ((e && e.message) || e))
    }
  }
  return { merged }
}
