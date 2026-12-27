// Phương án A — re-prompt seam (CEO duyệt 14/11): claude REPL turn-based dừng
// sau mỗi turn → captain dev idle ở prompt trống dù tickets building/review
// còn tồn tại. checkTick(room) do main.mjs gọi mỗi tick 2s (room autonomy
// enabled): tickets còn + captain pane sống + không tin captain mới trong 5'
// → inject prompt tiếp tục qua `orca terminal send` (env orcaCliEnv — đúng
// instance, không đụng prod). Chống spam: kv DB lastInjectAt, 1 lần/5 phút.
// Reset mốc khi có tin captain mới hoặc tickets đổi state (captain có việc
// mới → cửa sổ idle đếm lại). Pure seams — test mock hết (captain-reprompt.test.mjs).
export const CAPTAIN_REPROMPT_TEXT = 'AUTONOMY tiếp tục — kiểm tickets queued/building/review trong team-chat.db, xử lý tiếp, báo room'

// HOI-55 slice B — wake mang ngữ cảnh: có ticket actionable → ghép dòng
// "Đang chờ: <id> <status> — <title> — <tin room mới nhất 1 dòng>" (reprompt
// lặp y hệt text cố định = captain không biết nhặt gì). Không ticket → text cũ.
export function repromptText(tickets, lastRoomMsg = '') {
  const first = Array.isArray(tickets) ? tickets[0] : null
  if (!first || !first.identifier) {return CAPTAIN_REPROMPT_TEXT}
  const last = String(lastRoomMsg || '').trim().split('\n')[0].slice(0, 120)
  return `${CAPTAIN_REPROMPT_TEXT
     }\nĐang chờ: ${  first.identifier  } ${  first.status || '?'
     }${first.title ? ` — ${first.title}` : ''
     }${last ? ` — tin room mới nhất: ${last}` : ''}`
}

export function createCaptainReprompt({
  listBuildingOrReview,  // async (room) => [{identifier, status}] — tickets queued/building/review
  lastCaptainMessageAt,  // async (room) => ms|0 — tin captain mới nhất trong room
  captainPaneOf,         // async (room) => pane id | '' — pane captain CÒN SỐNG
  getRepromptState,      // async (room) => {lastInjectAt, ticketSig}|null — kv
  setRepromptState,      // async (room, state) => void — kv
  inject,                // async (room, pane, text) => {ok:boolean} — spawn CLI send, confirm bằng exit code
  announce,              // async (room, text) => void — post tin tương ứng vào room (CEO: minh bạch, Wakii thấy captain được nhắc)
  lastRoomMessage = null, // async (room) => string|'' — tin room mới nhất (ngữ cảnh dòng "Đang chờ"); null = bỏ
  now = Date.now,
  idleMs = 5 * 60_000,
  injectAttempts = 3,    // retry khi inject không confirm (exit code lỗi / CLI chết)
  injectDelayMs = 2000,
  delay = (ms) => new Promise((r) => setTimeout(r, ms)),
  log = () => {},
}) {
  const checkTick = async (room) => {
    const tickets = await listBuildingOrReview(room)
    const sig = tickets.map((t) => `${t.identifier  }:${  t.status}`).sort().join(',')
    let st = (await getRepromptState(room)) || { lastInjectAt: 0, ticketSig: '' }
    // Tickets đổi state (kể clear về rỗng) → reset mốc inject.
    if (sig !== st.ticketSig) {
      st = { lastInjectAt: 0, ticketSig: sig }
      await setRepromptState(room, st)
    }
    if (!tickets.length) {return { injected: false, reason: 'no-tickets' }}
    const pane = await captainPaneOf(room)
    if (!pane) {return { injected: false, reason: 'no-pane' }}
    const lastMsgAt = await lastCaptainMessageAt(room)
    if (lastMsgAt && now() - lastMsgAt < idleMs) {
      // Tin captain mới → reset mốc inject (captain đang làm, không đếm từ inject cũ).
      if (st.lastInjectAt) {
        st = { ...st, lastInjectAt: 0 }
        await setRepromptState(room, st)
      }
      return { injected: false, reason: 'captain-active' }
    }
    if (now() - st.lastInjectAt < idleMs) {return { injected: false, reason: 'throttled' }}
    st = { ...st, lastInjectAt: now() }
    await setRepromptState(room, st)
    // Delivery confirm + retry: inject trả {ok} (exit code CLI); fail → thử lại,
    // hết lượt → trả mốc về 0 để tick kế thử lại ngay thay vì chờ 5'.
    let attempts = 0
    let ok = false
    const text = repromptText(tickets, lastRoomMessage ? await lastRoomMessage(room) : '')
    while (attempts < injectAttempts) {
      attempts++
      const res = await inject(room, pane, text)
      ok = !!(res && res.ok)
      if (ok) {break}
      if (attempts < injectAttempts) {await delay(injectDelayMs)}
    }
    if (!ok) {
      st = { ...st, lastInjectAt: 0 }
      await setRepromptState(room, st)
      log(`room #${  room  } inject reprompt fail sau ${  attempts  } lần → mốc reset, tick kế thử lại`)
      return { injected: false, reason: 'inject-failed', attempts }
    }
    await announce(room, text)
    log(`room #${  room  } captain idle quá ${  Math.round(idleMs / 60000)  } phút — inject prompt → pane ${  pane  } (attempt ${  attempts  })`)
    return { injected: true, pane, attempts }
  }
  return { checkTick }
}
