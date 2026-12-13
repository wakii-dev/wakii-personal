// @vitest-environment happy-dom

// Presence tiles (hướng B, spec direction-B-spec.md): hook-ships-JSX — bar đầu
// room (tile duyệt + tile bot chạy + presence tổng), sysblock trong stream.
// Duration tick client-side; tile duyệt tái dùng RPC hold của ApprovalDock.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup, BotGroupMessage } from '../../../../shared/bots/bot-group'
import type { BotGroupSession } from './BotGroupSessionReader'
import { approvalActions, formatDuration, useBotGroupPresenceBar } from './bot-group-presence-bar'

const bot = { id: 'bot-1', name: 'Ana', hostId: 'local' } as Bot
const defaultBots: readonly Bot[] = [bot]

const base = 1_795_000_000_000

function sessionFixture(isWorking: boolean, prompts: unknown[] = []): BotGroupSession {
  return {
    isWorking,
    prompts,
    respond: vi.fn(async () => null),
    cancel: vi.fn(async () => {})
  } as unknown as BotGroupSession
}

const approvalBody = {
  kind: 'approval',
  title: 'Run tests',
  toolName: 'bash',
  options: [
    { id: 'allow', label: 'Allow', intent: 'allow' },
    { id: 'deny', label: 'Deny', intent: 'reject' }
  ]
}

const prompt = { itemId: 'p1', revision: 1, body: approvalBody } as unknown as never

function groupFixture(members: { botId: string; sessionId: string }[]): BotGroup {
  return { id: 'g1', hostId: 'local', members } as unknown as BotGroup
}

function messageFixture(text: string, botId = 'bot-1'): BotGroupMessage {
  return {
    id: `m-${botId}-${text.length}`,
    groupId: 'g1',
    sequence: 1,
    author: { kind: 'bot', id: botId, name: 'Ana' },
    text,
    createdAt: base,
    turns: [{ botId, operationId: `op-${botId}`, revoked: false }]
  } as unknown as BotGroupMessage
}

function systemMessageFixture(id: string, at: number): BotGroupMessage {
  return {
    id,
    groupId: 'g1',
    sequence: 1,
    author: { kind: 'system', name: 'runtime' },
    text: 'took the dispatch',
    createdAt: at,
    turns: []
  } as unknown as BotGroupMessage
}

function Harness({
  bots = defaultBots,
  group,
  sessions,
  messages
}: {
  bots?: readonly Bot[]
  group: BotGroup
  sessions: ReadonlyMap<string, BotGroupSession>
  messages: readonly BotGroupMessage[]
}): React.JSX.Element {
  const { barEl, sysEl } = useBotGroupPresenceBar(group, bots, sessions, messages, true)
  return (
    <>
      {barEl}
      {sysEl}
    </>
  )
}

let container: HTMLDivElement | null = null
let root: Root | null = null

async function render(element: React.ReactElement): Promise<void> {
  await act(async () => {
    if (!root) {
      root = createRoot(container!)
    }
    root.render(element)
  })
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  container?.remove()
  container = null
  root = null
})

describe('formatDuration + approvalActions (pure)', () => {
  it('formatDuration: dưới 60m "Nm", quá 60m "Hh MMm"', () => {
    expect(formatDuration(0)).toBe('0m')
    expect(formatDuration(14 * 60_000)).toBe('14m')
    expect(formatDuration(65 * 60_000)).toBe('1h 05m')
  })
  it('approvalActions: option đầu không declines = duyệt, declines = từ chối', () => {
    const approval = {
      title: 'Run tests',
      options: [
        { label: 'Deny', send: 'deny', declines: true as const },
        { label: 'Allow', send: 'allow' }
      ]
    }
    expect(approvalActions(approval)).toEqual({ approve: 'allow', reject: 'deny' })
  })
})

