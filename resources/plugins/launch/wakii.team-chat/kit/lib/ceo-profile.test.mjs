// HOI-38 slice 1 — test profileFromMessages: pure, zero-safe, lọc owner đúng.
import { describe, it, expect } from 'vitest'
import { profileFromMessages } from './ceo-profile.mjs'

const at = (h, min = 0) => new Date(2026, 10, 15, h, min).getTime()

describe('profileFromMessages', () => {
  it('lọc đúng owner: tin worker/ba khác bị bỏ qua', () => {
    const p = profileFromMessages([
      { from: 'owner', at: at(9), text: 'làm ticket này' },
      { from: 'smith', at: at(10), text: 'done ngay lập tức ngay ??' },
      { from: 'captain', at: at(10), text: 'làm nhanh lên' },
      { role: 'owner', from: 'Wakii', at: at(9), text: 'sửa lỗi' },
    ])
    expect(p.avgLength).toBe(Math.round(('làm ticket này'.length + 'sửa lỗi'.length) / 2))
    expect(p.questionRate).toBe(0)
    expect(p.commonVerbs).toContain('làm')
    expect(p.commonVerbs).not.toContain('done') // từ tin smith bị lọc
  })

  it('topHours sort: giờ nhiều tin nhất đứng trước, tối đa 3', () => {
    const msgs = [
      ...Array.from({ length: 3 }, () => ({ from: 'owner', at: at(9), text: 'xem' })),
      ...Array.from({ length: 2 }, () => ({ from: 'owner', at: at(14), text: 'xem' })),
      { from: 'owner', at: at(22), text: 'xem' },
    ]
    expect(profileFromMessages(msgs).topHours).toEqual([
      { hour: 9, count: 3 },
      { hour: 14, count: 2 },
      { hour: 22, count: 1 },
    ])
  })

  it('topHours hoà count → giờ nhỏ trước', () => {
    const p = profileFromMessages([
      { from: 'owner', at: at(20), text: 'a' },
      { from: 'owner', at: at(8), text: 'a' },
    ])
    expect(p.topHours).toEqual([
      { hour: 8, count: 1 },
      { hour: 20, count: 1 },
    ])
  })

  it('avgLength = trung bình độ dài text (làm tròn)', () => {
    const p = profileFromMessages([
      { from: 'owner', at: at(9), text: 'abcd' },
      { from: 'owner', at: at(9), text: 'abcdefgh' },
    ])
    expect(p.avgLength).toBe(6)
  })

  it('questionRate 0-1: tỉ lệ tin có "?"', () => {
    const p = profileFromMessages([
      { from: 'owner', at: at(9), text: 'xong chưa?' },
      { from: 'owner', at: at(9), text: 'chạy đi' },
      { from: 'owner', at: at(9), text: 'xem lại được không?' },
      { from: 'owner', at: at(9), text: 'ok' },
    ])
    expect(p.questionRate).toBe(0.5)
    expect(p.questionRate).toBeGreaterThanOrEqual(0)
    expect(p.questionRate).toBeLessThanOrEqual(1)
  })

  it('messages rỗng / thiếu → zero-safe', () => {
    expect(profileFromMessages([])).toEqual({ topHours: [], avgLength: 0, questionRate: 0, commonVerbs: [] })
    expect(profileFromMessages(undefined)).toEqual({ topHours: [], avgLength: 0, questionRate: 0, commonVerbs: [] })
    expect(profileFromMessages([{ from: 'smith', at: at(9), text: 'ko phải owner ??' }]))
      .toEqual({ topHours: [], avgLength: 0, questionRate: 0, commonVerbs: [] })
  })

  it('commonVerbs không rỗng khi có dữ liệu', () => {
    const p = profileFromMessages([
      { from: 'owner', at: at(9), text: 'làm quick' },
      { from: 'owner', at: at(9), text: 'làm thật nhanh gọn' },
    ])
    expect(p.commonVerbs.length).toBeGreaterThan(0)
    expect(p.commonVerbs[0]).toBe('làm')
  })
})
