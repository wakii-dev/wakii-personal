// @vitest-environment happy-dom

// HOI-60 — tin system render widget có action theo prefix (RED-first):
// 🔄 poll → Poll now (ghi slot pollNow), ⚠ watchdog → Peek (copy term_ handle),
// 🤝/✅ RECEIPT/🏖/🎟 → Status badge không nút, prefix lạ → dòng meta cũ.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MessageItem } from './message-item'
import type { TeamChatMessage } from './room-utils'

const pollNow = vi.fn()
const onReply = vi.fn()

let container: HTMLDivElement | null = null
let root: Root | null = null

const msg = (text: string): TeamChatMessage => ({
  at: 1000,
  from: 'system',
  role: 'system',
  channel: 'orca',
  text
})

async function renderMsg(text: string): Promise<void> {
  await act(async () => {
    root = createRoot(container!)
    root.render(
      <MessageItem message={msg(text)} isPending={false} mmLivePath={null} onReply={onReply} />
    )
  })
}

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'))
  ;(window as unknown as { api: unknown }).api = { teamChat: { pollNow } }
  pollNow.mockResolvedValue({ ok: true })
  onReply.mockClear()
})

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  container = null
  root = null
})

describe('tin system widget HOI-60', () => {
  it('tin 🔄 poll render nút Poll now → click ghi slot pollNow', async () => {
    await renderMsg('🔄 poll: fetched 2 · mới 1 · tickets [HOI-60]')
    const btn = container?.querySelector('[data-testid="chat-system-poll-now"]')
    expect(btn).toBeTruthy()
    await act(async () => {
      btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(pollNow).toHaveBeenCalledTimes(1)
    expect(pollNow.mock.calls[0]?.[0]?.at).toBeGreaterThan(0)
    // feedback đã bấm, nút disable
    expect(btn?.textContent).toContain('đã poll')
    expect((btn as HTMLButtonElement | null)?.disabled).toBe(true)
  })

  it('tin ⚠️ watchdog có term_ render nút Peek → click copy handle', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })
    await renderMsg('⚠️ [STUCK] weaver HOI-60 im 45 phút — term_abc123 im, check pane')
    const btn = container?.querySelector('[data-testid="chat-system-peek"]')
    expect(btn).toBeTruthy()
    expect(btn?.textContent).toContain('Peek')
    await act(async () => {
      btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(writeText).toHaveBeenCalledWith('term_abc123')
    expect(btn?.textContent).toContain('đã copy')
  })

  it('tin captain mới 🤝 = Status badge, không nút', async () => {
    await renderMsg('🤝 Captain mới #orca: term_xyz — worktree wt/orca')
    expect(container?.querySelector('[data-testid="chat-system-status-badge"]')).toBeTruthy()
    expect(container?.querySelector('[data-testid="chat-system-poll-now"]')).toBeNull()
    expect(container?.querySelector('[data-testid="chat-system-peek"]')).toBeNull()
    // tin ✅ RECEIPT cùng nhóm status
    await act(async () => {
      root?.unmount()
      root = createRoot(container!)
      root.render(
        <MessageItem
          message={msg('✅ RECEIPT: done HOI-59 — evidence 📷shot')}
          isPending={false}
          mmLivePath={null}
          onReply={onReply}
        />
      )
    })
    expect(container?.querySelector('[data-testid="chat-system-status-badge"]')).toBeTruthy()
  })

  it('text lạ → giữ dòng meta cũ (không badge, không nút)', async () => {
    await renderMsg('⚙️ cron tick xong — không khớp prefix nào')
    const line = container?.querySelector('[data-testid="chat-msg-system-line"]')
    expect(line).toBeTruthy()
    const text = container?.querySelector('[data-testid="chat-msg-system-text"]')
    expect(text?.textContent).toContain('cron tick xong')
    expect((text as HTMLElement | null)?.className).toContain('text-muted-foreground')
    expect(container?.querySelector('[data-testid="chat-system-status-badge"]')).toBeNull()
    expect(container?.querySelector('[data-testid="chat-system-poll-now"]')).toBeNull()
    expect(container?.querySelector('[data-testid="chat-system-peek"]')).toBeNull()
  })
})
