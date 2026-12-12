import { describe, expect, it } from 'vitest'
import { resolveRecipeRunChatTarget } from './recipe-run-chat-card-target'

const bots = [
  { id: 'bot-captain', name: 'captain', chatSessionId: 'sess-captain' },
  { id: 'bot-reply', name: 'hq-lead', chatSessionId: 'sess-reply' },
  { id: 'bot-noroom', name: 'scout', chatSessionId: null }
]

describe('resolveRecipeRunChatTarget', () => {
  it('group tr\u00f9ng t\u00ean room \u2192 reply bot k\u00e8m session', () => {
    const target = resolveRecipeRunChatTarget({
      room: 'wakii-hq',
      bots,
      groups: [{ name: 'wakii-hq', replyMode: { kind: 'bot', botId: 'bot-reply' } }]
    })
    expect(target).toEqual({ botId: 'bot-reply', chatSessionId: 'sess-reply' })
  })

  it('reply bot ch\u01b0a c\u00f3 Home Chat \u2192 tr\u1ea3 botId, session null (service s\u1ebd m\u1edf at-rest)', () => {
    const target = resolveRecipeRunChatTarget({
      room: 'wakii-hq',
      bots,
      groups: [{ name: 'wakii-hq', replyMode: { kind: 'bot', botId: 'bot-noroom' } }]
    })
    expect(target).toEqual({ botId: 'bot-noroom', chatSessionId: null })
  })

  it('kh\u00f4ng group \u2192 bot captain', () => {
    expect(resolveRecipeRunChatTarget({ room: 'vinext', bots, groups: [] })).toEqual({
      botId: 'bot-captain',
      chatSessionId: 'sess-captain'
    })
  })

  it('kh\u00f4ng group, kh\u00f4ng captain \u2192 null', () => {
    expect(
      resolveRecipeRunChatTarget({
        room: 'vinext',
        bots: [bots[2]!],
        groups: []
      })
    ).toBeNull()
  })
})
