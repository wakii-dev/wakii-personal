// @vitest-environment happy-dom

// HOI-62 — chip trạng thái tin owner trong feed team-chat (RED-first):
// tin owner có chip nhỏ cạnh timestamp theo trạng thái outbox: ⏳ pending
// (trong pending chưa landed), ✅ landed (tail thấy tin, khỏi pending),
// ⚠ lỗi route (pending quá 60s = give-up retry path hiện có). Tin
// worker/captain/system KHÔNG có chip. Data-only — KHÔNG IPC/DB mới.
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
  from: 'owner',
  role: 'owner',
  channel: 'orca',
  text: 'tin owner test',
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

describe('HOI-62 chip trạng thái tin owner', () => {
  it('tin pending render ⏳', async () => {
    const m = msg({})
    await renderList([m], [m])
    expect(text('[data-testid="msg-status-chip"]')).toContain('⏳')
  })

  it('tin landed render ✅', async () => {
    const m = msg({})
    await renderList([m], [])
    expect(text('[data-testid="msg-status-chip"]')).toContain('✅')
  })

  it('tin quá hạn retry render ⚠', async () => {
    const m = msg({ at: Date.now() - 61000 })
    await renderList([m], [m])
    expect(text('[data-testid="msg-status-chip"]')).toContain('⚠')
  })

  it('tin worker/captain không có chip', async () => {
    const m = msg({ from: 'captain', role: 'captain', text: 'tin captain [HOI-62]' })
    await renderList([m], [m])
    expect(count('[data-testid="msg-status-chip"]')).toBe(0)
  })
})