describe('useBotGroupPresenceBar', () => {
  it('bot working → 1 tile (tên + việc hiện tại + duration), bar đếm 1 live', async () => {
    const group = groupFixture([{ botId: 'bot-1', sessionId: 's1' }])
    const sessions = new Map([['s1', sessionFixture(true)]])
    await render(
      <Harness
        group={group}
        sessions={sessions}
        messages={[messageFixture('Building slice 2\nmore')]}
      />
    )
    const tiles = document.querySelectorAll('[data-testid="presence-tile"]')
    expect(tiles).toHaveLength(1)
    expect(tiles[0].textContent).toContain('Ana')
    expect(tiles[0].textContent).toContain('Building slice 2')
    expect(tiles[0].textContent).toMatch(/\d+m/)
    expect(document.querySelector('[data-testid="presence-live"]')?.textContent).toContain('1 live')
    expect(document.querySelector('[data-testid="presence-waiting"]')?.textContent).toContain('0')
    expect(document.querySelector('[data-testid="presence-idle"]')?.textContent).toContain('0')
  })

  it('prompt approval → tile "Cần bạn duyệt" đầu dải; Duyệt/Từ chối gọi respond đúng optionId', async () => {
    const group = groupFixture([{ botId: 'bot-1', sessionId: 's1' }])
    const session = sessionFixture(false, [prompt])
    const sessions = new Map([['s1', session]])
    await render(<Harness group={group} sessions={sessions} messages={[]} />)
    const tile = document.querySelector('[data-testid="approval-tile"]')
    expect(tile).not.toBeNull()
    // Tile duyệt đứng TRƯỚC tile bot trong dải (spec: nổi nhất, đầu dải).
    expect(tile!.previousElementSibling).toBeNull()
    expect(tile?.textContent).toContain('Run tests')
    expect(tile?.textContent).toContain('bash')
    const approve = tile!.querySelector('[data-testid="approval-approve"]')
    const reject = tile!.querySelector('[data-testid="approval-reject"]')
    expect(approve).not.toBeNull()
    expect(reject).not.toBeNull()
    await act(async () => {
      approve!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    await act(async () => {
      reject!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    const respond = vi.mocked(session.respond)
    expect(respond).toHaveBeenCalledTimes(2)
    expect(respond).toHaveBeenNthCalledWith(1, prompt, { kind: 'option', optionId: 'allow' })
    expect(respond).toHaveBeenNthCalledWith(2, prompt, { kind: 'option', optionId: 'deny' })
    expect(document.querySelector('[data-testid="presence-waiting"]')?.textContent).toContain('1')
  })

  it('0 prompt → tile duyệt ẩn hẳn; bot rảnh → không tile, đếm rảnh', async () => {
    const group = groupFixture([{ botId: 'bot-1', sessionId: 's1' }])
    const sessions = new Map([['s1', sessionFixture(false)]])
    await render(<Harness group={group} sessions={sessions} messages={[]} />)
    expect(document.querySelector('[data-testid="approval-tile"]')).toBeNull()
    expect(document.querySelectorAll('[data-testid="presence-tile"]')).toHaveLength(0)
    expect(document.querySelector('[data-testid="presence-idle"]')?.textContent).toContain('1')
    expect(document.querySelector('[data-testid="presence-live"]')?.textContent).toContain('0')
  })

  it('>6 bot chạy → 6 tile + "+N đang chạy" mở popover liệt kê tên còn lại', async () => {
    const bots = [1, 2, 3, 4, 5, 6, 7, 8].map(
      (n) => ({ id: `bot-${n}`, name: `Bot-${n}`, hostId: 'local' }) as Bot
    )
    const group = groupFixture(bots.map((b) => ({ botId: b.id, sessionId: `s-${b.id}` })))
    const sessions = new Map(bots.map((b) => [`s-${b.id}`, sessionFixture(true)]))
    await render(
      <Harness
        bots={bots}
        group={group}
        sessions={sessions}
        messages={bots.map((b) => messageFixture(`Task ${b.name}`, b.id))}
      />
    )
    expect(document.querySelectorAll('[data-testid="presence-tile"]')).toHaveLength(6)
    const more = document.querySelector('[data-testid="presence-more"]')
    expect(more?.textContent).toContain('+2')
    expect(document.querySelector('[data-testid="presence-more-list"]')).toBeNull()
    await act(async () => {
      more!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    const list = document.querySelector('[data-testid="presence-more-list"]')
    expect(list?.textContent).toContain('Bot-7')
    expect(list?.textContent).toContain('Bot-8')
  })

  it('sysblock: không system message → ẩn; >8 event → gộp mặc định, bấm nút mở', async () => {
    const group = groupFixture([{ botId: 'bot-1', sessionId: 's1' }])
    const sessions = new Map([['s1', sessionFixture(false)]])
    await render(<Harness group={group} sessions={sessions} messages={[]} />)
    expect(document.querySelector('[data-testid="bot-group-sys-block"]')).toBeNull()
    const system = Array.from({ length: 9 }, (_, i) =>
      systemMessageFixture(`sys-${i}`, base + i * 61_000)
    )
    await render(<Harness group={group} sessions={sessions} messages={system} />)
    const block = document.querySelector('[data-testid="bot-group-sys-block"]')
    expect(block?.textContent).toContain('9')
    expect(document.querySelectorAll('[data-sys-block-event]')).toHaveLength(0)
    await act(async () => {
      document
        .querySelector('[data-testid="sys-block-toggle"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(document.querySelectorAll('[data-sys-block-event]')).toHaveLength(9)
    expect(document.querySelector('[data-testid="bot-group-sys-block"]')?.textContent).toContain(
      'took the dispatch'
    )
  })
})

describe('i18n parity en/vi cho label mới', () => {
  const keys = [
    'presenceNeedsYou',
    'presenceApprove',
    'presenceReject',
    'presenceMergedTasks',
    'presenceLive',
    'presenceWaiting',
    'presenceIdle',
    'presenceStarted',
    'presenceUpdatedAt',
    'sysBlockTitle'
  ]
  it('mọi key mới có ở cả en.json + vi.json, placeholder khớp', () => {
    const localesDir = join(import.meta.dirname, '../../i18n/locales')
    const groups = (file: string) =>
      (
        JSON.parse(readFileSync(join(localesDir, file), 'utf8')) as {
          bots: { groups: Record<string, string> }
        }
      ).bots.groups
    const en = groups('en.json')
    const vi = groups('vi.json')
    const placeholders = (value: string) => [...value.matchAll(/\{\{[^}]+\}\}/g)].map((m) => m[0])
    for (const key of keys) {
      expect(en[key], `en.json thiếu bots.groups.${key}`).toBeTruthy()
      expect(vi[key], `vi.json thiếu bots.groups.${key}`).toBeTruthy()
      expect(placeholders(en[key] ?? '')).toEqual(placeholders(vi[key] ?? ''))
    }
  })
})
