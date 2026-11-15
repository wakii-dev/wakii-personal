import { describe, expect, it } from 'vitest'
import { checkDrift, goalKeywords } from './autonomy-drift.mjs'

describe('checkDrift — đối chiếu output lane với mục tiêu ticket', () => {
  const ticket = {
    identifier: 'HOI-32',
    title: 'intent-to-task: dịch tin CEO thành task chuẩn trong kit/lib/autonomy-intent.mjs',
    scopeIn: ['viết intentToTask rule-based', 'test ≥8 case'],
  }

  it('on-track: output đúng mục tiêu — overlap đủ ngưỡng', () => {
    const r = checkDrift({
      ticket,
      output: 'DONE: intentToTask viết xong trong kit/lib/autonomy-intent.mjs, rule-based, test 11 case xanh',
    })
    expect(r.verdict).toBe('on-track')
    expect(r.reasons.length).toBeGreaterThan(0)
    expect(r.reasons.some((s) => s.includes('ngưỡng'))).toBe(true)
  })

  it('drift: output nói chuyện khác hẳn mục tiêu', () => {
    const r = checkDrift({
      ticket,
      output: 'làm xong chart dashboard biểu đồ doanh thu và trang landing marketing',
    })
    expect(r.verdict).toBe('drift')
    expect(r.reasons.some((s) => s.includes('0/'))).toBe(true)
  })

  it('unsure: chỉ overlap một phần dưới ngưỡng', () => {
    const r = checkDrift({
      ticket,
      output: 'bắt đầu với intentToTask, còn test chưa làm gì',
    })
    expect(r.verdict).toBe('unsure')
    expect(r.reasons.some((s) => s.includes('< ngưỡng'))).toBe(true)
  })

  it('ticket title ngắn / toàn stopword → unsure kèm lý do', () => {
    const a = checkDrift({ ticket: { title: 'làm' }, output: 'làm xong rồi' })
    expect(a.verdict).toBe('unsure')
    expect(a.reasons[0]).toContain('không trích được keyword')
  })

  it('output rỗng → drift', () => {
    const a = checkDrift({ ticket, output: '' })
    expect(a.verdict).toBe('drift')
    const b = checkDrift({ ticket, output: '   ' })
    expect(b.verdict).toBe('drift')
  })

  it('reasons luôn có nội dung cụ thể ở mọi verdict', () => {
    for (const output of [
      'DONE intentToTask kit/lib/autonomy-intent.mjs test xanh',
      'chart dashboard landing marketing',
      'intentToTask mới thôi',
      '',
    ]) {
      const r = checkDrift({ ticket, output })
      expect(r.reasons.length).toBeGreaterThan(0)
      expect(r.reasons.every((s) => s.trim().length > 0)).toBe(true)
    }
  })

  it('path/identifier trong goal giữ nguyên dạng — trúng cả khi output nhắc đúng path', () => {
    expect(goalKeywords(ticket)).toContain('kit/lib/autonomy-intent.mjs')
    const r = checkDrift({ ticket: { title: 'sửa kit/lib/autonomy-intent.mjs' }, output: 'đã sửa kit/lib/autonomy-intent.mjs xong' })
    expect(r.verdict).toBe('on-track')
  })

  it('ticket thiếu title → unsure (không crash)', () => {
    const r = checkDrift({ ticket: {}, output: 'gì đó đó' })
    expect(r.verdict).toBe('unsure')
  })
})
