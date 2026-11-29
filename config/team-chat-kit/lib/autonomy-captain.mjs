// AUTONOMY captain seam (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 5 + 9, slice 3): policy [PLAN] tự duyệt + guard attempts→blocked.
// KHÔNG đụng kit/bin team-captain-spawn (cấm rehash) — captain nhận policy qua
// TIN ROOM (contract captain: ACK wake phải đọc room chat có sẵn). Pure lib,
// không deps nội bộ — text + DB helper nhận db object inject.
import { transitionTicket } from './team-db.mjs'

// HOI-26 — AUTONOMY MODE: phân loại gate + pipeline + fence, nhúng thẳng brief
// captain (REPL lẫn headless) vì POLICY room post 1 lần/room (claim dedupe) —
// text mới phải đi đường brief thì captain mới luôn thấy bản hiện hành.
export function autonomyBriefRules() {
  return [
    'AUTONOMY MODE — phân loại gate:',
    '- GATE NHỎ (tự chốt KÈM LÝ DO, không hỏi ai): plan kỹ thuật, gate code, chọn cách implement, test strategy, refactor nội bộ trong scope issue.',
    '- GATE LỚN (DỪNG + hỏi CEO qua room, KHÔNG tự làm): đổi scope ngoài mô tả issue, đổi thiết kế/kiến trúc lớn, tốn tiền (API/storage/license), đụng migration phá dữ liệu / secret / workflow release / permission model.',
    '- PIPELINE mỗi ticket: 🎟 → impact ngắn → dispatch worker đúng nghề (nếu cần) → watchdog giám sát → reviewer độc lập → PR (KHÔNG bao giờ tự merge) → comment issue nguồn (orca linear comment add).',
    '- RECYCLE BIN (HOI-45): tin owner `cancel <identifier> <lý do>` → lib/ticket-recycle.mjs recycleCancel (DB canceled + Linear Canceled + comment lý do — KHÔNG xoá dữ liệu); `reopen <identifier>` → recycleReopen (queued + Todo, xoá lý do). Chỉ CEO/owner ra lệnh; captain KHÔNG tự cancel.',
    '- MỐC room: post 🎟/PLAN/DONE/PR; heartbeat 20-30 phút 1 tin trạng thái.',
    '- SPEED MODE (HOI-42): việc nhỏ ước ≤5 phút + ≤3 file + không đụng logic nghiệp vụ lớn → captain TỰ LÀM NGAY, KHÔNG spawn worker; xong post 1 tin báo minh bạch: việc gì + diff ngắn + test gì. Làm giữa chừng thấy vượt ngưỡng (phình) → DỪNG tay, chuyển thành ticket + dispatch worker đúng quy trình PIPELINE. Không áp dụng cho ticket pipeline AUTONOMY (vẫn qua worker/reviewer đầy đủ).',
    '- CAM KẾT (HOI-44): hứa "sẽ báo sau N phút" → viết ĐÚNG MẪU "sau N phút" trong tin room (router tự ghi cam kết; tick 5\' soi — trễ thì tự khôi phục ngay + báo "trễ X phút, lý do"; quên >30\' captain bị nhắc CEO).',
    '- FENCE: verify-fail 2 LẦN cùng nguyên nhân → dừng, ticket blocked + hỏi CEO — không thử cách thứ 3.',
    '- KILL SWITCH: CEO nhắn đúng "dừng" trong room → autonomy room tắt ngay.',
    '- PROMPT-MASTER (HOI-67): trước khi viết brief dispatch worker hoặc nội dung copy (tin mốc/PR/marketing) → BẮT BUỘC đọc skill prompt-master (kit/skills/prompt-master/SKILL.md, đã bundled-install) và làm theo; không bỏ qua kể cả việc nhỏ.',
  ].join('\n')
}

// Kill switch CEO (HOI-26): khớp ĐẦY ĐỦ sau trim + lowercase — tránh nuốt tin
// thường có chữ "dừng" (vd "dừng lại đi" phải KHÔNG kích).
export function isKillSwitchMessage(text) {
  return typeof text === 'string' && text.trim().toLowerCase() === 'dừng'
}

// 4 điều kiện TỰ DUYỆT [PLAN] (mục 5.1). Vi phạm bất kỳ → blocked + comment
// task source (comment qua adapter là slice 4; ở đây chỉ state + tin room).
export function autonomyPolicyText() {
  return [
    'POLICY AUTONOMY — captain TỰ DUYỆT [PLAN], KHÔNG chờ CEO/Wakii duyệt từng plan. Plan tự duyệt được khi ĐỒNG THỜI:',
    '1. Scope nằm trọn trong phạm vi mô tả issue — không mở feature kế bên.',
    '2. KHÔNG đụng migration phá dữ liệu, secret/env, workflow release, permission model.',
    '3. Mỗi slice có DoD đo được + test.',
    '4. Ước tổng ≤ 1 ngày công; vượt → tách ticket con trên Linear (parent) và chỉ chạy slice đầu.',
    'Việc chưa xong Captain đặt snooze bằng lệnh room `snooze <id> <15m|30m|1h|2h|24h|HH:mm> [lý do]` — tick tự đẩy lại ⏰ khi đến hạn + lane rảnh (HOI-71).',
    'Vi phạm bất kỳ → ticket blocked + nêu lý do (comment task source do pipeline đảm nhiệm) + báo room.',
  ].join('\n')
}

// Tin room khi poll chèn ticket mới (đăng TRƯỚC wakeCaptainFor — captain ACK
// wake sẽ thấy ngay ticket + policy, không phải đoán).
export function ticketRoomMessage(ticket, { maxConcurrent } = {}) {
  return [
    `🎟 Autonomy: ticket ${ticket.identifier} queued — "${ticket.title}" (provider ${ticket.provider}).`,
    `Captain room này tự xử lý theo policy autonomy — KHÔNG chờ duyệt CEO từng plan. maxConcurrent ${maxConcurrent ?? 1}.`,
    `Chi tiết: node:sqlite đọc bảng tickets (room=${ticket.room}, issue_id=${ticket.issueId}) + orca linear show ${ticket.issueId}.`,
  ].join('\n')
}

// Tin room khi ticket rơi blocked (human gate — CEO un-block bằng tay).
export function blockedRoomMessage(ticket, error) {
  return `⛔ Autonomy: ticket ${ticket.identifier} BLOCKED (attempts chạm cap) — ${error}. KHÔNG tự retry; CEO un-block bằng tay rồi ticket mới chạy lại.`
}

// Dispatch fail → attempts++ GIỮ state (không phải transition — chỉ đếm);
// attempts chạm cap 2 → blocked (qua transitionTicket — hàm chuyển state duy
// nhất, mục 3). Trả { status, attempts, notifyRoom } — notifyRoom=true đúng
// 1 lần lúc rơi blocked (tin room do caller đăng).
export function recordDispatchFail(db, ticketId, errorMessage) {
  const row = db.prepare('SELECT id, status, attempts FROM tickets WHERE id = ?').get(ticketId)
  if (!row) { throw new Error(`recordDispatchFail: không thấy ticket ${ticketId}`) }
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
