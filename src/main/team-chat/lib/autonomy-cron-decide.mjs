// Tier 3 headless cron loop (CEO duyệt 14/11): quyết định mỗi tick cron chạy
// 7 phút/lần. Module thuần — bin autonomy-cron-run.sh đọc settings storage +
// tickets DB rồi gọi decideTick qua node. KHÔNG DB, KHÔNG process ở đây.
// Trạng thái ticket: terminal = done/blocked; active = queued/planning/
// building/review. attempts cap 2 → cap vào blockedIds (bin đánh dấu blocked),
// KHÔNG spawn lại (chống vòng lặp ticket chết).
import { ticketPriorityRank } from './team-db-tickets.mjs'

export const ACTIVE_STATES = ['queued', 'planning', 'building', 'review']

// Thứ tự ưu tiên pick: việc mới (queued) trước việc đang dở (building) rồi
// planning/review — 1 ticket/lần chạy.
export const TICKET_PRIORITY = ['queued', 'building', 'planning', 'review']

export function eligibleTickets(tickets, maxAttempts = 2) {
  const active = (Array.isArray(tickets) ? tickets : []).filter((t) =>
    ACTIVE_STATES.includes(t && t.status)
  )
  // HOI-34: ticket có dispatch_id (đã claim) không eligible — bin SQL lọc trước,
  // lớp thuần này giữ invariant khi caller đưa thẳng row DB vào.
  const unclaimed = active.filter(
    (t) => !(typeof t.dispatch_id === 'string' && t.dispatch_id.trim() !== '')
  )
  const capped = unclaimed.filter((t) => (Number(t.attempts) || 0) >= maxAttempts)
  const eligible = unclaimed.filter((t) => (Number(t.attempts) || 0) < maxAttempts)
  return { eligible, capped }
}

// Pick ticket cao nhất: priority Linear (urgent→high→còn lại) trước, rồi status
// theo TICKET_PRIORITY, trong cùng bậc cũ hơn trước (created_at).
export function pickTicket(eligible, priority = TICKET_PRIORITY) {
  return (
    [...eligible].sort((a, b) => {
      const ra = ticketPriorityRank(a.priority)
      const rb = ticketPriorityRank(b.priority)
      if (ra !== rb) {
        return ra - rb
      }
      const pa = priority.indexOf(a.status)
      const pb = priority.indexOf(b.status)
      if (pa !== pb) {
        return pa - pb
      }
      return (a.created_at || 0) - (b.created_at || 0)
    })[0] || null
  )
}

// settings: đã normalize shape autonomy-settings.mjs. Trả:
//   off         — enabled=false → bin tự xóa cron entry + thoát (kill switch kép)
//   scope-empty — scope rỗng → thoát 0 work, GIỮ cron (scope là config chưa điền)
//   spawn       — có ticket eligible → bin spawn claude -p cho ticket (reset vòng trống)
//   idle        — hết việc, vòng trống chưa đủ → đếm tiếp
//   disband     — đủ maxEmpty vòng trống → bin tự xóa cron + post 🏖
// Autonomy v2 SLICE 3 — blockedBy: map ticketId → [blockerIdentifier] do
// CALLER nạp (relations DAG qua CLI/GraphQL + cache TTL — module này thuần,
// cấm network). Ticket có ≥1 blocker active bị skip pick này; nếu mọi eligible
// đều bị chặn → idle GIỮ emptyCount (việc vẫn có, chỉ chưa làm được — không
// được đếm vòng trống kéo disband oan).
// HOI-34 seam-guard: captain pane còn sống → KHÔNG spawn headless (rule 3
// pane thay headless). Trả idle giữ nguyên emptyCount — không đếm vòng trống
// (captain sống ≠ hết việc, disband không được triggered vì guard này).
export function decideTick({
  settings,
  tickets,
  emptyCount = 0,
  maxEmpty = 3,
  maxAttempts = 2,
  captainLive = false,
  blockedBy = null
} = {}) {
  if (!settings || settings.enabled !== true) {
    return { action: 'off' }
  }
  const ts = settings.taskSource || {}
  const hasScope =
    (typeof ts.projectId === 'string' && ts.projectId.trim() !== '') ||
    (Array.isArray(ts.stateIds) && ts.stateIds.length > 0)
  if (!hasScope) {
    return { action: 'scope-empty', emptyCount }
  }
  const { eligible, capped } = eligibleTickets(tickets, maxAttempts)
  const depBlocked = (t) => {
    const blockers = blockedBy && blockedBy[t.id]
    return Array.isArray(blockers) && blockers.length > 0
  }
  const unblocked = eligible.filter((t) => !depBlocked(t))
  if (captainLive && unblocked.length > 0) {
    return { action: 'idle', blockedIds: capped.map((t) => t.id), emptyCount, captainLive: true }
  }
  if (unblocked.length > 0) {
    return {
      action: 'spawn',
      ticket: pickTicket(unblocked),
      blockedIds: capped.map((t) => t.id),
      emptyCount: 0
    }
  }
  if (eligible.length > 0) {
    // Việc có nhưng toàn bị DAG chặn — không đếm vòng trống.
    return { action: 'idle', blockedIds: capped.map((t) => t.id), emptyCount, depBlocked: true }
  }
  const next = (Number(emptyCount) || 0) + 1
  return {
    action: next >= maxEmpty ? 'disband' : 'idle',
    blockedIds: capped.map((t) => t.id),
    emptyCount: next
  }
}
