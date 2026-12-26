// FIX-2 fix-223 — signals seam tách khỏi main.mjs tick (HOI-20 seam pollNow/
// stopAll, nút panel Mission Control): panel sandbox chỉ ghi key storage —
// consumer nhặt, dùng 1 lần (dedupe theo at) rồi clear.
// P1 race 2 host (warden review 19/11): khi builtin ON, builtin consumer
// (src/main/team-chat/team-chat-worker-autonomy.ts consumePollNowSlot) giữ
// slot pollNow — plugin CHỈ consume khi !builtinAutonomy, nếu không plugin
// thắng race thì nuốt force rồi vứt (plugin skip pollTick khi builtin ON) →
// nút Poll now mất ~50% lần bấm. stopAll vẫn consume phía plugin ở CẢ 2 chế
// độ (builtin chưa có consumer — nhặt làm SF sau).
export const createAutonomySignalsConsumer = ({ host, log, stopActiveTickets }) => {
  let lastPollNowAt = 0
  let lastStopAllAt = 0
  return async (builtinAutonomy) => {
    let force = false
    if (!builtinAutonomy) {
      const pn = await host.call('storage.get', { key: 'team.chat.autonomy.pollNow' }).catch(() => null)
      const pnVal = pn && pn.value && typeof pn.value === 'object' ? pn.value : null
      if (pnVal && pnVal.at && pnVal.at !== lastPollNowAt) {
        lastPollNowAt = pnVal.at
        force = true
        log(`[autonomy] pollNow room=${  pnVal.room || '?'  } — bỏ throttle 1 tick`)
      }
      if (pnVal) {await host.call('storage.set', { key: 'team.chat.autonomy.pollNow', value: null }).catch(() => {})}
    }
    const sa = await host.call('storage.get', { key: 'team.chat.autonomy.stopAll' }).catch(() => null)
    const saVal = sa && sa.value && typeof sa.value === 'object' ? sa.value : null
    if (saVal && saVal.at && saVal.at !== lastStopAllAt) {
      lastStopAllAt = saVal.at
      const room = saVal.room || ''
      let marked = 0
      if (room) {marked = stopActiveTickets(room)}
      log(`[autonomy] stopAll room=${  room  } — clear dispatch refs ${  marked  } ticket`)
    }
    if (saVal) {await host.call('storage.set', { key: 'team.chat.autonomy.stopAll', value: null }).catch(() => {})}
    return force
  }
}
