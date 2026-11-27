// @vitest-environment happy-dom

// HOI-70 — chip provenance cho tin có số liệu (RED-first): tin worker/captain
// chứa số liệu đo (26/26, %, ms/phút) mà kèm dòng nguồn (Nguồn:/source:/proof:)
// → chip 🔗 nguồn thu gọn, bấm mở thấy các dòng nguồn; có số mà KHÔNG nguồn →
// chip ⚠ thiếu nguồn (cảnh báo reviewer, bài học HOI-50 số bịa trong report).
// Tin không số liệu + tin owner/system KHÔNG chip. Data-only — KHÔNG IPC/DB mới.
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
  from: 'worker',
  role: 'worker',
  channel: 'orca',
  text: 'tin worker test',
  ...over
})

async function renderList(visible: TeamChatMessage[]): Promise<void> {
  await act(async () => {
    root = createRoot(container!)
    root.render(
      <ChatMessageList
        scrollRef={scrollRef}
        onScroll={onScroll}
        older={[]}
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
const chipEl = (): HTMLElement | null =>
  container?.querySelector('[data-testid="msg-provenance-chip"]') ?? null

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

describe('HOI-70 chip provenance tin có số liệu', () => {
  it('tin DONE có số + dòng nguồn → chip 🔗, bấm mở thấy nguồn', async () => {
    const m = msg({
      from: 'weaver',
      role: 'worker',
      text: 'DONE HOI-70 — vitest 26/26 exit=0\nNguồn: vitest run --config config/vitest.config.ts lúc 02:30'
    })
    await renderList([m])
    expect(chipEl()).not.toBeNull()
    expect(text('[data-testid="msg-provenance-chip"]')).toContain('🔗')
    expect(count('[data-testid="msg-provenance-body"]')).toBe(0)
    await act(async () => {
      chipEl()?.click()
    })
    const body = text('[data-testid="msg-provenance-body"]')
    expect(body).toContain('Nguồn: vitest run')
  })

  it('tin có số liệu mà thiếu nguồn → chip ⚠ thiếu nguồn', async () => {
    const m = msg({ text: 'DONE HOI-70 — vitest 26/26 exit=0, oxlint 0' })
    await renderList([m])
    expect(chipEl()).toBeNull()
    expect(count('[data-testid="msg-provenance-missing"]')).toBe(1)
    expect(text('[data-testid="msg-provenance-missing"]')).toContain('thiếu nguồn')
  })

  it('tin không số liệu → không chip nào', async () => {
    const m = msg({ text: 'đang đọc code renderer team-chat, chưa có gì đo' })
    await renderList([m])
    expect(chipEl()).toBeNull()
    expect(count('[data-testid="msg-provenance-missing"]')).toBe(0)
  })

  it('tin owner có số thiếu nguồn → không chip (chỉ worker/captain)', async () => {
    const m = msg({ from: 'owner', role: 'owner', text: 'ticker 26/26 test xanh giữ nguyên' })
    await renderList([m])
    expect(chipEl()).toBeNull()
    expect(count('[data-testid="msg-provenance-missing"]')).toBe(0)
  })

  it('tin captain thiếu nguồn cũng nhận chip ⚠', async () => {
    const m = msg({
      from: 'captain',
      role: 'captain',
      text: 'DONE HOI-70 — verify 26/26 exit=0 + 📷 evidence'
    })
    await renderList([m])
    expect(count('[data-testid="msg-provenance-missing"]')).toBe(1)
  })
})
