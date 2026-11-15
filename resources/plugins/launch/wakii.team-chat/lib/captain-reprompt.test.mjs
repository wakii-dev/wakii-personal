// Phương án A — re-prompt seam (CEO duyệt 14/11): captain session idle quá 5
// phút trong khi tickets building/review còn tồn tại → inject prompt tiếp tục
// vào pane captain (1 lần/5 phút, kv chống spam; reset mốc khi tin captain mới
// hoặc tickets đổi state). Test mock toàn bộ seams — KHÔNG đụng DB/pane thật.
import { describe, expect, it } from 'vitest'
import { createCaptainReprompt, repromptText, CAPTAIN_REPROMPT_TEXT } from './captain-reprompt.mjs'

const IDLE_MS = 5 * 60_000

function makeHarness({ nowMs = 1_700_000_000_000, injectFails = 0 } = {}) {
  let t = nowMs
  const calls = { injects: [], kvWrites: 0, announces: [], delays: [] }
  let tickets = [{ identifier: 'HOI-20', status: 'building' }]
  let lastCaptainAt = 0 // ms — 0 = không có tin nào
  let pane = 'term_captain1'
  let kv = { lastInjectAt: 0, ticketSig: '' }
  let injectFailLeft = injectFails
  const reprompt = createCaptainReprompt({
    listBuildingOrReview: async () => tickets,
    lastCaptainMessageAt: async () => lastCaptainAt,
    captainPaneOf: async () => pane,
    getRepromptState: async () => ({ ...kv }),
    setRepromptState: async (_room, st) => { kv = { ...st }; calls.kvWrites++ },
    inject: async (_room, targetPane, text) => {
      calls.injects.push({ pane: targetPane, text, at: t })
      if (injectFailLeft > 0) { injectFailLeft--; return { ok: false } }
      return { ok: true }
    },
    announce: async (_room, text) => { calls.announces.push(text) },
    now: () => t,
    idleMs: IDLE_MS,
    delay: async (ms) => { calls.delays.push(ms) },
  })
  return {
    reprompt, calls,
    advance: (ms) => { t += ms },
    setTickets: (v) => { tickets = v },
    setCaptainAt: (v) => { lastCaptainAt = v },
    setPane: (v) => { pane = v },
    getKv: () => ({ ...kv }),
  }
}

