// Autonomy v2 SLICE 2 — pure helpers hand-off bot-driven: text tin hand-off,
// mode flag fallback v1, ticket-id marker (fail path host đọc), pick bot theo
// seat map room.
import { describe, expect, it } from 'vitest'
import {
  AUTONOMY_SENDER,
  autonomyHandoffText,
  autonomyRunMode,
  autonomyTicketIdFromText,
  pickBotName
} from './autonomy-handoff.mjs'

const TICKET = {
  id: 'tick-123',
  identifier: 'HOI-73',
  status: 'queued',
  attempts: 0,
  created_at: 1,
  updated_at: 2
}

describe('autonomyHandoffText', () => {
  it('chứa @bot, identifier, marker id= và room để router + fail path đọc', () => {
    const text = autonomyHandoffText(TICKET, 'Scout', 'orca')
    expect(text).toContain('@Scout')
    expect(text).toContain('HOI-73')
    expect(text).toContain('id=tick-123')
    expect(text).toContain('#orca')
  })
  it('HOI-77: mang chỉ dẫn milestone giữa turn với tên bot (hết hộp đen 20 phút)', () => {
    const text = autonomyHandoffText(TICKET, 'Scout', 'orca')
    expect(text).toContain('🔧 Scout:')
    expect(text).toContain('đang <việc>')
  })
})

describe('autonomyRunMode', () => {
  it('mặc định hand-off (v2)', () => {
    expect(autonomyRunMode({})).toBe('handoff')
    expect(autonomyRunMode({ ORCA_AUTONOMY_V1_SPAWN: '' })).toBe('handoff')
    expect(autonomyRunMode({ ORCA_AUTONOMY_V1_SPAWN: '0' })).toBe('handoff')
  })
  it('env ORCA_AUTONOMY_V1_SPAWN=1 → legacy (spawnHeadlessCaptain giữ làm fallback)', () => {
    expect(autonomyRunMode({ ORCA_AUTONOMY_V1_SPAWN: '1' })).toBe('legacy')
  })
})

describe('autonomyTicketIdFromText', () => {
  it('đọc marker id=tick-123 từ tin hand-off', () => {
    expect(autonomyTicketIdFromText(autonomyHandoffText(TICKET, 'Scout', 'orca'))).toBe('tick-123')
  })
  it('tin thường không marker → null', () => {
    expect(autonomyTicketIdFromText('@Scout dò repo xong')).toBeNull()
  })
})

describe('pickBotName', () => {
  it('ghế đầu tiên có tên → tên bot', () => {
    expect(pickBotName([{ seatId: 's1', botId: 'b1', name: 'Scout' }])).toBe('Scout')
  })
  it('room không có ghế / ghế không tên → null (caller fallback v1)', () => {
    expect(pickBotName([])).toBeNull()
    expect(pickBotName([{ seatId: 's1', botId: 'b1', name: '' }])).toBeNull()
  })
})

describe('AUTONOMY_SENDER', () => {
  it('sender whitelist khớp router — là "autonomy"', () => {
    expect(AUTONOMY_SENDER).toBe('autonomy')
  })
})
