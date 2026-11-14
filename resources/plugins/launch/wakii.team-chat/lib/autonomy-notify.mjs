// HOI-21 mục 8: ticket blocked/pr_open → notification hệ thống (macOS) nhắc CEO
// khi không mở app. Quét-based (không hook từng caller) — mọi đường chuyển state
// (captain/poll/PR/tay) đều bắt được. Chỉ room autonomy enabled; dedupe BỀN VỮNG
// kv DB 1 lần/ticket/state (claim trước show — show lỗi vẫn giữ claim, KHÔNG
// retry spam). Module thuần DI (pattern autonomy-poll.mjs) — main.mjs wire host.
const TICKET_TITLE_MAX = 80

// Key kv dedupe — pattern claimRoomPolicyPosted: sống qua restart + multi-host.
export function ticketNotifKey(ticketId, state) {
  return 'autonomy.notif.' + ticketId + '.' + state
}

// HOI-24 cụm 2a: tin 🎟 mất khi claim thắng rồi appendLine fail — claim-first
// GIỮ NGUYÊN (chống race 2 host post trùng), append fail → kv pending_announce
// (team-db.mjs), tick kế retry CHỈ phần append (claim không chạy lại → không
// double-post). Pending chỉ xóa khi append thành công thật.
export function createPendingAnnouncer({ listPending, clearPending, appendLine, log = () => {} }) {
  return async function retryPendingAnnounces() {
    let pending = []
    try {
      pending = await listPending()
    } catch (e) { log('pending announce đọc lỗi: ' + ((e && e.message) || e)); return }
    for (const p of pending) {
      try {
        await appendLine({ from: 'system', role: 'system', channel: p.room, text: p.text })
        await clearPending(p.ticketId)
      } catch (e) {
        log('retry 🎟 ticket ' + p.ticketId + ' lỗi: ' + ((e && e.message) || e))
      }
    }
  }
}

// Ruling Captain 14/11: title ticket raw quá dài → truncate 80 ký tự.
export function truncateTicketTitle(title, max = TICKET_TITLE_MAX) {
  const s = String(title || '')
  return s.length > max ? s.slice(0, max) : s
}

// Title chứa identifier + status (CEO nhận diện được ticket mà không mở app);
// body: title ticket (truncate 80) · room + pr_url khi pr_open.
export function ticketNotifPayload(ticket) {
  const state = String(ticket.status || '').toUpperCase()
  const title = 'Wakii Autonomy — ticket ' + ticket.identifier + ' ' + state
  let body = truncateTicketTitle(ticket.title) + ' · room #' + ticket.room
  if (ticket.status === 'pr_open' && ticket.prUrl) body += ' · PR: ' + ticket.prUrl
  return { title, body }
}

export function createTicketNotifier({
  readSettings,     // async (room) => settings | null (autonomy-settings.mjs)
  listTicketsByState, // async (room, states) => [ticket]
  claimNotified,    // async (ticketId, state) => boolean — true = claim mới (INSERT OR IGNORE kv)
  notify,           // async ({title, body}) => void — orca.host.call('notifications.show')
  log = () => {},
}) {
  const notifyTick = async (rooms) => {
    const out = { shown: 0 }
    for (const room of [...(rooms || [])]) {
      try {
        // Ruling Captain: lọc room enabled TRƯỚC khi quét — tắt autonomy = im.
        // Lỗi đọc settings (khác disabled) phải log — không nuốt câm.
        let s = null
        try {
          s = await readSettings(room)
        } catch (e) {
          log('room #' + room + ' đọc settings lỗi: ' + ((e && e.message) || e))
          continue
        }
        if (!s || s.enabled !== true) continue
        const tickets = await listTicketsByState(room, ['blocked', 'pr_open'])
        for (const t of tickets) {
          let claimed = false
          try {
            claimed = await claimNotified(t.id, t.status)
          } catch (e) {
            // Claim lỗi → skip (không fail-open in-memory — tick 2s sẽ spam CEO).
            log('room #' + room + ' claim lỗi ticket ' + t.identifier + ': ' + ((e && e.message) || e))
            continue
          }
          if (!claimed) continue
          try {
            await notify(ticketNotifPayload(t))
            out.shown++
          } catch (e) {
            // Show lỗi vẫn giữ claim (không retry spam) — không giết tick.
            log('room #' + room + ' show lỗi ticket ' + t.identifier + ': ' + ((e && e.message) || e))
          }
        }
      } catch (e) {
        log('room #' + room + ' lỗi tick: ' + ((e && e.message) || e))
      }
    }
    return out
  }
  return { notifyTick }
}
