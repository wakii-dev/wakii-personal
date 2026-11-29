// HOI-37 slice 1 — lane timeout cứng: module thuần (pattern decide.test.mjs),
// KHÔNG DB thật, KHÔNG process. Bin bash gọi staleLaneIds; unit test cả 2 hàm.
import { describe, expect, it } from 'vitest'
import { staleLaneTickets, staleLaneIds } from './autonomy-lane-timeout.mjs'

const NOW = 1_800_000_000_000
const MIN = 60_000
const T = (over = {}) => ({ id: 't1', status: 'building', updated_at: NOW - 30 * MIN, ...over })

describe('staleLaneTickets — window 61/30 phút', () => {
  it('building 61 phút → stale', () => {
    expect(staleLaneTickets([T({ updated_at: NOW - 61 * MIN })], NOW, 60).map((t) => t.id)).toEqual(['t1'])
  })
  it('building đúng 60 phút (không "cũ hơn") → không stale', () => {
    expect(staleLaneTickets([T({ updated_at: NOW - 60 * MIN })], NOW, 60)).toEqual([])
  })
  it('building 30 phút → giữ nguyên', () => {
    expect(staleLaneTickets([T()], NOW, 60)).toEqual([])
  })
  it('status khác building (queued/done/blocked) → không stale', () => {
    expect(staleLaneTickets([T({ status: 'queued', updated_at: NOW - 90 * MIN })], NOW, 60)).toEqual([])
  })
  it('updated_at thiếu/0/âm → bỏ qua, không block', () => {
    expect(staleLaneTickets([T({ updated_at: undefined }), T({ updated_at: 0 }), T({ updated_at: -5 })], NOW, 60)).toEqual([])
  })
  it('tickets không phải mảng → rỗng, không throw', () => {
    expect(staleLaneTickets(null, NOW, 60)).toEqual([])
  })
  it('updated_at tính GIÂY (unix epoch s, shape DB bin) → chuẩn giây đúng', () => {
    expect(staleLaneTickets([T({ updated_at: (NOW - 61 * MIN) / 1000 })], NOW, 60).map((t) => t.id)).toEqual(['t1'])
    expect(staleLaneTickets([T({ updated_at: (NOW - 30 * MIN) / 1000 })], NOW, 60)).toEqual([])
  })
  it('timeoutMin override (env) — 61 phút với cap 30 → stale', () => {
    expect(staleLaneTickets([T({ updated_at: NOW - 61 * MIN })], NOW, 30)).toEqual([expect.objectContaining({ id: 't1' })])
  })
})

describe('staleLaneIds — gate settings + id cho bash', () => {
  it('enabled=true → trả id ticket stale', () => {
    expect(staleLaneIds({ settings: { enabled: true }, tickets: [T({ updated_at: NOW - 61 * MIN, id: 'a' })], nowMs: NOW })).toEqual(['a'])
  })
  it('enabled=false / settings null → rỗng (toggle off không đụng ticket)', () => {
    expect(staleLaneIds({ settings: { enabled: false }, tickets: [T({ updated_at: NOW - 61 * MIN })], nowMs: NOW })).toEqual([])
    expect(staleLaneIds({ settings: null, tickets: [T({ updated_at: NOW - 61 * MIN })], nowMs: NOW })).toEqual([])
  })
})
