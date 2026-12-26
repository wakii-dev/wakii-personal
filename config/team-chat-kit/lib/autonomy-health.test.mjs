// HOI-44 phần 1 — health ping giờ: DoD đo được:
// • 1 lớp pipeline gãy (mô phỏng) → ping đánh dấu ✗ + nguyên nhân
// • lành lại → ✓ lại trong dòng ping kế
// • lỗi liên tiếp 2 ping → 1 tin khẩn (claim nguyên tử, không trùng)
// • throttle 1h + room disabled = im; postRoom lỗi không giết tick.
import { describe, expect, it } from 'vitest'
import { createHealthPing, healthLine } from './autonomy-health.mjs'

function makeHarness({ settings = {}, layerState = {}, intervalMs = 3600_000, nowVal = 1_000_000_000_000 } = {}) {
  const kv = new Map()
  const calls = { posts: [], notifies: [], pings: 0 }
  const setLayer = (name, ok, reason = '') => { layerState[name] = { ok, reason } }
  const checks = ['poll', 'tail', 'wake', 'credential', 'worker'].map((name) => ({
    name,
    check: async () => layerState[name] ?? { ok: true },
  }))
  let now = nowVal
  const ping = createHealthPing({
    readSettings: async (room) => settings[room] ?? { enabled: true },
    checks,
    kvGet: async (k) => kv.get(k) ?? null,
    kvSet: async (k, v) => { kv.set(k, String(v)) },
    kvClaim: async (k) => {
      if (kv.has(k)) {return false}
      kv.set(k, '1')
      return true
    },
    postRoom: async (room, text) => { calls.posts.push({ room, text }) },
    notify: async (n) => { calls.notifies.push(n) },
    now: () => now,
    intervalMs,
  })
  return {
    ping, kv, calls, setLayer,
    advance: (ms) => { now += ms },
  }
}

describe('health ping (HOI-44)', () => {
  it('mọi lớp lành → 1 dòng 💓 toàn ✓, im lành vẫn ping', async () => {
    const h = makeHarness()
    const r = await h.ping.healthTick('orca')
    expect(r.action).toBe('pinged')
    expect(r.line).toBe('💓 pipeline: poll ✓ · tail ✓ · wake ✓ · credential ✓ · worker ✓')
    expect(h.calls.posts).toHaveLength(1)
    expect(r.urgent).toBe(0)
  })

  it('1 lớp gãy → ✗ + nguyên nhân 1 câu trong dòng ping', async () => {
    const h = makeHarness()
    h.setLayer('tail', false, 'readtail bus trả rỗng 3 tick liền')
    const r = await h.ping.healthTick('orca')
    expect(r.line).toContain('tail ✗ (readtail bus trả rỗng 3 tick liền)')
    expect(r.line).toContain('poll ✓')
    expect(r.failed).toEqual(['tail'])
  })

  it('lành lại → ✓ lại (không còn ✗)', async () => {
    const h = makeHarness()
    h.setLayer('poll', false, 'linear API 429')
    await h.ping.healthTick('orca')
    h.advance(3600_000)
    h.setLayer('poll', true)
    const r2 = await h.ping.healthTick('orca')
    expect(r2.line).toContain('poll ✓')
    expect(r2.line).not.toContain('✗')
    expect(r2.failed).toEqual([])
  })

  it('lỗi liên tiếp 2 ping → đúng 1 tin khẩn (claim; ping 3 không lặp)', async () => {
    const h = makeHarness()
    h.setLayer('worker', false, 'spawn orchestration timeout 60s')
    await h.ping.healthTick('orca')
    expect(h.calls.notifies).toHaveLength(0) // ping 1: mới đếm
    h.advance(3600_000)
    const r2 = await h.ping.healthTick('orca')
    expect(r2.urgent).toBe(1)
    expect(h.calls.notifies).toHaveLength(1)
    expect(h.calls.notifies[0].title).toContain('worker')
    h.advance(3600_000)
    const r3 = await h.ping.healthTick('orca')
    expect(r3.urgent).toBe(0) // đã claim — không spam khẩn
    expect(h.calls.notifies).toHaveLength(1)
  })

  it('throttle 1h: tick kế trong giờ → không ping', async () => {
    const h = makeHarness()
    await h.ping.healthTick('orca')
    h.advance(59 * 60_000)
    const r = await h.ping.healthTick('orca')
    expect(r.action).toBe('throttled')
    expect(h.calls.posts).toHaveLength(1)
    h.advance(60_000)
    const r2 = await h.ping.healthTick('orca')
    expect(r2.action).toBe('pinged')
  })

  it('room disabled → im (không ping)', async () => {
    const h = makeHarness({ settings: { orca: { enabled: false } } })
    const r = await h.ping.healthTick('orca')
    expect(r.action).toBe('disabled')
    expect(h.calls.posts).toHaveLength(0)
  })

  it('check throw → ✗ với nguyên nhân, các lớp khác vẫn chạy', async () => {
    const checks = [
      { name: 'poll', check: async () => { throw new Error('kv hỏng') } },
      { name: 'tail', check: async () => ({ ok: true }) },
    ]
    const kv = new Map()
    const ping2 = createHealthPing({
      readSettings: async () => ({ enabled: true }),
      checks,
      kvGet: async (k) => kv.get(k) ?? null,
      kvSet: async (k, v) => { kv.set(k, String(v)) },
      kvClaim: async () => true,
      postRoom: async () => {},
    })
    const r = await ping2.healthTick('orca')
    expect(r.line).toContain('poll ✗ (kv hỏng)')
    expect(r.line).toContain('tail ✓')
  })

  it('healthLine format đúng contract 1 dòng', () => {
    expect(healthLine([
      { name: 'poll', ok: true },
      { name: 'wake', ok: false, reason: 'pane chết' },
    ])).toBe('💓 pipeline: poll ✓ · wake ✗ (pane chết)')
  })
})
