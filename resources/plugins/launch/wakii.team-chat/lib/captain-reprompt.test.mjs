// Phương án A — re-prompt seam (CEO duyệt 14/11): captain session idle quá 5
// phút trong khi tickets building/review còn tồn tại → inject prompt tiếp tục
// vào pane captain (1 lần/5 phút, kv chống spam; reset mốc khi tin captain mới
// hoặc tickets đổi state). Test mock toàn bộ seams — KHÔNG đụng DB/pane thật.
import { describe, expect, it } from 'vitest'
import { createCaptainReprompt, CAPTAIN_REPROMPT_TEXT } from './captain-reprompt.mjs'

const IDLE_MS = 5 * 60_000

function makeHarness({ nowMs = 1_700_000_000_000 } = {}) {
  let t = nowMs
  const calls = { injects: [], kvWrites: 0 }
  let tickets = [{ identifier: 'HOI-20', status: 'building' }]
  let lastCaptainAt = 0 // ms — 0 = không có tin nào
  let pane = 'term_captain1'
  let kv = { lastInjectAt: 0, ticketSig: '' }
  const reprompt = createCaptainReprompt({
    listBuildingOrReview: async () => tickets,
    lastCaptainMessageAt: async () => lastCaptainAt,
    captainPaneOf: async () => pane,
    getRepromptState: async () => ({ ...kv }),
    setRepromptState: async (_room, st) => { kv = { ...st }; calls.kvWrites++ },
    inject: async (_room, targetPane, text) => { calls.injects.push({ pane: targetPane, text, at: t }) },
    now: () => t,
    idleMs: IDLE_MS,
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
    expect(h.calls.injects[0].text).toBe(CAPTAIN_REPROMPT_TEXT)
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
})
