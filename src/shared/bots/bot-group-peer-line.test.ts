// A worker report after a Stop is its own post: the room line must not read as a follow-up.
import { describe, expect, it } from 'vitest'
import type { BotGroupMessage } from './bot-group-schema'
import { botGroupPeerLine } from './bot-group-peer-line'

const report = {
  id: 'report-1',
  groupId: 'room-1',
  sequence: 3,
  author: { kind: 'bot', id: 'bot-0', name: 'Smith' },
  text: 'the fix landed',
  createdAt: 0,
  fromReports: true as const,
  turns: []
} as BotGroupMessage

describe('botGroupPeerLine', () => {
  it('names a fromReports line as a worker report, not a follow-up', () => {
    expect(botGroupPeerLine(report)).toEqual({ kind: 'reports', bot: 'Smith' })
  })
  it('still reads an older plain line as a follow-up', () => {
    const { fromReports: _dropped, ...followed } = report
    expect(botGroupPeerLine(followed)).toEqual({ kind: 'followed', bot: 'Smith' })
  })
})
