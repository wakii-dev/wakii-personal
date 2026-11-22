// Autonomy v2 SLICE 2 — pure helpers hand-off bot-driven (thay spawnHeadless
// claude -p bằng tin hand-off @bot trong room; spec /tmp/spec-autonomy-v2-impl.md).
// Router skip role bot/system (bot-mention-tick-section.ts) → tin hand-off đi
// với sender whitelist AUTONOMY_SENDER; text mang marker id=<ticketId> để fail
// path (host turn-end) đọc lại ticket không phải parse tự do.

export const AUTONOMY_SENDER = 'autonomy'

// Fallback v1: env ORCA_AUTONOMY_V1_SPAWN=1 → spawnHeadlessCaptain như cũ
// (kill switch không xoá v1). Mặc định hand-off (v2).
export function autonomyRunMode(env = process.env) {
  return env.ORCA_AUTONOMY_V1_SPAWN === '1' ? 'legacy' : 'handoff'
}

// Tin hand-off vào room: @bot (router route đúng ghế theo seat map) + identifier
// người đọc + marker id= máy đọc + room cho provenance bot turn.
// HOI-77 tầng 1: bắt bot post MILESTONE ngắn khi đổi giai đoạn giữa turn
// ('🔧 <tên>: đang <việc>') — hết hộp đen giữa tin nhận việc và tin DONE.
export function autonomyHandoffText(ticket, botName, room) {
  return `@${botName} nhiệm vụ ${ticket.identifier} id=${ticket.id} room #${room} — tự động ĐÃ DUYỆT (autonomy), làm trong worktree room, update tickets DB qua team-chat CLI khi đổi mốc, post 1 tin mốc khi xong. Giữa turn: khi đổi giai đoạn (bắt đầu đọc code / tìm ra root cause / bắt đầu sửa / mở PR...) post 1 tin ngắn '🔧 ${botName}: đang <việc>' vào room — không đợi DONE, không spam (mỗi mốc 1 dòng).`
}

// Marker id= từ tin hand-off; null khi tin không phải hand-off autonomy.
export function autonomyTicketIdFromText(text) {
  const m = /\bid=([A-Za-z0-9_-]+)/.exec(String(text || ''))
  return m ? m[1] : null
}

// Ghế đầu có tên trong seat map room — vai ticket ↔ bot đọc SOUL trong turn.
export function pickBotName(seats) {
  const first = (Array.isArray(seats) ? seats : []).find(
    (s) => s && typeof s.name === 'string' && s.name.trim() !== ''
  )
  return first ? first.name : null
}
