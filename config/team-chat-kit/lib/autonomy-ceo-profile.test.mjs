import { describe, expect, it } from 'vitest'
import { ceoProfileBlock } from './autonomy-ceo-profile.mjs'

const row = (sender, role, text, ts, payload) => ({
  sender, role, ts, payload: payload ?? JSON.stringify({ text }),
})

describe('ceoProfileBlock', () => {
  it('rỗng / không có tin owner → chuỗi rỗng (không block)', () => {
    expect(ceoProfileBlock([])).toBe('')
    expect(ceoProfileBlock(undefined)).toBe('')
    expect(ceoProfileBlock([row('smith', 'worker', 'phải chạy test', 1)])).toBe('')
  })

  it('chỉ lấy tin role owner — worker/system bị bỏ', () => {
    const block = ceoProfileBlock([
      row('smith', 'worker', 'phải deploy ngay bây giờ', 1),
      row('CEO', 'owner', 'KHÔNG tự merge PR', 2),
    ])
    expect(block).toContain('KHÔNG tự merge PR')
    expect(block).not.toContain('deploy ngay')
  })

  it('sender owner (không phải role) cũng tính', () => {
    const block = ceoProfileBlock([row('owner', 'worker', 'hãy chờ duyệt trước khi ghi file', 1)])
    expect(block).toContain('chờ duyệt')
  })

  it('payload JSON hỏng bị bỏ qua, không crash', () => {
    const block = ceoProfileBlock([
      row('CEO', 'owner', '{{{broken', 1, '{{{broken'),
      row('CEO', 'owner', 'luôn commit trước khi DONE', 2),
    ])
    expect(block).toContain('luôn commit')
  })

  it('câu trùng (khác hoa/thường/khoảng trắng) dedupe + đếm tần suất', () => {
    const block = ceoProfileBlock([
      row('CEO', 'owner', 'Phải chạy test trước khi DONE.', 1),
      row('CEO', 'owner', 'phải   chạy TEST trước khi done', 2),
      row('CEO', 'owner', 'hãy uống nước', 3),
    ])
    expect(block).toContain('[2 lần] phải chạy test trước khi done')
    expect(block).toContain('[1 lần] hãy uống nước')
  })

  it('chỉ giữ tối đa 8 rule — ưu tiên tần suất cao, hoà → mới hơn', () => {
    const rows = []
    for (let i = 0; i < 10; i++) rows.push(row('CEO', 'owner', 'rule phẩy số ' + i + ' phải tuân thủ', i))
    rows.push(row('CEO', 'owner', 'rule phẩy số 0 phải tuân thủ', 99)) // lặp → tần suất 2
    const block = ceoProfileBlock(rows)
    const ruleLines = block.split('\n').filter((l) => l.startsWith('- ['))
    expect(ruleLines.length).toBe(8)
    expect(ruleLines[0]).toContain('[2 lần]')
  })

  it('block chứa header áp-trực-tiếp + 3 tin CEO gần nhất, tin cũ bị cắt', () => {
    const rows = [
      row('CEO', 'owner', 'cấm đụng nhánh main trực tiếp mọi lúc', 1),
      row('CEO', 'owner', 'ngữ cảnh cũ xưa rồi', 2), // không marker → chỉ rơi nếu lọt recent
      row('CEO', 'owner', 'tin giữa cũng chẳng còn mới', 3),
      row('CEO', 'owner', 'tin mới nhất đây', 4),
      row('CEO', 'owner', 'hãy luôn báo mốc đúng hạn', 5),
    ]
    const block = ceoProfileBlock(rows)
    expect(block.startsWith('CEO đã chốt các rule dưới đây')).toBe(true)
    expect(block).toContain('KHÔNG hỏi lại')
    expect(block).toContain('tin mới nhất đây')
    expect(block).toContain('tin giữa')
    expect(block).toContain('hãy luôn báo mốc đúng hạn')
    expect(block).not.toContain('ngữ cảnh cũ xưa rồi')
  })
})
