// @vitest-environment happy-dom

// HOI-59 SF-2 — TeamChatPanel component tests (pattern WorkspacePortScanner.test.tsx).
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import { TeamChatPanel } from './TeamChatPanel'

const getTail = vi.fn()
const getRooms = vi.fn()
const send = vi.fn()
let tailListener: (() => void) | null = null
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

/** Controlled React textarea needs the native value setter for input events to register. */
function typeInto(input: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    globalThis.HTMLTextAreaElement.prototype,
    'value'
  )?.set as (this: HTMLTextAreaElement, v: string) => void
  setter.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

const room = (id: string, over: Partial<{ status: string; lastAt: number }> = {}) => ({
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

function textOf(): string {
  return container?.textContent ?? ''
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
  getTail.mockReset()
  getRooms.mockReset()
  send.mockReset()
  send.mockResolvedValue({ ok: true })
  tailListener = null
  getTail.mockResolvedValue([msg()])
  getRooms.mockResolvedValue([room('general'), room('orca')])
  vi.stubGlobal('window', {
    ...window,
    api: {
      teamChat: {
        getTail,
        getRooms,
        send,
        onTailChanged: (cb: () => void) => {
          tailListener = cb
          return () => {
            tailListener = null
          }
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

describe('TeamChatPanel', () => {
  it('render rooms + messages của room đang chọn', async () => {
    await renderPanel()
    expect(textOf()).toContain('general')
    expect(textOf()).toContain('orca')
    expect(textOf()).toContain('hello room')
  })

  it('activeWorktreeId khớp room theo tên worktree → tự chọn room đó', async () => {
    useAppStore.setState({ activeWorktreeId: 'repo::/workspace/hoi59-sf2' })
    getRooms.mockResolvedValue([room('general'), room('orca'), room('hoi59-sf2')])
    await renderPanel()
    expect(tailListener).toBeTruthy()
    await act(async () => {
      tailListener?.()
    })
    expect(textOf()).toContain('hoi59-sf2')
  })

  it('send: gọi api.send kèm channel + optimistic pending hiện ngay', async () => {
    await renderPanel()
    const input = container?.querySelector('textarea') as HTMLTextAreaElement
    await act(async () => {
      typeInto(input, 'xin các bạn')
    })
    await act(async () => {
      const form = container?.querySelector('form') as HTMLFormElement
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(send).toHaveBeenCalledWith({ text: 'xin các bạn', channel: 'general' })
    expect(textOf()).toContain('xin các bạn')
  })

  it('tail push: refetch + pending merge dedupe (không nhân đôi tin đã về tail)', async () => {
    getTail.mockResolvedValue([msg()])
    await renderPanel()
    const input = container?.querySelector('textarea') as HTMLTextAreaElement
    await act(async () => {
      typeInto(input, 'tin owner')
    })
    await act(async () => {
      ;(container?.querySelector('form') as HTMLFormElement).dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      )
    })
    // Worker ghi tin owner vào tail → push về.
    getTail.mockResolvedValue([
      msg(),
      msg({ at: 2000, from: "owner", role: "owner", text: "tin owner" })
    ])
    await act(async () => {
      tailListener?.()
    })
    expect(textOf().split('tin owner').length - 1).toBe(1)
  })

  it('send fail → outbox giữ tin, tail push kế tiếp retry', async () => {
    send.mockRejectedValueOnce(new Error('ipc down'))
    await renderPanel()
    const input = container?.querySelector('textarea') as HTMLTextAreaElement
    await act(async () => {
      typeInto(input, 'tin retry')
    })
    await act(async () => {
      ;(container?.querySelector('form') as HTMLFormElement).dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      )
    })
    expect(send).toHaveBeenCalledTimes(1)
    getTail.mockResolvedValue([msg()])
    await act(async () => {
      tailListener?.()
    })
    await act(async () => {
      await vi.runAllTimersAsync()
    })
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith({ text: 'tin retry', channel: 'general' })
  })
})
