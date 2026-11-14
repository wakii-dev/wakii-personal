// Tier 3 headless cron loop (CEO duyệt 14/11): quyết định mỗi tick cron chạy
// 7 phút/lần. Module thuần — bin autonomy-cron-run.sh đọc settings storage +
// tickets DB rồi gọi decideTick qua node. KHÔNG DB, KHÔNG process ở đây.
// Trạng thái ticket: terminal = done/blocked; active = queued/planning/
// building/review. attempts cap 2 → cap vào blockedIds (bin đánh dấu blocked),
// KHÔNG spawn lại (chống vòng lặp ticket chết).
export const ACTIVE_STATES = ['queued', 'planning', 'building', 'review']

// Thứ tự ưu tiên pick: việc mới (queued) trước việc đang dở (building) rồi
// planning/review — 1 ticket/lần chạy.
export const TICKET_PRIORITY = ['queued', 'building', 'planning', 'review']

export function eligibleTickets(tickets, maxAttempts = 2) {
  const active = (Array.isArray(tickets) ? tickets : []).filter((t) => ACTIVE_STATES.includes(t && t.status))
  const capped = active.filter((t) => (Number(t.attempts) || 0) >= maxAttempts)
  const eligible = active.filter((t) => (Number(t.attempts) || 0) < maxAttempts)
  return { eligible, capped }
}

// Pick ticket cao nhất: status theo TICKET_PRIORITY, trong cùng status cũ hơn trước.
export function pickTicket(eligible, priority = TICKET_PRIORITY) {
  return [...eligible].sort((a, b) => {
    const pa = priority.indexOf(a.status)
    const pb = priority.indexOf(b.status)
    if (pa !== pb) return pa - pb
    return (a.created_at || 0) - (b.created_at || 0)
  })[0] || null
}

// settings: đã normalize shape autonomy-settings.mjs. Trả:
//   off         — enabled=false → bin tự xóa cron entry + thoát (kill switch kép)
//   scope-empty — scope rỗng → thoát 0 work, GIỮ cron (scope là config chưa điền)
//   spawn       — có ticket eligible → bin spawn claude -p cho ticket (reset vòng trống)
//   idle        — hết việc, vòng trống chưa đủ → đếm tiếp
//   disband     — đủ maxEmpty vòng trống → bin tự xóa cron + post 🏖
export function decideTick({ settings, tickets, emptyCount = 0, maxEmpty = 3, maxAttempts = 2 } = {}) {
  if (!settings || settings.enabled !== true) return { action: 'off' }
  const ts = settings.taskSource || {}
  const hasScope = typeof ts.projectId === 'string' && ts.projectId.trim() !== ''
    || (Array.isArray(ts.stateIds) && ts.stateIds.length > 0)
  if (!hasScope) return { action: 'scope-empty', emptyCount }
  const { eligible, capped } = eligibleTickets(tickets, maxAttempts)
  if (eligible.length > 0) {
    return { action: 'spawn', ticket: pickTicket(eligible), blockedIds: capped.map((t) => t.id), emptyCount: 0 }
  }
  const next = (Number(emptyCount) || 0) + 1
  return {
    action: next >= maxEmpty ? 'disband' : 'idle',
    blockedIds: capped.map((t) => t.id),
    emptyCount: next,
  }
}
