// @vitest-environment happy-dom

// Item 6 — room live (renderer): system-line coalesce (B1), verdict rows red on failure (A3),
// A2's reports line, và roomMembersLive ghép member/seat strip IPC (chốt captain 29/11).
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import type { BotItem } from '../../../../shared/bots/bot-items'
import { botGroupPeerLine } from '../../../../shared/bots/bot-group-peer-line'
import { botTaskRows } from './bot-group-room-tasks'
import {
  BotGroupSystemLineRow,
  coalescedSystemLineIds,
  roomLiveProblems,
  roomMembersLive,
  type RoomMemberLive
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

  it('cron 🛑 — failed autonomy alert reads red with the stop sign', async () => {
    await render(
      <BotGroupSystemLineRow
        message={systemLine('c1', 'cron', 'autonomy cron stalled', 0, {
          operationId: 'op2',
          stage: 'cron',
          outcome: 'failed'
        })}
      />
    )
    const row = document.querySelector('[data-group-system-line="cron"]')
    expect(row?.textContent).toContain('🛑')
    expect(row?.className).toContain('text-destructive')
    expect(row?.getAttribute('role')).toBe('alert')
  })
})

describe('roomLiveProblems (C2)', () => {
  it('counts a cron 🛑 alert as an open problem', () => {
    const problems = roomLiveProblems([
      systemLine('c1', 'cron', 'autonomy cron stalled', 0, {
        operationId: 'op2',
        stage: 'cron',
        outcome: 'failed'
      })
    ])
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatchObject({ name: 'cron', code: 'cron-failed' })
    // Cron ok không thành vấn đề.
    expect(
      roomLiveProblems([
        systemLine('c2', 'cron', 'autonomy cron ran', 0, {
          operationId: 'op3',
          stage: 'cron',
          outcome: 'ok'
        })
      ])
    ).toHaveLength(0)
  })

  it('member questions come back coded, the strip translates them', () => {
    const problems = roomLiveProblems([
      post({
        id: 'm2',
        remoteAsks: [
          {
            requestId: 'r1',
            name: 'scout',
            state: 'sent'
          } as NonNullable<BotGroupMessage['remoteAsks']>[number]
        ]
      })
    ])
    expect(problems[0]?.code).toBe('unanswered')
    expect(problems[0]?.text).toBeNull()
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

describe('roomMembersLive (strip IPC — ghép member/seat theo tên)', () => {
  it('ghép theo tên không hoa thường, session working thắng, task làm dòng phụ', () => {
    const botA = { id: 'a', name: 'Smith' } as RoomMemberLive['bot']
    const botB = { id: 'b', name: 'scout' } as RoomMemberLive['bot']
    const members = roomMembersLive(
      [botA, botB],
      [
        { name: 'smith', agent: 'claude', state: 'working', task: 'merge nhánh hoi-28' },
        { name: 'scout', agent: 'claude', state: 'idle', task: '' }
      ],
      new Set(['b'])
    )
    expect(members[0]).toMatchObject({ working: true, doing: 'merge nhánh hoi-28' })
    // Session của bot đang chạy → working dù ghế nói idle.
    expect(members[1].working).toBe(true)
    expect(members[1].doing).toBeNull()
  })
})

describe('botTaskRows (C1 mở rộng — trạng thái từng task)', () => {
  const bot = { id: 'b1', name: 'smith', hostId: 'local' as const }
  const item = (over: Record<string, unknown>) =>
    ({
      uid: 'u1',
      number: 1,
      title: 'Merge nhóm B',
      status: 'working',
      wait: null,
      question: null,
      snoozedUntil: null,
      ...over
    }) as unknown as BotItem

  it('chỉ lấy item mở, đang-làm xếp trước chờ, lý do 1 dòng', () => {
    const rows = botTaskRows(bot, [
      item({
        uid: 'u2',
        status: 'waiting',
        wait: { text: 'chờ CI xanh\nchi tiết dài dòng thứ hai', at: 0 },
        title: 'Chờ CI'
      }),
      item({ uid: 'u1', status: 'working' }),
      item({
        uid: 'u3',
        status: 'needs_you',
        question: { eventId: 'e', text: 'q', gist: 'chọn A hay B' }
      }),
      item({ uid: 'u4', status: 'done' }),
      item({ uid: 'u5', status: 'planned' })
    ])
    expect(rows.map((row) => row.state)).toEqual(['working', 'waiting', 'needs-you'])
    expect(rows[1]).toMatchObject({ uid: 'u2', title: 'Chờ CI', reason: 'chờ CI xanh' })
    expect(rows[2]).toMatchObject({ reason: 'chọn A hay B' })
    expect(rows[0].reason).toBeNull()
  })

  it('tối đa 5 dòng, đang-làm trước', () => {
    const items = [
      ...Array.from({ length: 6 }, (_, index) =>
        item({ uid: `w${index}`, status: 'working', title: `việc ${index}` })
      ),
      item({ uid: 'z1', status: 'waiting', wait: { text: 'chờ', at: 0 } })
    ]
    const rows = botTaskRows(bot, items)
    expect(rows).toHaveLength(5)
    expect(rows.every((row) => row.state === 'working')).toBe(true)
  })

  it('items null → rỗng', () => {
    expect(botTaskRows(bot, null)).toEqual([])
  })
})
