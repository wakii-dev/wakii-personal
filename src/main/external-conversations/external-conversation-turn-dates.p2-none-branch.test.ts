// REPRO P2#1 (warden review TurnDates): endedTurn() nhánh 'none' gọi this.ended.delete — xoá sổ
// ended trái hợp đồng của gap() ("Ended turns stay ended"). Một end rơi lạc qua gap (hoặc end
// nghe hai lần sau 'ended') xoá date của turn đã end thật → row còn hiện date đó bị đọc là turn
// mới → turn ma sau gap.
import { describe, expect, it } from 'vitest'
import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import { TurnDates } from './external-conversation-turn-dates'

const P = 'pane-1'

// A working row on the ended turn's date: must read as that turn again, never a new one.
const row = (stateStartedAt: number): AgentStatusIpcPayload => ({
  paneKey: P,
  state: 'working',
  prompt: '',
  connectionId: null,
  receivedAt: stateStartedAt,
  stateStartedAt,
  structuredHost: 'owned'
})

describe('P2#1: endedTurn nhánh none giữ sổ ended', () => {
  it('end rơi lạc qua gap không được xoá date của turn đã end', () => {
    const d = new TurnDates()
    d.started(P, 1_000, 'X')
    expect(d.endedTurn(P)).toBe('ended')
    expect(d.isEnded(P, 1_000)).toBe(true)

    d.gap() // watch went: open xoá, ended phải ở nguyên
    expect(d.isEnded(P, 1_000)).toBe(true)

    // End rơi lạc sau gap: không có turn mở → nhánh 'none'. Hợp đồng: ended stays ended.
    expect(d.endedTurn(P)).toBe('none')
    expect(d.isEnded(P, 1_000)).toBe(true) // ĐỎ trước fix: false → row 1_000 mở turn ma
    expect(d.leadWorking(P, row(1_000))).toBe(false)
  })

  it('end nghe hai lần sau khi turn kết thúc cũng giữ nguyên sổ ended', () => {
    const d = new TurnDates()
    d.started(P, 2_000, 'Y')
    d.endedTurn(P)
    expect(d.endedTurn(P)).toBe('none')
    expect(d.isEnded(P, 2_000)).toBe(true) // ĐỎ trước fix: false
  })
})
