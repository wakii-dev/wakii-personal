// @vitest-environment happy-dom

// Showcase stage 4a — chip 🤖 trên tin bot trong room feed (RED-first, spec
// ~/.claude/chat/specs/demo-bot-badge.md): tin role='bot' có badge 🤖 nhỏ cạnh
// tên sender (phân biệt tin bot với người); tin role khác KHÔNG badge.
// KHÔNG impl trong stage này — test phải RED vì message-item.tsx chưa render badge.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatMessageList } from './chat-pane-widgets'
import type { TeamChatMessage } from './room-utils'

const onReply = vi.fn()
const onScroll = vi.fn()
const scrollRef = { current: null }

let container: HTMLDivElement | null = null
let root: Root | null = null

const msg = (over: Partial<TeamChatMessage>): TeamChatMessage => ({
  at: Date.now(),
  from: 'HoiVu',
  role: 'bot',
  channel: 'orca',
  text: 'tin bot trả lời room',
  ...over
})

async function renderList(visible: TeamChatMessage[], pending: TeamChatMessage[]): Promise<void> {
  await act(async () => {
    root = createRoot(container!)
    root.render(
      <ChatMessageList
        scrollRef={scrollRef}
        onScroll={onScroll}
        older={[]}
        visible={visible}
        pending={pending}
        mmLivePath={null}
        onReply={onReply}
      />
    )
  })
}

const count = (sel: string): number => container?.querySelectorAll(sel).length ?? 0
const text = (sel: string): string | undefined =>
  container?.querySelector(sel)?.textContent ?? undefined

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'))
  onReply.mockClear()
})

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  container = null
  root = null
})

describe('chip 🤖 trên tin bot trong room feed', () => {
  it('tin role=bot render badge 🤖 cạnh tên sender', async () => {
    await renderList([msg({})], [])
    expect(count('[data-testid="msg-bot-badge"]')).toBe(1)
    expect(text('[data-testid="msg-bot-badge"]')).toContain('🤖')
  })

  it('tin role=owner không có badge bot', async () => {
    await renderList([msg({ from: 'owner', role: 'owner' })], [])
    // guard chống pass rỗng: tin render thật, chỉ badge là vắng
    expect(count('[data-testid="chat-msg-row"]')).toBe(1)
    expect(count('[data-testid="msg-bot-badge"]')).toBe(0)
  })

  it('tin role=captain không có badge bot', async () => {
    await renderList([msg({ from: 'captain', role: 'captain' })], [])
    expect(count('[data-testid="chat-msg-row"]')).toBe(1)
    expect(count('[data-testid="msg-bot-badge"]')).toBe(0)
  })

  it('tin role=system không có badge bot', async () => {
    await renderList([msg({ from: 'system', role: 'system', text: '🤖 đã gọi HoiVu' })], [])
    expect(count('[data-testid="chat-msg-system-line"]')).toBe(1)
    expect(count('[data-testid="msg-bot-badge"]')).toBe(0)
  })
})
