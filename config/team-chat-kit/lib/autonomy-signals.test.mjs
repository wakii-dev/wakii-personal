// FIX-2 fix-223 — P1 race pollNow 2 host (warden review 19/11): default ON →
// plugin + builtin cùng consume slot team.chat.autonomy.pollNow; plugin thắng
// race thì nuốt force rồi vứt (pollTick bị skip khi builtinAutonomy) → nút
// "Poll now" panel mất ~50% lần bấm. Hợp đồng mới: plugin CHỈ consume pollNow
// khi builtin TẮT (!builtinAutonomy); builtin giữ consumer của mình. stopAll
// vẫn consume phía plugin ở CẢ 2 chế độ (builtin chưa có consumer — SF sau).
// Test mock seam host (orca.host.call storage.*) — KHÔNG đụng DB thật.
import { describe, expect, it, vi } from 'vitest'
import { createAutonomySignalsConsumer } from './autonomy-signals.mjs'

// Host giả lập seam storage.get/set như plugin host thật ({value} | null).
const createFakeHost = (slots) => {
  const calls = []
  return {
    calls,
    call: vi.fn(async (method, args) => {
      if (method !== 'storage.get' && method !== 'storage.set') {return null}
      calls.push({ method, key: args.key, value: args.value })
      if (method === 'storage.get') {return { value: slots.get(args.key) ?? null }}
      slots.set(args.key, args.value)
      return null
    })
  }
}

const POLL_NOW_KEY = 'team.chat.autonomy.pollNow'
const STOP_ALL_KEY = 'team.chat.autonomy.stopAll'

describe('autonomy signals — plugin chỉ consume pollNow khi builtin TẮT (fix-223)', () => {
  it('builtin ON: KHÔNG đọc/clear slot pollNow — slot còn nguyên vẹn cho builtin consume', async () => {
    const slots = new Map([[POLL_NOW_KEY, { at: 1000, room: 'orca' }]])
    const host = createFakeHost(slots)
    const stopActiveTickets = vi.fn(() => 0)
    const consume = createAutonomySignalsConsumer({ host, log: () => {}, stopActiveTickets })
    const force = await consume(true)
    expect(force).toBe(false)
    const pollNowCalls = host.calls.filter((c) => c.key === POLL_NOW_KEY)
    expect(pollNowCalls).toEqual([]) // không get, không set — plugin không nuốt
    expect(slots.get(POLL_NOW_KEY)).toEqual({ at: 1000, room: 'orca' })
  })

  it('builtin ON: stopAll vẫn consume phía plugin (mark + clear)', async () => {
    const slots = new Map([[STOP_ALL_KEY, { at: 2000, room: 'orca' }]])
    const host = createFakeHost(slots)
    const stopActiveTickets = vi.fn(() => 3)
    const consume = createAutonomySignalsConsumer({ host, log: () => {}, stopActiveTickets })
    const force = await consume(true)
    expect(force).toBe(false)
    expect(stopActiveTickets).toHaveBeenCalledWith('orca')
    expect(slots.get(STOP_ALL_KEY)).toBeNull()
  })

  it('builtin OFF: pollNow at mới → force=true + clear slot', async () => {
    const slots = new Map([[POLL_NOW_KEY, { at: 3000, room: 'orca' }]])
    const host = createFakeHost(slots)
    const stopActiveTickets = vi.fn(() => 0)
    const consume = createAutonomySignalsConsumer({ host, log: () => {}, stopActiveTickets })
    const force = await consume(false)
    expect(force).toBe(true)
    expect(slots.get(POLL_NOW_KEY)).toBeNull()
  })

  it('builtin OFF: pollNow at lặp lại (dedupe theo at) → force=false nhưng vẫn clear', async () => {
    const slots = new Map([[POLL_NOW_KEY, { at: 4000, room: 'orca' }]])
    const host = createFakeHost(slots)
    const consume = createAutonomySignalsConsumer({ host, log: () => {}, stopActiveTickets: () => 0 })
    expect(await consume(false)).toBe(true) // lần 1: at mới
    slots.set(POLL_NOW_KEY, { at: 4000, room: 'orca' }) // tin trùng at cũ
    expect(await consume(false)).toBe(false) // dedupe — không re-force
    expect(slots.get(POLL_NOW_KEY)).toBeNull() // vẫn clear
  })
})
