// @vitest-environment happy-dom

// HOI-59 SF-2 — TeamChatPanel component tests (pattern WorkspacePortScanner.test.tsx).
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
const getAutonomySettings = vi.fn()
const setAutonomySettings = vi.fn()
const getProviders = vi.fn()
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

function textOf(): string {
  return container?.textContent ?? ''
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
  getAutonomySettings.mockReset()
  setAutonomySettings.mockReset()
  getProviders.mockReset()
  send.mockResolvedValue({ ok: true })
  roomCmd.mockResolvedValue({ ok: true })
  getRoomStatus.mockResolvedValue(null)
  getAutonomySettings.mockResolvedValue({
    ok: true,
    settings: {
      enabled: false,
      taskSource: { kind: 'linear', projectId: 'proj-1', stateIds: ['Todo'] },
      maxConcurrent: 6,
      lastSeenIssueAt: null,
      stallMs: null
    }
  })
  setAutonomySettings.mockImplementation(async ({ patch }) => ({
    ok: true,
    settings: {
      enabled: false,
      taskSource: { kind: 'linear', projectId: 'proj-1', stateIds: ['Todo'] },
      maxConcurrent: 6,
      lastSeenIssueAt: null,
      stallMs: null,
      ...patch
    }
  }))
  getProviders.mockResolvedValue({
    ok: true,
    providers: { config: { claude: {} }, availability: { claude: true }, roomAgent: { orca: 'claude' } }
  })
  tailListener = null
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
        getAutonomySettings,
        setAutonomySettings,
        getProviders,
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

  // HOI-59 SF-2 — worktree auto-follow theo meta.worktree (CEO 16/11).
  it('projects.currentPath khớp meta.worktree (chuẩn hoá \\ + trailing /) → mở room đó', async () => {
    getRooms.mockResolvedValue([
      room('general'),
      room('orca', { meta: { worktree: '/Users/hoi/Desktop/projects/orca' } })
    ])
    getProjects.mockResolvedValue({
      current: 'orca',
      currentPath: '/Users/hoi/Desktop/projects/orca/'
    })
    await renderPanel()
    expect(tailListener).toBeTruthy()
    await act(async () => {
      tailListener?.()
    })
    // Tin general không hiện — panel đang ở room orca.
    expect(textOf()).not.toContain('hello room')
  })

  it('currentPath không khớp room nào → general + CTA card tạo room', async () => {
    getRooms.mockResolvedValue([room('general'), room('orca')])
    getProjects.mockResolvedValue({ current: 'wakii-site', currentPath: '/wt/wakii-site' })
    await renderPanel()
    expect(tailListener).toBeTruthy()
    await act(async () => {
      tailListener?.()
    })
    expect(textOf()).toContain('hello room') // general messages
    expect(container?.querySelector('[data-testid="wt-cta-card"]')).toBeTruthy()
    expect(textOf()).toContain('Worktree này chưa có room')
    expect(textOf()).toContain('Tạo room')
  })

  it('room lane chỉ còn general + room khớp worktree focus (không fallback)', async () => {
    getRooms.mockResolvedValue([
      room('general'),
      room('orca'),
      room('wt-site', { meta: { worktree: '/wt/wakii-site' } })
    ])
    getProjects.mockResolvedValue({ current: 'wakii-site', currentPath: '/wt/wakii-site' })
    await renderPanel()
    await act(async () => {
      tailListener?.()
    })
    const options = Array.from(container?.querySelectorAll('select option') ?? []).map(
      (o) => o.textContent
    )
    expect(options).toContain('general')
    expect(options).toContain('wt-site')
    expect(options).not.toContain('orca')
  })

  it('CTA click → roomCmd create với room = leaf name + repo = projects.current', async () => {
    getRooms.mockResolvedValue([room('general'), room('orca')])
    getProjects.mockResolvedValue({ current: 'wakii-site', currentPath: '/wt/wakii-site' })
    await renderPanel()
    await act(async () => {
      tailListener?.()
    })
    const btn = Array.from(container?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent === 'Tạo room'
    ) as HTMLButtonElement
    expect(btn).toBeTruthy()
    await act(async () => {
      btn.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(roomCmd).toHaveBeenCalledWith({ action: 'create', room: 'wakii-site', repo: 'wakii-site' })
  })

  it('section tabs: chuyển sang tickets/autonomy/mission ẩn chat body', async () => {
    await renderPanel()
    expect(textOf()).toContain('hello room')
    const tabs = container?.querySelector('[data-testid="team-chat-sections"]')
    expect(tabs).toBeTruthy()
    const ticketsTab = Array.from(tabs?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent === 'tickets'
    ) as HTMLButtonElement
    await act(async () => {
      ticketsTab.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(textOf()).not.toContain('hello room')
    expect(container?.querySelector('textarea')).toBeNull()
  })

  it('tin [PLAN]/DONE/BLOCKED → label card + strip prefix (renderContent k-* parity)', async () => {
    getTail.mockResolvedValue([
      msg({ at: 100, text: '[PLAN] SF-2 làm auto-follow\n- bước 1' }),
      msg({ at: 200, from: 'weaver-4', text: 'DONE wiring IPC, test xanh' }),
      msg({ at: 300, from: 'weaver-2', text: 'tin thường không label' })
    ])
    await renderPanel()
    expect(container?.querySelector('[data-testid="msg-kind-k-plan"]')?.textContent).toBe('📋 Plan')
    expect(container?.querySelector('[data-testid="msg-kind-k-done"]')?.textContent).toBe('✅ Done')
    expect(container?.querySelector('[data-testid="msg-kind-k-blocked"]')).toBeNull()
    expect(textOf()).toContain('SF-2 làm auto-follow')
    expect(textOf()).not.toContain('[PLAN] SF-2')
    expect(textOf()).toContain('tin thường không label')
  })

  it('roomStatus captain → badge header (plugin roomStatus parity)', async () => {
    getRoomStatus.mockResolvedValue({ captain: 'captain', state: 'adopt' })
    await renderPanel()
    await act(async () => {
      tailListener?.()
    })
    expect(container?.querySelector('[data-testid="room-status"]')?.textContent).toContain('captain')
  })

  // SF-2 REDO — nút ⚙ cạnh Room dropdown mở SettingsDrawer + load/save autonomy qua IPC.
  it('⚙ mở settings drawer; load qua getAutonomySettings; save qua setAutonomySettings', async () => {
    await renderPanel()
    expect(container?.querySelector('[data-testid="settings-drawer"]')).toBeNull()
    const gear = container?.querySelector(
      '[data-testid="team-chat-settings-btn"]'
    ) as HTMLButtonElement
    expect(gear).toBeTruthy()
    await act(async () => {
      gear.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(container?.querySelector('[data-testid="settings-drawer"]')).toBeTruthy()
    expect(getAutonomySettings).toHaveBeenCalledWith({ room: 'general' })
    expect(getProviders).toHaveBeenCalled()
    const save = container?.querySelector(
      '[data-testid="settings-save"]'
    ) as HTMLButtonElement
    expect(save).toBeTruthy()
    await act(async () => {
      save.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(setAutonomySettings).toHaveBeenCalledWith(
      expect.objectContaining({ room: 'general' })
    )
    // ⚙ lần nữa → đóng drawer.
    await act(async () => {
      gear.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(container?.querySelector('[data-testid="settings-drawer"]')).toBeNull()
  })

  // SF-2b — renderContent widgets (panel.html:716-1000 parity).
  it('tin [HỎI] → form options; chọn xong gửi đúng text (ngoặc lồng vẫn ok)', async () => {
    getTail.mockResolvedValue([
      msg({ text: '[HỎI] Chốt hướng?\n1. Gate nào? (a) plan-gate (b) có ví dụ "(vd HOI-18)" lồng\n2. Khi nào? (a) ngay' })
    ])
    await renderPanel()
    const form = container?.querySelector('[data-testid="ask-form"]')
    expect(form).toBeTruthy()
    const optButtons = Array.from(form?.querySelectorAll('button') ?? []).filter(
      (b) => /^\w\)/.test(b.textContent ?? '')
    )
    expect(optButtons.length).toBe(3)
    await act(async () => {
      optButtons[0].dispatchEvent(new Event('click', { bubbles: true }))
    })
    const sendBtn = Array.from(form?.querySelectorAll('button') ?? []).find((b) =>
      (b.textContent ?? '').startsWith('Gửi trả lời')
    ) as HTMLButtonElement
    await act(async () => {
      sendBtn.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(send).toHaveBeenCalledWith({
      text: '1a (trả lời form #general)',
      channel: 'general'
    })
  })

  it('approve meta chip → click gửi "<ref> ok"', async () => {
    getTail.mockResolvedValue([
      msg({ text: 'xong Phase-A { "kind": "approve", "ref": "SF-2" }' })
    ])
    await renderPanel()
    const chip = container?.querySelector('[data-testid="approve-chip"]') as HTMLButtonElement
    expect(chip?.textContent).toContain('✅ Duyệt SF-2')
    await act(async () => {
      chip.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(send).toHaveBeenCalledWith({ text: 'SF-2 ok', channel: 'general' })
  })

  it('[PLAN] → nút Duyệt / Yêu cầu sửa gửi đúng text plugin', async () => {
    getTail.mockResolvedValue([msg({ text: '[PLAN] SF-2b port widgets' })])
    await renderPanel()
    const ok = Array.from(
      container?.querySelector('[data-testid="plan-actions"]')?.querySelectorAll('button') ?? []
    )[0] as HTMLButtonElement
    await act(async () => {
      ok.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(send).toHaveBeenCalledWith({
      text: 'Duyệt [PLAN] captain: "SF-2b port widgets" — Captain mở gate cho worker làm.',
      channel: 'general'
    })
  })

  it('gallery + form meta widgets render (urls lọc http, option gửi "<ref> <opt>")', async () => {
    getTail.mockResolvedValue([
      msg({ text: 'mock { "kind": "gallery", "urls": ["https://a/1.png", "javascript:x"] }' }),
      msg({ at: 150, text: 'chọn { "kind": "form", "ref": "VU-1", "question": "Chọn?", "options": ["x", "y"] }' })
    ])
    await renderPanel()
    expect(container?.querySelector('[data-testid="msg-gallery"]')).toBeTruthy()
    const imgs = container?.querySelectorAll('[data-testid="msg-gallery"] img')
    expect(imgs?.length).toBe(1)
    const widget = container?.querySelector('[data-testid="form-widget"]')
    expect(widget?.textContent).toContain('Chọn?')
    const yOpt = Array.from(widget?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent === 'y'
    ) as HTMLButtonElement
    await act(async () => {
      yOpt.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(send).toHaveBeenCalledWith({ text: 'VU-1 y', channel: 'general' })
  })

  it('Tin cũ hơn → pageReq + pageRes prepend dedupe; trang rỗng ẩn nút', async () => {
    const pageReq = vi.fn().mockResolvedValue({ ok: true })
    // fake timers → Date.now()=0 → sig 'p0'; echo đúng sig để component nhận res.
    const getPageRes = vi.fn().mockImplementation(async (args: { sig: string }) =>
      args.sig === 'p0'
        ? {
            req: 'p0',
            lines: [
              JSON.stringify(msg({ at: 500, text: 'tin cũ 1' })),
              JSON.stringify(msg({ at: 500, text: 'tin cũ 1' }))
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
          onTailChanged: (cb: () => void) => {
            tailListener = cb
            return () => {
              tailListener = null
            }
          }
        }
      }
    })
    await renderPanel()
    const btn = container?.querySelector('[data-testid="load-older"]') as HTMLButtonElement
    expect(btn).toBeTruthy()
    await act(async () => {
      btn.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(pageReq).toHaveBeenCalledWith(expect.objectContaining({ channel: 'general' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(textOf().split('tin cũ 1').length - 1).toBe(1)
  })
})
