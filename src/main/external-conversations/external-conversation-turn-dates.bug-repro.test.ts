// BUG REPRO round 2 (bug-hunter, không commit): TurnDates.replaced là map 1 slot —
// turn bị replace 2 LẦN liên tiếp (chưa nghe end nào) làm mất dates của turn cũ nhất:
// end của nó tới sau sẽ KHÔNG được tính là ended (isEnded=false) → row cũ có thể
// mở turn ma (phantom turn) mới.
import { describe, expect, it } from 'vitest'
import { TurnDates } from './external-conversation-turn-dates'

const P = 'pane-1'

describe('bug repro: replaced map bị overwrite khi replace kép', () => {
  it('dates của turn A mất khỏi sổ ended khi B bị C replace trước khi end A được nghe', () => {
    const d = new TurnDates()
    // Turn A mở, opener X
    d.started(P, 1_000, 'X')
    // Row đổi opener Y → B absorb (A vào replaced)
    expect(d.absorb(P, 2_000, 'Y')).toBe('next')
    // B chưa end, row đổi opener Z lần nữa → C thay B (replaced bị GHI ĐÈ = [B], mất [A])
    d.absorb(P, 3_000, 'Z')
    // End "của A" được nghe (replaced=[B] consumed như end của B)
    expect(d.endedTurn(P)).toBe('replaced')
    // End A thật sự tới sau: predecessorEnded flow trả 'phantom' — không bao giờ 'ended' cho A
    expect(d.endedTurn(P)).toBe('phantom')
    // End C: kết thúc turn mở
    expect(d.endedTurn(P)).toBe('ended')
    // INVARIANT PHỤ: date của A (1_000) phải được nhận diện là ended turn —
    // một row còn kệ date 1_000 phải là turn A đọc lại, KHÔNG được mở turn mới.
    expect(d.isEnded(P, 1_000)).toBe(true) // ĐỎ: A đã rơi khỏi sổ → false
    expect(d.isEnded(P, 2_000)).toBe(true) // B vẫn còn
    expect(d.isEnded(P, 3_000)).toBe(true) // C vẫn còn
  })
})
