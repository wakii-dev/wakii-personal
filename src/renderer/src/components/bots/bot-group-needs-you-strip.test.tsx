// @vitest-environment happy-dom

// Needs-you strip: đọc-only — gộp asks + items needs-you của cả nhóm, nút chỉ
// MỞ item (không bao giờ duyệt/trả lời ở strip). Ẩn khi rỗng hoặc chưa ready.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../shared/bot-types'
import type { BotItem } from '../../../../shared/bots/bot-items'
import { openBotItem } from './items/bot-item-open'

vi.mock('./items/bot-item-open', () => ({ openBotItem: vi.fn() }))
vi.mock('@/lib/window-activity/use-now', () => ({ useNow: () => 1_795_000_000_000 }))

const bot = { id: 'bot-ana', name: 'Ana', hostId: 'local' } as Bot

const item = {
  uid: 'item-38',
  number: 38,
  owner: { botId: 'bot-ana', name: 'Ana' },
  title: 'Ship slice 1'
} as unknown as BotItem

// useBotGroupItems được mock đúng seam strip đọc: readers phải render để report
// callback sống, needs_you + needs là hai nguồn của tổng.
let fixture: Record<string, unknown> = {}
vi.mock('./use-bot-group-items', () => ({
  useBotGroupItems: () => fixture
}))

function useFixture(needs_you: unknown[], needs: unknown[], ready = true): void {
  fixture = {
    readers: null,
    ready,
    list: { groups: { needs_you } },
    needs,
    botOf: () => bot,
    needBot: () => bot
  }
}

let container: HTMLDivElement | null = null
let root: Root | null = null

beforeEach(() => {
  vi.mocked(openBotItem).mockClear()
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

describe('BotGroupNeedsYouStrip', () => {
  it('hiện tổng needs-you: items needs_you + asks, nút chỉ mở item', async () => {
    useFixture([item], [{ key: 'bot-ana:ask-1', kind: 'side-chat', title: '' }])
    const { BotGroupNeedsYouStrip } = await import('./bot-group-needs-you-strip')
    await render(<BotGroupNeedsYouStrip members={[bot]} />)
    const strip = document.querySelector('[data-testid="bot-group-needs-you-strip"]')
    expect(strip).not.toBeNull()
    expect(strip?.textContent).toContain('2')
    expect(strip?.textContent).toContain('Open item #38')
    expect(strip?.textContent).toContain('Ana — waiting on you')
    // Đọc-only: đúng một nút (mở item), không nút duyệt/trả lời nào khác.
    expect(strip?.querySelectorAll('button')).toHaveLength(1)
  })

  it('click nút item gọi openBotItem(bot, uid, ownerBotId) — không act trên item', async () => {
    useFixture([item], [])
    const { BotGroupNeedsYouStrip } = await import('./bot-group-needs-you-strip')
    await render(<BotGroupNeedsYouStrip members={[bot]} />)
    const button = document.querySelector('[data-testid="bot-group-needs-you-strip"] button')
    expect(button).not.toBeNull()
    await act(async () => {
      button!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(openBotItem).toHaveBeenCalledOnce()
    expect(openBotItem).toHaveBeenCalledWith(bot, 'item-38', 'bot-ana')
  })

  it('ẩn khi không có gì needs-you', async () => {
    useFixture([], [])
    const { BotGroupNeedsYouStrip } = await import('./bot-group-needs-you-strip')
    await render(<BotGroupNeedsYouStrip members={[bot]} />)
    expect(document.querySelector('[data-testid="bot-group-needs-you-strip"]')).toBeNull()
  })

  it('ẩn khi chưa ready (đang đọc máy member)', async () => {
    useFixture([item], [], false)
    const { BotGroupNeedsYouStrip } = await import('./bot-group-needs-you-strip')
    await render(<BotGroupNeedsYouStrip members={[bot]} />)
    expect(document.querySelector('[data-testid="bot-group-needs-you-strip"]')).toBeNull()
  })
})
