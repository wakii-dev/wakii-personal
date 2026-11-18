// @vitest-environment happy-dom

// HOI-61 — thread theo ticket HOI-xx trong feed team-chat (RED-first):
// tin có mã HOI-\d+ → chip identifier cạnh timestamp; tin cùng mã liên tiếp
// (cùng kind-group, ≤5 tin không mã chen giữa) gộp card đếm + tin mới nhất hiện
// text, tin cũ thu về đếm. KHÔNG đổi thứ tự feed, KHÔNG gộp tin khác mã/không mã,
// tin system giữ nhánh riêng (không chip/không nhóm).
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
  at: 1000,
  from: 'captain',
  role: 'captain',
  channel: 'orca',
  text: 'hello room',
  ...over
})

async function renderList(older: TeamChatMessage[], visible: TeamChatMessage[]): Promise<void> {
  await act(async () => {
    root = createRoot(container!)
    root.render(
      <ChatMessageList
        scrollRef={scrollRef}
        onScroll={onScroll}
        older={older}
        visible={visible}
        pending={[]}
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

describe('ticket thread HOI-61', () => {
  it('2 tin cùng HOI-60 liên tiếp gộp 1 card đếm 2 — tin cũ thu về đếm, tin mới nhất hiện text', async () => {
    await renderList(
      [],
      [
        msg({ at: 1000, from: 'captain', text: 'HOI-60: tách tin system thành widget' }),
        msg({ at: 2000, from: 'weaver', role: 'worker', text: 'HOI-60 xong 4 test đỏ trước' })
      ]
    )
    expect(count('[data-testid="ticket-thread-card"]')).toBe(1)
    expect(text('[data-testid="ticket-thread-count"]')).toBe('2 tin')
    // tin mới nhất hiện text trong card
    expect(container?.querySelector('[data-testid="ticket-thread-card"]')?.textContent).toContain(
      'HOI-60 xong 4 test đỏ trước'
    )
    // tin cũ thu về đếm — text không render riêng
    expect(container?.textContent).not.toContain('tách tin system thành widget')
    // chip identifier vẫn có cạnh timestamp của tin mới nhất
    expect(count('[data-testid="msg-ticket-chip"]')).toBe(1)
    expect(container?.querySelector('[data-testid="msg-ticket-chip"]')?.textContent).toContain(
      'HOI-60'
    )
  })

  it('tin khác mã chen giữa phá nhóm — 3 tin mã khác nhau render như cũ (chỉ thêm chip)', async () => {
    await renderList(
      [],
      [
        msg({ at: 1000, from: 'captain', text: 'HOI-60: việc một' }),
        msg({ at: 2000, from: 'weaver', role: 'worker', text: 'HOI-61: việc hai' }),
        msg({ at: 3000, from: 'captain', text: 'HOI-60: việc ba' })
      ]
    )
    expect(count('[data-testid="ticket-thread-card"]')).toBe(0)
    expect(count('[data-testid="msg-ticket-chip"]')).toBe(3)
    expect(container?.textContent).toContain('HOI-60: việc một')
    expect(container?.textContent).toContain('HOI-61: việc hai')
    expect(container?.textContent).toContain('HOI-60: việc ba')
    expect(count('[data-testid="chat-msg-row"]')).toBe(3)
  })

  it('tin không có mã HOI render như cũ — không chip không card', async () => {
    await renderList(
      [],
      [
        msg({ at: 1000, from: 'captain', text: 'hello room' }),
        msg({ at: 2000, from: 'weaver', role: 'worker', text: 'done slice' })
      ]
    )
    expect(count('[data-testid="msg-ticket-chip"]')).toBe(0)
    expect(count('[data-testid="ticket-thread-card"]')).toBe(0)
    expect(count('[data-testid="chat-msg-row"]')).toBe(2)
  })

  it('tin system có mã HOI giữ nhánh riêng — không chip không nhóm', async () => {
    await renderList(
      [],
      [
        msg({
          at: 1000,
          from: 'system',
          role: 'system',
          text: '🔄 poll: tickets [HOI-60:building] mới 1'
        }),
        msg({ at: 2000, from: 'captain', text: 'HOI-60 nhận việc' })
      ]
    )
    expect(count('[data-testid="chat-msg-system-line"]')).toBe(1)
    expect(count('[data-testid="msg-ticket-chip"]')).toBe(1)
    expect(count('[data-testid="ticket-thread-card"]')).toBe(0)
  })
})
