// @vitest-environment happy-dom

// Needs-you strip: gộp asks + items needs-you của cả nhóm. Item binary-safe có
// nút ✓ duyệt / ✕ từ chối (owner status RPC, refusal surface, không retry mù);
// câu hỏi phức tạp + asks chỉ click-open. Ẩn khi rỗng hoặc chưa ready.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../shared/bot-types'
import type { BotItem } from '../../../../shared/bots/bot-items'
import { openBotItem } from './items/bot-item-open'

vi.mock('./items/bot-item-open', () => ({ openBotItem: vi.fn() }))
const setStatusMock = vi.fn()
vi.mock('./items/bot-item-bulk-writes', () => ({ setBotItemsStatus: setStatusMock }))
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
  setStatusMock.mockReset()
  setStatusMock.mockResolvedValue({})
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

const binaryItem = {
  ...item,
  uid: 'item-40',
  number: 40,
  title: 'Deploy hotfix',
  question: {
    eventId: 'evt-1',
    text: 'Deploy now?',
    decisions: [
      {
        question: 'Deploy now?',
        replies: [
          { label: 'Yes', recommended: true },
          { label: 'No', recommended: false }
        ]
      },
      {
        question: 'Rollback if fails?',
        replies: [
          { label: 'Yes', recommended: false },
          { label: 'No', recommended: true }
        ]
      }
    ]
  }
} as unknown as BotItem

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

  it('item binary-safe có nút ✓/✕ gọi đúng RPC params (done / canceled)', async () => {
    useFixture([binaryItem], [])
    const { BotGroupNeedsYouStrip } = await import('./bot-group-needs-you-strip')
    await render(<BotGroupNeedsYouStrip members={[bot]} />)
    const approve = document.querySelector('[data-testid="needs-you-approve"]') as HTMLButtonElement
    const reject = document.querySelector('[data-testid="needs-you-reject"]') as HTMLButtonElement
    expect(approve).not.toBeNull()
    expect(reject).not.toBeNull()
    await act(async () => {
      approve.click()
    })
    expect(setStatusMock).toHaveBeenCalledWith(bot, ['item-40'], 'done')
    await act(async () => {
      reject.click()
    })
    expect(setStatusMock).toHaveBeenCalledWith(bot, ['item-40'], 'canceled')
  })

  it('refusal (RPC throw) → surface dòng đỏ, KHÔNG retry mù', async () => {
    setStatusMock.mockRejectedValue(new Error('stale'))
    useFixture([binaryItem], [])
    const { BotGroupNeedsYouStrip } = await import('./bot-group-needs-you-strip')
    await render(<BotGroupNeedsYouStrip members={[bot]} />)
    const approve = document.querySelector('[data-testid="needs-you-approve"]') as HTMLButtonElement
    await act(async () => {
      approve.click()
    })
    expect(document.querySelector('[data-testid="needs-you-refusal"]')).not.toBeNull()
    expect(setStatusMock).toHaveBeenCalledTimes(1)
  })

  it('asks KHÔNG có nút approve/reject — chỉ text', async () => {
    useFixture([], [{ key: 'bot-ana:ask-1', kind: 'side-chat', title: '' }])
    const { BotGroupNeedsYouStrip } = await import('./bot-group-needs-you-strip')
    await render(<BotGroupNeedsYouStrip members={[bot]} />)
    expect(document.querySelector('[data-testid="needs-you-approve"]')).toBeNull()
    expect(document.querySelector('[data-testid="needs-you-reject"]')).toBeNull()
    expect(
      document
        .querySelector('[data-testid="bot-group-needs-you-strip"]')
        ?.textContent?.includes('waiting on you') ?? false
    ).toBe(true)
  })
})