describe('captain-reprompt', () => {
  it('idle 6 phút + tickets building + pane sống → inject đúng 1 lần với đúng text', async () => {
    const h = makeHarness()
    h.advance(6 * 60_000) // captain im 6' — không tin captain nào từ trước đó
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(true)
    expect(out.pane).toBe('term_captain1')
    expect(h.calls.injects).toHaveLength(1)
    expect(h.calls.injects[0].text).toBe(repromptText([{ identifier: 'HOI-20', status: 'building' }], ''))
    expect(h.getKv().lastInjectAt).toBe(1_700_000_360_000)
  })

  it('vừa inject xong gọi lại trong 5 phút → không lặp (throttled)', async () => {
    const h = makeHarness()
    h.advance(6 * 60_000)
    await h.reprompt.checkTick('orca')
    h.advance(60_000) // 1' sau vẫn idle
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(false)
    expect(out.reason).toBe('throttled')
    expect(h.calls.injects).toHaveLength(1)
  })

  it('captain có tin mới trong 5 phút → không inject + reset mốc inject', async () => {
    const h = makeHarness()
    h.advance(6 * 60_000)
    await h.reprompt.checkTick('orca') // inject lần 1
    h.advance(2 * 60_000)
    h.setCaptainAt(1_700_000_380_000) // captain vừa nói 2' trước
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(false)
    expect(out.reason).toBe('captain-active')
    expect(h.calls.injects).toHaveLength(1)
    expect(h.getKv().lastInjectAt).toBe(0) // reset — idle kế đếm lại từ tin captain
  })

  it('tickets đổi state → reset mốc inject (idle lại từ đầu dù mốc cũ mới)', async () => {
    const h = makeHarness()
    h.advance(6 * 60_000)
    await h.reprompt.checkTick('orca') // inject 1 — mốc = t
    h.advance(4 * 60_000) // 4' sau — trong cửa sổ throttle
    h.setTickets([{ identifier: 'HOI-20', status: 'review' }]) // state đổi building→review
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(true) // mốc bị reset → inject được ngay
    expect(h.calls.injects).toHaveLength(2)
  })

  it('không tickets building/review → không inject, không đụng pane', async () => {
    const h = makeHarness()
    h.setTickets([])
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(false)
    expect(out.reason).toBe('no-tickets')
    expect(h.calls.injects).toHaveLength(0)
  })

  it('captain pane chết → không inject', async () => {
    const h = makeHarness()
    h.advance(6 * 60_000)
    h.setPane('')
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(false)
    expect(out.reason).toBe('no-pane')
    expect(h.calls.injects).toHaveLength(0)
  })

  it('ticket queued (chưa building) + captain idle → inject như building/review', async () => {
    const h = makeHarness()
    h.setTickets([{ identifier: 'HOI-51', status: 'queued' }])
    h.advance(6 * 60_000)
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(true)
    expect(h.calls.injects).toHaveLength(1)
    expect(h.calls.injects[0].text).toBe(repromptText([{ identifier: 'HOI-51', status: 'queued' }], ''))
  })

  it('inject thành công → announce post text tương ứng vào room (CEO: minh bạch)', async () => {
    const h = makeHarness()
    h.advance(6 * 60_000)
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(true)
    expect(h.calls.announces).toHaveLength(1)
    expect(h.calls.announces[0]).toBe(repromptText([{ identifier: 'HOI-20', status: 'building' }], ''))
  })

// HOI-55 slice B — wake mù ngữ cảnh (yếu 1): repprompt lặp y hệt text cố định,
// không nói ticket nào đang chờ. Builder repromptText(tickets, lastRoomMsg):
// có ticket → ghép dòng "Đang chờ: <id> <status> — <title> — <tin room 1 dòng>";
// không ticket → giữ text cũ. Chỉ đổi chuỗi đầu ra, không đổi seam wake.
describe('captain-reprompt — HOI-55 slice B: wake mang ngữ cảnh ticket', () => {
  const T = 'AUTONOMY tiếp tục — kiểm tickets queued/building/review trong team-chat.db, xử lý tiếp, báo room'

  it('snapshot: có ticket → base text + dòng Đang chờ (id, status, title, tin room mới nhất 1 dòng)', () => {
    const txt = repromptText(
      [{ identifier: 'HOI-55', status: 'queued', title: 'Trị 4 điểm yếu delivery' }],
      '🔄 poll: fetched 0 · mới 0 · tickets [HOI-55:queued]',
    )
    expect(txt).toBe(T + '\nĐang chờ: HOI-55 queued — Trị 4 điểm yếu delivery'
      + ' — tin room mới nhất: 🔄 poll: fetched 0 · mới 0 · tickets [HOI-55:queued]')
  })

  it('snapshot: không ticket → giữ nguyên text cũ', () => {
    expect(repromptText([], 'tin room gì đó')).toBe(T)
    expect(repromptText(null)).toBe(T)
  })

  it('inject + announce mang dòng Đang chờ qua seam lastRoomMessage', async () => {
    let t = 1_700_000_000_000
    const injects = []
    const announces = []
    const rp = createCaptainReprompt({
      listBuildingOrReview: async () => [{ identifier: 'HOI-55', status: 'queued', title: 'Trị 4 điểm yếu' }],
      lastCaptainMessageAt: async () => 0,
      captainPaneOf: async () => 'term_cap',
      getRepromptState: async () => ({ lastInjectAt: 0, ticketSig: 'HOI-55:queued' }),
      setRepromptState: async () => {},
      inject: async (_r, _p, text) => { injects.push(text); return { ok: true } },
      announce: async (_r, text) => { announces.push(text) },
      lastRoomMessage: async () => '🔄 poll: fetched 0 · mới 0',
      now: () => t,
      delay: async () => {},
    })
    t += 6 * 60_000
    const out = await rp.checkTick('orca')
    expect(out.injected).toBe(true)
    const expected = T + '\nĐang chờ: HOI-55 queued — Trị 4 điểm yếu — tin room mới nhất: 🔄 poll: fetched 0 · mới 0'
    expect(injects[0]).toBe(expected)
    expect(announces[0]).toBe(expected)
  })

  it('seam lastRoomMessage chưa wire (host cũ) → vẫn ghép dòng Đang chờ, bỏ tin room', async () => {
    expect(repromptText([{ identifier: 'HOI-20', status: 'building' }], '')).toBe(
      T + '\nĐang chờ: HOI-20 building')
  })
})

  it('inject fail rồi ok (retry) → đủ attempts, announce đúng 1 lần, mốc giữ', async () => {
    const h = makeHarness({ injectFails: 2 })
    h.advance(6 * 60_000)
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(true)
    expect(out.attempts).toBe(3)
    expect(h.calls.injects).toHaveLength(3)
    expect(h.calls.delays).toHaveLength(2) // delay giữa các lần fail, không delay cuối
    expect(h.calls.announces).toHaveLength(1)
    expect(h.getKv().lastInjectAt).toBe(1_700_000_360_000)
  })

  it('inject fail hết attempts → injected:false, mốc reset về 0 (tick kế thử lại ngay)', async () => {
    const h = makeHarness({ injectFails: 5 }) // luôn fail
    h.advance(6 * 60_000)
    const out = await h.reprompt.checkTick('orca')
    expect(out.injected).toBe(false)
    expect(out.reason).toBe('inject-failed')
    expect(out.attempts).toBe(3)
    expect(h.calls.announces).toHaveLength(0)
    expect(h.getKv().lastInjectAt).toBe(0)
  })
})
