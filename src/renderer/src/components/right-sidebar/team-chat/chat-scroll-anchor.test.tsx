// @vitest-environment happy-dom

// CEO 18/11 — rule scroll feed: mở room/tab chat = neo đáy (tin mới nhất ngay trước
// mắt); lịch sử chỉ load khi cuộn LÊN; prepend older giữ viewport. Tách khỏi
// TeamChatPanel.test.tsx (max-lines 800).
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import { TeamChatPanel } from './TeamChatPanel'

const getTail = vi.fn()
const getRooms = vi.fn()
const getProjects = vi.fn()
const getRoomStatus = vi.fn()
const roomCmd = vi.fn()
const send = vi.fn()
let container: HTMLDivElement | null = null
let root: Root | null = null

const msg = (
  over: Partial<{ at: number; from: string; role: string; channel: string; text: string }> = {}
) => ({
  at: 1000,
  from: 'captain',
  role: 'captain',
  channel: 'general',
  text: 'hello room',
  ...over
})

const room = (
  id: string,
  over: Partial<{ status: string; lastAt: number; meta: Record<string, unknown> }> = {}
) => ({
  id,
  status: 'open',
  feature: null,
  run: null,
  meta: null,
  msgs: 1,
  lastAt: 1000,
  ...over
})

async function renderPanel(): Promise<void> {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(<TeamChatPanel />)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
  getTail.mockReset()
  getRooms.mockReset()
  getProjects.mockReset()
  getRoomStatus.mockReset()
  roomCmd.mockReset()
  send.mockReset()
  send.mockResolvedValue({ ok: true })
  roomCmd.mockResolvedValue({ ok: true })
  getRoomStatus.mockResolvedValue(null)
  getTail.mockResolvedValue([msg()])
  getRooms.mockResolvedValue([room('general'), room('orca')])
  getProjects.mockResolvedValue(null)
  vi.stubGlobal('window', {
    ...window,
    api: {
      teamChat: {
        getTail,
        getRooms,
        getProjects,
        getRoomStatus,
        roomCmd,
        send,
        onTailChanged: (_cb: () => void) => () => {
          // test này không cần trigger tail push
        }
      }
    }
  })
  useAppStore.setState({ activeWorktreeId: null })
})

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  container?.remove()
  container = null
  root = null
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('chat scroll anchor (CEO 18/11)', () => {
  it('scroll remount: chat→settings→chat (stick stale false) → list neo lại đáy fromBottom=0', async () => {
    // Stub prototype (không per-element): element remount phải được stub SỰN từ lúc
    // mount — effect anchor chạy trong commit, trước khi test kịp stub element mới.
    const proto = HTMLDivElement.prototype
    const nativeST = Object.getOwnPropertyDescriptor(proto, 'scrollTop')
    const nativeSH = Object.getOwnPropertyDescriptor(proto, 'scrollHeight')
    const nativeCH = Object.getOwnPropertyDescriptor(proto, 'clientHeight')
    const stMap = new WeakMap<Element, number>()
    Object.defineProperty(proto, 'scrollTop', {
      configurable: true,
      get: function (this: HTMLDivElement) {
        return stMap.get(this) ?? nativeST?.get?.call(this) ?? 0
      },
      set: function (this: HTMLDivElement, v: number) {
        stMap.set(this, v)
      }
    })
    const isChatScroll = (el: Element): boolean => el.getAttribute('data-testid') === 'chat-scroll'
    Object.defineProperty(proto, 'scrollHeight', {
      configurable: true,
      get: function (this: HTMLDivElement) {
        return isChatScroll(this) ? 500 : (nativeSH?.get?.call(this) ?? 0)
      }
    })
    Object.defineProperty(proto, 'clientHeight', {
      configurable: true,
      get: function (this: HTMLDivElement) {
        return isChatScroll(this) ? 100 : (nativeCH?.get?.call(this) ?? 0)
      }
    })
    try {
      await renderPanel()
      const el1 = container?.querySelector('[data-testid="chat-scroll"]') as HTMLDivElement
      expect(el1).toBeTruthy()
      // Mount đã neo đáy (section effect chạy khi mount): st=500 → fromBottom=0.
      expect(stMap.get(el1)).toBe(500)
      // User cuộn lên đọc lưng → stick=false (fromBottom=280 ≥ 80).
      stMap.set(el1, 120)
      await act(async () => {
        el1.dispatchEvent(new Event('scroll', { bubbles: false }))
      })
      // Rời tab settings rồi vào lại chat — ChatMessageList remount, room KHÔNG đổi
      // (room-effect không reset stick) → remount phải tự neo đáy.
      const tabButton = (name: string): HTMLButtonElement | undefined =>
        [
          ...(container?.querySelectorAll<HTMLButtonElement>(
            '[data-testid="team-chat-panel"] button'
          ) ?? [])
        ].find((b) => b.textContent?.trim() === name)
      await act(async () => {
        tabButton('settings')?.click()
      })
      await act(async () => {
        tabButton('chat')?.click()
      })
      const el2 = container?.querySelector('[data-testid="chat-scroll"]') as HTMLDivElement
      expect(el2).toBeTruthy()
      expect(el2).not.toBe(el1)
      // Vào lại list = thấy tin MỚI NHẤT ở đáy ngay: st=500 → fromBottom=0.
      expect(stMap.get(el2)).toBe(500)
      expect(500 - (stMap.get(el2) ?? 0) - 100).toBeLessThan(80)
    } finally {
      if (nativeST) {
        Object.defineProperty(proto, 'scrollTop', nativeST)
      } else {
        delete (proto as unknown as Record<string, unknown>).scrollTop
      }
      if (nativeSH) {
        Object.defineProperty(proto, 'scrollHeight', nativeSH)
      }
      if (nativeCH) {
        Object.defineProperty(proto, 'clientHeight', nativeCH)
      }
    }
  })

  it('prepend older giữ viewport: cuộn lên đọc, older chèn trên → scrollTop bù đúng delta', async () => {
    const pageReq = vi.fn().mockResolvedValue({ ok: true })
    const getPageRes = vi.fn().mockImplementation(async (args: { sig: string }) =>
      args.sig === 'p0'
        ? {
            req: 'p0',
            lines: [
              JSON.stringify(msg({ at: 300, from: 'weaver', text: 'tin cũ A' })),
              JSON.stringify(msg({ at: 400, from: 'mason', text: 'tin cũ B' }))
            ]
          }
        : null
    )
    vi.stubGlobal('window', {
      ...window,
      api: {
        teamChat: {
          getTail,
          getRooms,
          getProjects,
          getRoomStatus,
          roomCmd,
          send,
          pageReq,
          getPageRes,
          onTailChanged: (_cb: () => void) => () => {
            // test này không cần trigger tail push
          }
        }
      }
    })
    await renderPanel()
    const el = container?.querySelector('[data-testid="chat-scroll"]') as HTMLDivElement
    let scrollTopVal = 0
    let shVal = 500
    Object.defineProperty(el, 'scrollTop', {
      configurable: true,
      get: () => scrollTopVal,
      set: (v: number) => {
        scrollTopVal = v
      }
    })
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => shVal })
    Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => 100 })
    // Layout pass đầu ghi metrics: sh=500, st=0.
    // Cuộn lên đầu → stick=false + trigger load older.
    scrollTopVal = 5
    await act(async () => {
      el.dispatchEvent(new Event('scroll', { bubbles: false }))
    })
    expect(pageReq).toHaveBeenCalled()
    // Older chèn trên: nội dung cao thêm 300 (500→800) — không bù thì viewport
    // bị đẩy trôi sang tin khác dù user không cuộn.
    shVal = 800
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(container?.textContent).toContain('tin cũ A')
    // scrollTop bù = st(5 lúc scroll) + delta(300) → cùng tin đang xem vẫn ở chỗ cũ.
    expect(scrollTopVal).toBe(305)
  })
})
