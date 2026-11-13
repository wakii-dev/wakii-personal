// AUTONOMY captain seam (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 5 + 9, slice 3): policy [PLAN] tự duyệt + guard attempts→blocked.
// KHÔNG đụng kit/bin team-captain-spawn (cấm rehash) — captain nhận policy qua
// TIN ROOM (contract captain: ACK wake phải đọc room chat có sẵn). Pure lib,
// không deps nội bộ — text + DB helper nhận db object inject.
import { transitionTicket } from './team-db.mjs'

// 4 điều kiện TỰ DUYỆT [PLAN] (mục 5.1). Vi phạm bất kỳ → blocked + comment
// task source (comment qua adapter là slice 4; ở đây chỉ state + tin room).
export function autonomyPolicyText() {
  return [
    'POLICY AUTONOMY — captain TỰ DUYỆT [PLAN], KHÔNG chờ CEO/Wakii duyệt từng plan. Plan tự duyệt được khi ĐỒNG THỜI:',
    '1. Scope nằm trọn trong phạm vi mô tả issue — không mở feature kế bên.',
    '2. KHÔNG đụng migration phá dữ liệu, secret/env, workflow release, permission model.',
    '3. Mỗi slice có DoD đo được + test.',
    '4. Ước tổng ≤ 1 ngày công; vượt → tách ticket con trên Linear (parent) và chỉ chạy slice đầu.',
    'Vi phạm bất kỳ → ticket blocked + nêu lý do (comment task source do pipeline đảm nhiệm) + báo room.',
  ].join('\n')
}

// Tin room khi poll chèn ticket mới (đăng TRƯỚC wakeCaptainFor — captain ACK
// wake sẽ thấy ngay ticket + policy, không phải đoán).
export function ticketRoomMessage(ticket, { maxConcurrent } = {}) {
  return [
    '🎟 Autonomy: ticket ' + ticket.identifier + ' queued — "' + ticket.title + '" (provider ' + ticket.provider + ').',
    'Captain room này tự xử lý theo policy autonomy — KHÔNG chờ duyệt CEO từng plan. maxConcurrent ' + (maxConcurrent ?? 1) + '.',
    'Chi tiết: node:sqlite đọc bảng tickets (room=' + ticket.room + ', issue_id=' + ticket.issueId + ') + orca linear show ' + ticket.issueId + '.',
  ].join('\n')
}

// Tin room khi ticket rơi blocked (human gate — CEO un-block bằng tay).
export function blockedRoomMessage(ticket, error) {
  return '⛔ Autonomy: ticket ' + ticket.identifier + ' BLOCKED (attempts chạm cap) — ' + error
    + '. KHÔNG tự retry; CEO un-block bằng tay rồi ticket mới chạy lại.'
}

// Dispatch fail → attempts++ GIỮ state (không phải transition — chỉ đếm);
// attempts chạm cap 2 → blocked (qua transitionTicket — hàm chuyển state duy
// nhất, mục 3). Trả { status, attempts, notifyRoom } — notifyRoom=true đúng
// 1 lần lúc rơi blocked (tin room do caller đăng).
export function recordDispatchFail(db, ticketId, errorMessage) {
  const row = db.prepare('SELECT id, status, attempts FROM tickets WHERE id = ?').get(ticketId)
  if (!row) throw new Error('recordDispatchFail: không thấy ticket ' + ticketId)
  if (row.status === 'done' || row.status === 'blocked') {
    return { status: row.status, attempts: row.attempts, notifyRoom: false } // terminal — no-op
  }
  const attempts = row.attempts + 1
  if (attempts >= 2) {
    // transitionTicket không đếm attempts khi vào blocked (chỉ building mới
    // đếm) — set attempts=cap thủ công SAU transition (field, không phải state).
    transitionTicket(db, ticketId, 'blocked', { lastError: errorMessage })
    db.prepare('UPDATE tickets SET attempts = ?, updated_at = ? WHERE id = ?').run(attempts, Date.now(), ticketId)
    return { status: 'blocked', attempts, notifyRoom: true }
  }
  db.prepare('UPDATE tickets SET attempts = ?, last_error = COALESCE(?, last_error), updated_at = ? WHERE id = ?')
    .run(attempts, errorMessage, Date.now(), ticketId)
  return { status: row.status, attempts, notifyRoom: false }
}
