import { describe, expect, it } from 'vitest'
import { resolveRecipeRunChatSession } from './recipe-run-chat-card-target'

const bots = [
  { id: 'bot-captain', name: 'captain', chatSessionId: 'sess-captain' },
  { id: 'bot-reply', name: 'hq-lead', chatSessionId: 'sess-reply' },
  { id: 'bot-noroom', name: 'scout', chatSessionId: null }
]

describe('resolveRecipeRunChatSession', () => {
  it('group trùng tên room → chat của reply bot', () => {
    const session = resolveRecipeRunChatSession({
      room: 'wakii-hq',
      bots,
      groups: [{ name: 'wakii-hq', replyMode: { kind: 'bot', botId: 'bot-reply' } }]
    })
    expect(session).toBe('sess-reply')
  })

  it('group có tên nhưng reply bot không có chat → fallback captain', () => {
    const session = resolveRecipeRunChatSession({
      room: 'wakii-hq',
      bots: [...bots, { id: 'bot-noreply', name: 'lead2', chatSessionId: null }].filter(
        (bot) => bot.id !== 'bot-reply'
      ),
      groups: [{ name: 'wakii-hq', replyMode: { kind: 'bot', botId: 'bot-noreply' } }]
    })
    expect(session).toBe('sess-captain')
  })

  it('không group → bot captain', () => {
    expect(resolveRecipeRunChatSession({ room: 'vinext', bots, groups: [] })).toBe('sess-captain')
  })

  it('không group, không captain → null (không bao giờ tạo chat)', () => {
    expect(
      resolveRecipeRunChatSession({
        room: 'vinext',
        bots: [bots[2]!],
        groups: []
      })
    ).toBeNull()
  })
})
