// HOI-37 slice 1 — lane timeout cứng: building quá LANE_TIMEOUT_MIN phút →
// blocked + bàn giao (attempts+1). Module thuần — bin autonomy-cron-run.sh
// đọc tickets DB 'building' rồi gọi hàm này; KHÔNG DB, KHÔNG process ở đây.
// Idempotent: chỉ trả ticket đang 'building' — sau khi bin block, chạy tick
// kế không tìm thấy lại → không đếm đôi attempts.
// Ticket updated_at thiếu/<=0 (chưa có mốc nào) → BỎ QUA, không block
// (không có timestamp không thể kết luận stuck).
export function staleLaneTickets(tickets, nowMs, timeoutMin = 60) {
  const limitMs = timeoutMin * 60000
  return (Array.isArray(tickets) ? tickets : []).filter((t) => {
    if (!t || t.status !== 'building') {return false}
    const up = Number(t.updated_at)
    if (!Number.isFinite(up) || up <= 0) {return false}
    const upMs = up < 1e12 ? up * 1000 : up // DB lưu giây (unix epoch s) → ms
    return nowMs - upMs > limitMs
  })
}

// Wrapper cho bin: gate settings.enabled (toggle off → không đụng ticket)
// + trả mảng id thô cho bash loop.
export function staleLaneIds({ settings, tickets, nowMs = Date.now(), timeoutMin = 60 } = {}) {
  if (!settings || settings.enabled !== true) {return []}
  return staleLaneTickets(tickets, nowMs, timeoutMin).map((t) => t.id)
}
