import { describe, expect, it } from 'vitest'
import { intentToTask } from './autonomy-intent.mjs'

describe('intentToTask — rule-based dịch tin CEO thành task chuẩn', () => {
  it('deadline hint: "làm X trong Y phút" → deadlineHint = Y', () => {
    const t = intentToTask('làm ticket cards trong 25 phút')
    expect(t.deadlineHint).toBe(25)
    expect(t.scopeIn.some((s) => s.includes('25 phút'))).toBe(true)
  })

  it('deadline mặc định 30 khi tin không nhắc thời gian', () => {
    const t = intentToTask('fix bug đăng nhập panel')
    expect(t.deadlineHint).toBe(30)
    expect(t.assumptions.some((a) => a.includes('mặc định 30'))).toBe(true)
  })

  it('verb fix → title "Fix …" + confidence high khi deadline rõ', () => {
    const t = intentToTask('fix vòng lặp re-render trong 15 phút')
    expect(t.title.startsWith('Fix ')).toBe(true)
    expect(t.title).toContain('vòng lặp re-render')
    expect(t.confidence).toBe('high')
    expect(t.identifier).toBeNull()
  })

  it('verb thêm → scopeIn chứa việc "thêm …"', () => {
    const t = intentToTask('thêm chip duyệt intent trong panel trong 20 phút')
    expect(t.title.startsWith('Thêm ')).toBe(true)
    expect(t.scopeIn[0]).toContain('thêm')
  })

  it('verb kiểm → title "Kiểm …"', () => {
    const t = intentToTask('kiểm suite panel sau merge trong 10 phút')
    expect(t.title.startsWith('Kiểm ')).toBe(true)
  })

  it('size S: deadline ≤10 phút, không nhắc nhiều file/hệ', () => {
    const t = intentToTask('fix typo nhãn trong 10 phút')
    expect(t.size).toBe('S')
  })

  it('size L: deadline >40 phút → L + assumption ghi rõ nguồn suy', () => {
    const t = intentToTask('làm export toàn bộ journal trong 60 phút')
    expect(t.size).toBe('L')
    expect(t.assumptions.some((a) => a.includes('> 40'))).toBe(true)
  })

  it('size L: đa hệ (≥2 area) hoặc >6 file dù deadline ngắn', () => {
    const a = intentToTask('fix router và db trong 15 phút')
    expect(a.size).toBe('L')
    const b = intentToTask('làm lại 8 file config trong 15 phút')
    expect(b.size).toBe('L')
  })

  it('tin mơ hồ → confidence low + assumptions không trống', () => {
    const t = intentToTask('uh cái vụ hôm qua ấy')
    expect(t.confidence).toBe('low')
    expect(t.assumptions.length).toBeGreaterThan(0)
    expect(t.title).toContain('uh cái vụ hôm qua')
  })

  it('title cắt ≤80 ký tự', () => {
    const t = intentToTask('làm ' + 'chi tiết rất dài '.repeat(10) + 'trong 20 phút')
    expect(t.title.length).toBeLessThanOrEqual(80)
    expect(t.title.endsWith('…')).toBe(true)
  })

  it('scopeOut: tin có "không đụng X" → scopeOut bắt X', () => {
    const t = intentToTask('thêm flag bật/tắt cron trong 20 phút, không đụng panel')
    expect(t.scopeOut.join(' ')).toContain('panel')
  })
})
