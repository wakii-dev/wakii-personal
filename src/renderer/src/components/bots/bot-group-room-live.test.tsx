// @vitest-environment happy-dom

// Item 6 — room live (renderer): system-line coalesce (B1), verdict rows red on failure (A3),
// seats (C1) and open problems (C2) from the room's own messages; A2's reports line.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import { botGroupPeerLine } from '../../../../shared/bots/bot-group-peer-line'
import {
  BotGroupRoomStrip,
  BotGroupSystemLineRow,
  coalescedSystemLineIds,
  roomLiveProblems,
  roomLiveSeats
} from './bot-group-room-live'

let container: HTMLDivElement | null = null
let root: Root | null = null

const systemLine = (
  id: string,
  name: string,
  text: string,
  at: number,
  lifecycle?: BotGroupMessage['lifecycle']
): BotGroupMessage => ({
  id,
  groupId: 'g',
  sequence: 0,
  author: { kind: 'system', name },
  text,
  createdAt: at,
  turns: [],
  ...(lifecycle ? { lifecycle } : {})
})

const post = (overrides: Partial<BotGroupMessage> = {}): BotGroupMessage => ({
  id: 'm1',
  groupId: 'g',
  sequence: 1,
  author: { kind: 'owner' },
  text: 'Fix the P1 first',
  createdAt: 1_000,
  turns: [],
  ...overrides
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(() => {
  root?.unmount()
  container?.remove()
  container = null
  root = null
})

async function render(element: React.ReactElement): Promise<void> {
  await act(async () => {
    root = createRoot(container!)
    root.render(element)
  })
}

describe('coalescedSystemLineIds (B1)', () => {
  it('hides repeat lines of the same kind and bot inside one minute', () => {
    const messages = [
      systemLine('a', 'warden', 'warden took the dispatch', 0, {
        operationId: 'op1',
        stage: 'started'
      }),
      systemLine('b', 'warden', 'warden took the dispatch', 5_000, {
        operationId: 'op2',
        stage: 'started'
      })
    ]
    expect(coalescedSystemLineIds(messages)).toEqual(new Set(['a']))
    expect(coalescedSystemLineIds(messages, 1_000)).toEqual(new Set())
  })

  it('keeps lines of different bots, kinds, or minutes apart', () => {
    const messages = [
      systemLine('a', 'warden', 'warden took the dispatch', 0, {
        operationId: 'op1',
        stage: 'started'
      }),
      systemLine('b', 'smith', 'smith took the dispatch', 1_000, {
        operationId: 'op2',
        stage: 'started'
      }),
      systemLine('c', 'warden', 'warden took the dispatch', 61_000, {
        operationId: 'op3',
        stage: 'started'
      }),
      systemLine('d', 'warden', '⚙ warden finished — ok', 2_000, {
        operationId: 'op1',
        stage: 'settled',
        outcome: 'ok'
      })
    ]
    expect(coalescedSystemLineIds(messages)).toEqual(new Set())
  })

  it('keeps the newest of a bucket and hides the older ones', () => {
    const messages = [
      systemLine('a', 'warden', 'first', 0, { operationId: 'op1', stage: 'started' }),
      systemLine('b', 'warden', 'second', 30_000, { operationId: 'op2', stage: 'started' }),
      systemLine('c', 'warden', 'third', 45_000, { operationId: 'op3', stage: 'started' })
    ]
    expect(coalescedSystemLineIds(messages)).toEqual(new Set(['a', 'b']))
  })

  it('ignores member posts entirely', () => {
    expect(coalescedSystemLineIds([post()])).toEqual(new Set())
  })
})

describe('BotGroupSystemLineRow (A3)', () => {
  it('draws the main-side text, quiet for ok', async () => {
    await render(
      <BotGroupSystemLineRow
        message={systemLine('a', 'warden', '⚙ warden finished — ok', 0, {
          operationId: 'op1',
          stage: 'settled',
          outcome: 'ok'
        })}
      />
    )
    const row = document.querySelector('[data-group-system-line="settled"]')
    expect(row?.textContent).toBe('⚙ warden finished — ok')
    expect(row?.getAttribute('role')).toBeNull()
    expect(row?.className).not.toContain('text-destructive')
  })

  it('reads red and alerts for a failed turn', async () => {
    await render(
      <BotGroupSystemLineRow
        message={systemLine('a', 'warden', '⚙ warden finished — failed', 0, {
          operationId: 'op1',
          stage: 'settled',
          outcome: 'failed'
        })}
      />
    )
    const row = document.querySelector('[data-group-system-outcome="failed"]')
    expect(row?.getAttribute('role')).toBe('alert')
    expect(row?.className).toContain('text-destructive')
  })
})

describe('roomLiveSeats (C1)', () => {
  it('lists only working members with the brief of their latest turn', () => {
    const messages = [
      post({ id: 'm1', text: 'Review branch b09ff4 and the failing gate', turns: [] }),
      post({
        id: 'm2',
        author: { kind: 'bot', id: 'warden', name: 'warden' },
        text: 'First brief',
        turns: [{ operationId: 'op0', botId: 'warden', botName: 'warden' } as never]
      }),
      post({
        id: 'm3',
        author: { kind: 'owner' },
        text: 'Fix the P1 first\nthen look at CI',
        turns: [{ operationId: 'op1', botId: 'smith', botName: 'smith' } as never]
      })
    ]
    const seats = roomLiveSeats(
      [
        { botId: 'warden', name: 'warden', working: true },
        { botId: 'smith', name: 'smith', working: false },
        { botId: 'weaver', name: 'weaver', working: true }
      ],
      messages
    )
    expect(seats).toEqual([
      { botId: 'warden', name: 'warden', task: 'First brief' },
      { botId: 'weaver', name: 'weaver', task: null }
    ])
  })

  it('cuts a long brief to one line', () => {
    const messages = [
      post({
        id: 'm1',
        text: 'x'.repeat(60),
        turns: [{ operationId: 'op1', botId: 'smith', botName: 'smith' } as never]
      })
    ]
    const seats = roomLiveSeats([{ botId: 'smith', name: 'smith', working: true }], messages)
    expect(seats[0]?.task?.length).toBe(48)
    expect(seats[0]?.task?.endsWith('…')).toBe(true)
  })
})

describe('roomLiveProblems (C2)', () => {
  it('counts a stored turn error and failed or unanswered member asks', () => {
    const messages = [
      post({
        id: 'm1',
        turns: [{ operationId: 'op1', botId: 'smith', botName: 'smith', error: 'provider 500' } as never]
      }),
      post({
        id: 'm2',
        author: { kind: 'bot', id: 'warden', name: 'warden' },
        remoteAsks: [
          {
            environmentId: 'e',
            botId: 'weaver',
            chatSessionId: 'c1',
            computer: 'mac',
            joinedAfter: 0,
            name: 'weaver',
            avatar: null,
            agent: 'claude',
            requestId: 'r1',
            state: 'sent'
          }
        ]
      }),
      post({
        id: 'm3',
        author: { kind: 'bot', id: 'warden', name: 'warden' },
        remoteAsks: [
          {
            environmentId: 'e',
            botId: 'weaver',
            chatSessionId: 'c2',
            computer: 'mac',
            joinedAfter: 0,
            name: 'weaver',
            avatar: null,
            agent: 'claude',
            requestId: 'r2',
            state: 'sent',
            reply: { kind: 'answer', text: 'done' }
          }
        ]
      })
    ]
    const problems = roomLiveProblems(messages)
    expect(problems.map((problem) => problem.id)).toEqual(['op1', 'm2:r1'])
    expect(problems[0]?.text).toBe('provider 500')
  })
})

describe('BotGroupRoomStrip (C1+C2)', () => {
  it('draws nothing when nothing works and nothing is open', async () => {
    await render(<BotGroupRoomStrip seats={[]} problems={[]} />)
    expect(document.querySelector('[data-testid="bot-group-room-strip"]')).toBeNull()
  })

  it('shows working seats and a red problems chip that lists them on click', async () => {
    await render(
      <BotGroupRoomStrip
        seats={[{ botId: 'smith', name: 'smith', task: 'Fix the P1 first' }]}
        problems={[{ id: 'op1', name: 'warden', text: 'provider 500', at: 0 }]}
      />
    )
    const strip = document.querySelector('[data-testid="bot-group-room-strip"]')
    expect(strip?.textContent).toContain('1 working')
    expect(strip?.textContent).toContain('smith')
    const chip = document.querySelector('[data-testid="bot-group-room-problems"]')
    expect(chip?.textContent).toContain('1 open problems')
    expect(chip?.className).toContain('text-destructive')
    expect(document.querySelector('[data-room-live-problem]')).toBeNull()
    await act(async () => {
      chip?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(document.querySelector('[data-room-live-problem]')?.textContent).toContain(
      'warden: provider 500'
    )
  })
})

describe('botGroupPeerLine reports branch (A2)', () => {
  it('says a worker report line, not a follow-up', () => {
    const line = botGroupPeerLine(
      post({
        id: 'm9',
        author: { kind: 'bot', id: 'smith', name: 'smith' },
        fromReports: true
      })
    )
    expect(line).toEqual({ kind: 'reports', bot: 'smith' })
  })
})
