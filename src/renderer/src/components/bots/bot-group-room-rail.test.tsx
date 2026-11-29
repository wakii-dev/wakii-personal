// @vitest-environment happy-dom

// Room redesign B — activity rail: thẻ bot live (duration), verdict card
// signature, khối rảnh; items strip identity-safe (chip không gán tên bot);
// i18n parity en/vi cho label mới.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { BotItem } from '../../../../shared/bots/bot-items'
import enLocale from '../../i18n/locales/en.json'
import viLocale from '../../i18n/locales/vi.json'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import {
  BotGroupRoomRail,
  latestVerdictLine,
  verdictPills,
  type RailMember
} from './bot-group-room-rail'
import { botTaskRows } from './bot-group-room-tasks'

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
  groupId: 'wakii-hq',
  sequence: 0,
  author: { kind: 'system', name },
  text,
  createdAt: at,
  turns: [],
  ...(lifecycle ? { lifecycle } : {})
})

const members: RailMember[] = [
  { name: 'warden', working: true, doing: 're-review diff c6446218' },
  { name: 'mason', working: false, doing: null }
]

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

describe('BotGroupRoomRail (redesign B)', () => {
  it('thẻ live từng bot đang chạy + khối rảnh gộp', async () => {
    await render(<BotGroupRoomRail members={members} messages={[]} updatedAt={1_795_000_000_000} />)
    const cards = document.querySelectorAll('[data-testid="room-rail-card"]')
    expect(cards).toHaveLength(1)
    expect(cards[0].textContent).toContain('warden')
    expect(cards[0].textContent).toContain('re-review diff c6446218')
    expect(cards[0].textContent).toContain('0m')
    const idle = document.querySelector('[data-testid="room-rail-idle"]')
    expect(idle?.textContent).toContain('mason')
    expect(document.querySelector('[data-testid="room-rail-verdict"]')).toBeNull()
  })

  it('verdict card signature: pill theo outcome + mono pill hash, mới nhất thắng', async () => {
    const messages = [
      systemLine('v1', 'warden', 'review xong c6446218929', 1000, {
        operationId: 'op1',
        stage: 'settled',
        outcome: 'failed'
      }),
      systemLine('v2', 'smith', 'settled ok không hash', 2000, {
        operationId: 'op2',
        stage: 'settled',
        outcome: 'ok'
      })
    ]
    expect(latestVerdictLine(messages)?.name).toBe('smith')
    await render(<BotGroupRoomRail members={members} messages={messages} updatedAt={null} />)
    const card = document.querySelector('[data-testid="room-rail-verdict"]')
    expect(card?.textContent).toContain('PASS')
    // Verdict mới nhất không có hash → không render pill mono rỗng.
    expect(card?.querySelectorAll('span.font-mono')).toHaveLength(0)
  })

  it('verdictPills: trích hash + range, dedupe, cap 4', () => {
    expect(verdictPills('dd1f8017fc5..c6446218929 và a1b2c3d4e5 khác')).toEqual([
      'dd1f8017fc5..c6446218929',
      'a1b2c3d4e5'
    ])
    expect(verdictPills('không có gì')).toEqual([])
  })

  it('i18n parity: label mới có ở cả en + vi', () => {
    for (const key of ['railRunning', 'railIdle', 'railMore', 'roomTyping', 'roomUpdatedAt']) {
      expect(enLocale.bots.groups[key as keyof typeof enLocale.bots.groups]).toBeTruthy()
      expect(viLocale.bots.groups[key as keyof typeof viLocale.bots.groups]).toBeTruthy()
    }
  })
})

describe('botTaskRows items strip (identity-safe)', () => {
  const bot = { id: 'b1', name: 'smith', hostId: 'local' as const }
  const item = (over: Record<string, unknown>) =>
    ({
      uid: 'u1',
      number: 6,
      title: 'Room tự thở',
      status: 'working',
      wait: null,
      question: null,
      snoozedUntil: null,
      ...over
    }) as unknown as BotItem

  it('chip chỉ nói #number + title + lý do — không gán tên bot', () => {
    const rows = botTaskRows(bot, [
      item({ status: 'waiting', wait: { text: 'chờ #6 merge', at: 0 }, title: 'Sync dispatch' }),
      item({})
    ])
    expect(rows[0]).toMatchObject({ state: 'working', title: 'Room tự thở' })
    expect(rows[1]).toMatchObject({ state: 'waiting', reason: 'chờ #6 merge' })
    // Reason đa dòng chỉ lấy dòng đầu.
    expect(
      botTaskRows(bot, [
        item({ uid: 'u9', status: 'waiting', wait: { text: 'dòng một\ndòng hai', at: 0 } })
      ])[0].reason
    ).toBe('dòng một')
  })
})
