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
  return `feat/autonomy-${String(raw)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')}`
}

// Bracket DONE + reviewer ok (captain gọi): review→pr_open + pr_url/pr_state
// vào DB. Chỉ hợp lệ từ 'review' — state khác → throw fail-loud (không nuốt).
export function promoteTicketToPr(db, ticketId, { prUrl, prState = 'open' }) {
  const row = getTicket(db, ticketId)
  if (!row) {
    throw new Error(`promoteTicketToPr: không thấy ticket ${ticketId}`)
  }
  if (row.status !== 'review') {
    throw new Error(
      `promoteTicketToPr: ticket ${ticketId} đang ${row.status} — chỉ promote từ review`
    )
  }
  return transitionTicket(db, ticketId, 'pr_open', { prUrl, prState })
}

// PR tạo lỗi / CI đỏ (brief slice 4.3): review→blocked + lastError. NotifyRoom
// true đúng 1 lần — caller đăng tin READY-FOR-MANUAL-MERGE (CEO merge bằng tay;
// KHÔNG retry vô hạn — blocked là terminal, captain KHÔNG đụng lại).
export function blockTicketForPr(db, ticketId, errorMessage) {
  const row = getTicket(db, ticketId)
  if (!row) {
    throw new Error(`blockTicketForPr: không thấy ticket ${ticketId}`)
  }
  if (row.status === 'done' || row.status === 'blocked') {
    return { status: row.status, notifyRoom: false }
  }
  transitionTicket(db, ticketId, 'blocked', { lastError: errorMessage })
  return { status: 'blocked', notifyRoom: true }
}

// Text comment lên issue nguồn lúc pr_open (đăng qua adapter seam — slice 6
// đầy đủ; Linear: orca linear comment add).
export function buildPrCommentText(ticket, prUrl) {
  return `🎟 Autonomy: PR cho ${ticket.identifier} ("${ticket.title}"): ${
    prUrl
  } — KHÔNG auto-merge, CEO merge bằng tay sau khi xem story-pr-checks.`
}

// HOI-45 phần 2 — audit trail merge: poll thấy PR merged → comment 1 dòng đủ
// 4 trường {instance} {PR} tests {timestamp} vào issue nguồn. Pure — caller
// (monitorPrs) inject instance + CI summary; pipeline vẫn KHÔNG tự merge.
export function buildMergeAuditText(ticket, { instance, ci, prUrl, ts } = {}) {
  const at = new Date(ts || Date.now()).toISOString()
  return `✅ ${instance || 'unknown-instance'} merged ${
    prUrl || ticket.prUrl || '(pr_url trống)'
  } — tests: ${ci || 'không thu được (merge tay CEO)'} — ${at} — ticket ${ticket.identifier}`
}

// HOI-46 B2 — quality gate PR: pipeline KHÔNG bao giờ tự merge — gate chỉ
// ĐÁNH DẤU ready khi CI xanh + ≥1 review APPROVED. Input = dữ liệu gh đã fetch
// (caller fail-soft: gh lỗi → rollup/reviews null). Trả {action, reason}:
// 'ready' | 'blocked' (CI đỏ / change request) | 'wait' (chưa đủ — giữ nguyên).
export function prGateDecision(info = {}) {
  const { rollup, reviews } = info || {}
  if (!rollup) {
    return { action: 'wait', reason: 'gate: CI/reviews không thu được (gh lỗi)' }
  }
  if (rollup.fail > 0) {
    return { action: 'blocked', reason: `gate: CI đỏ (${rollup.fail} check fail)` }
  }
  if (rollup.pending > 0) {
    return { action: 'wait', reason: `gate: CI đang chạy (${rollup.pending} pending)` }
  }
  if (!rollup.total) {
    return { action: 'wait', reason: 'gate: chưa có check nào' }
  }
  if (!reviews) {
    return { action: 'wait', reason: 'gate: reviews không thu được' }
  }
  if (reviews.includes('CHANGES_REQUESTED')) {
    return { action: 'blocked', reason: 'gate: review CHANGES_REQUESTED' }
  }
  if (!reviews.includes('APPROVED')) {
    return { action: 'wait', reason: 'gate: chưa có review APPROVED' }
  }
  return { action: 'ready', reason: 'CI xanh + review APPROVED' }
}

// HOI-46 B2 — comment "PR ready" lên issue nguồn khi gate đủ (seam comment
// pr_open sẵn có của caller; 1 lần/ticket do caller dedupe).
export function buildPrReadyText(ticket, prUrl) {
  return `✅ PR ready cho ${ticket.identifier} ("${ticket.title}"): ${
    prUrl || ticket.prUrl || '(pr_url trống)'
  } — CI xanh + có review APPROVED. KHÔNG auto-merge, CEO merge bằng tay.`
}

// Giám sát PR (mục 4, cùng throttle poll): ticket pr_open → viewPr(ticket) →
// 'merged' (CEO đã merge) → done + prState merged; giá trị khác (open/…)
// giữ nguyên. Lỗi viewPr → skip ticket đó + log, KHÔNG crash tick.
// HOI-53 mục 4 — rule encoded: pr_state='merged' đã có trong DB → flip done
// KHÔNG cần gọi gh (seam ghViewPrState lỗi/c repo không chết luồng). Idempotent:
// transition pr_open→done chạy 1 lần, canTransition chặn done→done. announce
// seam (optional) đăng 1 tin room cho mỗi flip — nguồn tin = flip thật.
export async function pollPrStates(db, room, { viewPr, announce = null, log = () => {} }) {
  // HOI-57 seam 1: cả ticket blocked CÓ pr_url — PR merged sau khi blocked vẫn
  // phải flip done (blocked là terminal nhưng đây là chứng cứ merge thật).
  const rows = db
    .prepare(
      "SELECT * FROM tickets WHERE room = ? AND (status = 'pr_open' OR (status = 'blocked' AND pr_url IS NOT NULL))"
    )
    .all(room)
  const merged = []
  for (const r of rows) {
    const ticket = getTicket(db, r.id)
    const wasBlocked = ticket.status === 'blocked'
    try {
      // DB-first: merged đã soi ở tick trước thì gh không cần hỏi lại.
      const state = ticket.prState === 'merged' ? 'merged' : await viewPr(ticket)
      if (state === 'merged') {
        // DoD seam (HOI-25 slice 3): nhánh merged tự có chứng cứ PR merged.
        transitionTicket(db, ticket.id, 'done', { prState: 'merged', dod: { prMerged: true } })
        merged.push(getTicket(db, ticket.id))
        log(
          `[autonomy-pr] ticket ${ticket.identifier}${
            wasBlocked
              ? ' blocked → done (PR merged sau khi blocked)'
              : ' pr_open → done (CEO merged)'
          }`
        )
        if (announce) {
          try {
            await announce(
              room,
              wasBlocked
                ? `${ticket.identifier} blocked → done (PR merged sau khi blocked)`
                : `${ticket.identifier} pr_open → done — PR merged (${ticket.prUrl || 'pr_url trống'})`
            )
          } catch (e) {
            log(`[autonomy-pr] announce merged ${ticket.identifier} lỗi: ${(e && e.message) || e}`)
          }
        }
      }
    } catch (e) {
      log(`[autonomy-pr] viewPr lỗi cho ${ticket.identifier}: ${(e && e.message) || e}`)
    }
  }
  return { merged }
}
