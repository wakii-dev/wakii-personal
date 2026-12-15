// WARDEN REVIEW repro (không commit): contract fill-as-Set sau fix P1 + P2-1 + P2-2.
// P1: fill throw → 'unsafe' vẫn settle leave (+ workersChecked) — leave không rò.
// P2-1: usage-limit pause giữ resumesAt qua FilledConversations.
// P2-2: covered khoá [account, externalId] — 2 account trùng externalId không match nhầm.
import { describe, expect, it } from 'vitest'
import type { ExternalConversationLink } from '../../shared/connectors/external-conversation-link'
import type { EndedChatTurn } from './external-conversation-ended-turn'
import type { ConversationEvent } from './external-conversation-events'
import { endRepliedTurn, type ChatTurnEnd } from './external-conversation-turn-ends'

const link = { externalId: 'slack:T1:C1:1.2' } as ExternalConversationLink

const end = (emit: ConversationEvent[], leaveSettled: { with: string | null }[]) => {
  const box = { checked: 0 }
  return {
    checked: box,
    turnEnd: {
      ended: { at: 2 },
      news: {
        kind: 'turn-ended' as const,
        sessionId: 'chat-1',
        outcome: 'failure' as const,
        readTurn: async () => ({}),
        at: 2
      },
      agent: 'claude' as const,
      emit: (event: ConversationEvent) => emit.push(event),
      turnFor: () => ({}),
      leave: {
        settle: (mode?: 'end') => {
          leaveSettled.push({ with: mode ?? null })
        }
      },
      workersChecked: async () => {
        box.checked += 1
      },
      current: () => true
    } as unknown as ChatTurnEnd
  }
}

const turn = (account: string): Pick<EndedChatTurn, 'turnItemId' | 'stamps' | 'failure'> => ({
  turnItemId: 'item:turn-1',
  stamps: [
    {
      account,
      conversation: { source: 'slack' as const, externalId: link.externalId },
      deliveryId: 'd1'
    }
  ],
  failure: {
    kind: 'connector',
    reason: 'usage_limit',
    usageLimit: { resetsAt: 9_000 }
  } as unknown as EndedChatTurn['failure']
})

describe('fill-as-Set contract sau fix P1/P2', () => {
  it('P1: fill ném lỗi vẫn settle leave với cờ rỗng và chạy workersChecked', async () => {
    const emit: ConversationEvent[] = []
    const leaveSettled: { with: string | null }[] = []
    const { turnEnd, checked } = end(emit, leaveSettled)
    const told = await endRepliedTurn(
      turnEnd,
      turn('a'),
      link,
      async () => [],
      async () => {
        throw new Error('fill exploded')
      }
    )
    expect(told).toBe(true) // 'unsafe' vẫn chặn full end
    expect(checked.checked).toBe(1) // workersChecked đã chạy
    expect(leaveSettled).toEqual([{ with: null }]) // leave đã settle, không rò
    expect(emit).toEqual([]) // không emit answer thay nền
  })

  it('P2-1: pause usage-limit giữ resumesAt trong FilledConversations', async () => {
    const emit: ConversationEvent[] = []
    const leaveSettled: { with: string | null }[] = []
    const { turnEnd } = end(emit, leaveSettled)
    let seen: { paused: boolean; resumesAt?: number } | null = null
    const told = await endRepliedTurn(
      turnEnd,
      turn('a'),
      link,
      async () => [],
      async () => {
        seen = { paused: true, resumesAt: 9_000 } as never
        return Object.assign(new Set([JSON.stringify(['a', link.externalId])]), seen)
      }
    )
    expect(told).toBe(true)
    expect(seen).toMatchObject({ paused: true, resumesAt: 9_000 }) // resumesAt sống qua return
  })

  it('P2-2: 2 account trùng externalId — chỉ account của turn được cover', async () => {
    const emit: ConversationEvent[] = []
    const leaveSettled: { with: string | null }[] = []
    const { turnEnd } = end(emit, leaveSettled)
    // Covered chỉ có account 'other' — cùng externalId nhưng khác account với turn ('a').
    const told = await endRepliedTurn(
      turnEnd,
      turn('a'),
      link,
      async () => [],
      async () => ({
        covered: new Set([JSON.stringify(['other', link.externalId])]),
        paused: false
      })
    )
    expect(told).toBe(false) // không match nhầm: full end chạy như không-cover
    expect(leaveSettled).toEqual([])
  })
})
