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
const getAppSettings = vi.fn()
const setAppSettings = vi.fn()
const captainCmd = vi.fn()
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
  const setter = Object.getOwnPropertyDescriptor(globalThis.HTMLTextAreaElement.prototype, 'value')
    ?.set as (this: HTMLTextAreaElement, v: string) => void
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
  getAppSettings.mockReset()
  setAppSettings.mockReset()
  captainCmd.mockReset()
  getAppSettings.mockResolvedValue({ ok: true, name: '', roster: [], settings: {}, workers: [] })
  setAppSettings.mockResolvedValue({ ok: true })
  captainCmd.mockResolvedValue({ ok: true })
  send.mockResolvedValue({ ok: true })
  roomCmd.mockResolvedValue({ ok: true })
  setAutonomySettings.mockResolvedValue({ ok: true })
  getAutonomySettings.mockResolvedValue({
    ok: true,
    settings: {
      enabled: false,
      taskSource: { kind: 'linear', projectId: '', stateIds: [] },
      maxConcurrent: 6,
      lastSeenIssueAt: null,
      stallMs: null
    }
  })
  getProviders.mockResolvedValue({ ok: true, providers: {} })
  getRoomStatus.mockResolvedValue(null)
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
        getAppSettings,
        setAppSettings,
        captainCmd,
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
      const form = container?.querySelector('form') as HTMLFormElement
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    // Worker ghi tin owner vào tail → push về.
    getTail.mockResolvedValue([
      msg(),
      msg({ at: 2000, from: 'owner', role: 'owner', text: 'tin owner' })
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
      const form = container?.querySelector('form') as HTMLFormElement
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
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
    expect(roomCmd).toHaveBeenCalledWith({
      action: 'create',
      room: 'wakii-site',
      repo: 'wakii-site'
    })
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
    const status = container?.querySelector('[data-testid="room-status"]')
    expect(status?.textContent).toContain('Captain')
    expect(status?.querySelector('svg')).toBeTruthy()
  })

  // SF-2b — renderContent widgets (panel.html:716-1000 parity).
  it('tin [HỎI] → form options; chọn xong gửi đúng text (ngoặc lồng vẫn ok)', async () => {
    getTail.mockResolvedValue([
      msg({
        text: '[HỎI] Chốt hướng?\n1. Gate nào? (a) plan-gate (b) có ví dụ "(vd HOI-18)" lồng\n2. Khi nào? (a) ngay'
      })
    ])
    await renderPanel()
    const form = container?.querySelector('[data-testid="ask-form"]')
    expect(form).toBeTruthy()
    const optButtons = Array.from(form?.querySelectorAll('button') ?? []).filter((b) =>
      /^\w\)/.test(b.textContent ?? '')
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
    getTail.mockResolvedValue([msg({ text: 'xong Phase-A { "kind": "approve", "ref": "SF-2" }' })])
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

  it('[DESIGN] multi-hướng (A—/B—/C—) → nút Chọn từng hướng; click gửi "Chọn hướng X"; không Duyệt', async () => {
    getTail.mockResolvedValue([
      msg({
        text: '[DESIGN] MessageItem redesign\nA — bubble hiện tại\nB — feed/timeline\nC — split pane'
      })
    ])
    await renderPanel()
    const dirs = container?.querySelector('[data-testid="design-directions"]')
    expect(dirs).toBeTruthy()
    const picks = Array.from(dirs?.querySelectorAll('button') ?? [])
    expect(picks.length).toBe(3)
    expect(container?.querySelector('[data-testid="plan-actions"]')).toBeNull()
    const pickB = picks.find((b) => b.textContent === 'Chọn B') as HTMLButtonElement
    await act(async () => {
      pickB.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(send).toHaveBeenCalledWith({ text: 'Chọn hướng B', channel: 'general' })
    expect((pickB as HTMLButtonElement).disabled).toBe(true)
    expect(pickB.textContent).toContain('đã chọn B')
  })

  it('[DESIGN] 1 hướng duy nhất (không dòng A—) → giữ nút Duyệt / Yêu cầu sửa', async () => {
    getTail.mockResolvedValue([msg({ text: '[DESIGN] một hướng duy nhất' })])
    await renderPanel()
    expect(container?.querySelector('[data-testid="plan-actions"]')).toBeTruthy()
    expect(container?.querySelector('[data-testid="design-directions"]')).toBeNull()
  })

  it('avatar SVG theo role + tên hiển thị capitalize (weaver → Weaver)', async () => {
    getTail.mockResolvedValue([msg({ from: 'weaver', text: 'xin chào' })])
    await renderPanel()
    const svg = container?.querySelector('[data-testid="msg-avatar"] svg')
    expect(svg).toBeTruthy()
    expect(textOf()).toContain('Weaver')
    expect(textOf()).not.toContain('weaver xin')
  })

  it('WorkerAvatar SVG từng role render ở size 16 + 24 (chuẩn icon CEO)', async () => {
    const { WorkerAvatar } = await import('./worker-avatar')
    const holder = document.createElement('div')
    document.body.appendChild(holder)
    const roles = [
      'captain',
      'weaver',
      'smith',
      'forge',
      'mason',
      'scout',
      'warden',
      'designer',
      'stranger'
    ]
    await act(async () => {
      createRoot(holder).render(
        <>
          {roles.map((r) => (
            <span key={r} data-role={r}>
              <WorkerAvatar role={r} size={16} />
              <WorkerAvatar role={r} size={24} />
            </span>
          ))}
        </>
      )
    })
    for (const r of roles) {
      const svgs = holder.querySelectorAll(`span[data-role="${r}"] svg`)
      expect(svgs.length).toBe(2)
      expect((svgs[0] as SVGElement).getAttribute('width')).toBe('16')
      expect((svgs[1] as SVGElement).getAttribute('width')).toBe('24')
      expect((svgs[0] as SVGElement).getAttribute('stroke-width')).toBe('1.75')
    }
  })

  it('tab settings đọc builtin store dù getProviders chết — checkbox checked + fields đầy đủ (bug 18/11 Promise.all nuốt settings)', async () => {
    getAutonomySettings.mockResolvedValue({
      ok: true,
      settings: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'bef05e5a', stateIds: ['Todo', 'In Progress'] },
        maxConcurrent: 4,
        lastSeenIssueAt: null,
        stallMs: null
      }
    })
    getProviders.mockRejectedValue(new Error('providers seam chết'))
    await renderPanel()
    const tabs = container?.querySelector('[data-testid="team-chat-sections"]')
    const settingsTab = Array.from(tabs?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent === 'settings'
    ) as HTMLButtonElement
    await act(async () => {
      settingsTab.dispatchEvent(new Event('click', { bubbles: true }))
    })
    const drawer = container?.querySelector('[data-testid="settings-drawer"]')
    expect(drawer).toBeTruthy()
    const checkbox = drawer?.querySelector(
      '[data-testid="settings-autonomy-enabled"]'
    ) as HTMLInputElement
    expect(checkbox?.checked).toBe(true)
    const inputs = Array.from(drawer?.querySelectorAll('input') ?? [])
    expect(inputs.some((i) => (i as HTMLInputElement).value === 'bef05e5a')).toBe(true)
    expect(inputs.some((i) => (i as HTMLInputElement).value === 'Todo, In Progress')).toBe(true)
    const num = inputs.find((i) => (i as HTMLInputElement).type === 'number') as HTMLInputElement
    expect(num?.value).toBe('4')
  })

  it('tab settings happy path: providers ok → settings đầy đủ + roomAgent line', async () => {
    getAutonomySettings.mockResolvedValue({
      ok: true,
      settings: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'p1', stateIds: ['Todo'] },
        maxConcurrent: 3,
        lastSeenIssueAt: null,
        stallMs: null
      }
    })
    getProviders.mockResolvedValue({ ok: true, providers: { roomAgent: { orca: 'claude' } } })
    getRooms.mockResolvedValue([room('orca')])
    await renderPanel()
    const tabs = container?.querySelector('[data-testid="team-chat-sections"]')
    const settingsTab = Array.from(tabs?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent === 'settings'
    ) as HTMLButtonElement
    await act(async () => {
      settingsTab.dispatchEvent(new Event('click', { bubbles: true }))
    })
    const drawer = container?.querySelector('[data-testid="settings-drawer"]')
    const checkbox = drawer?.querySelector(
      '[data-testid="settings-autonomy-enabled"]'
    ) as HTMLInputElement
    expect(checkbox?.checked).toBe(true)
    expect(drawer?.textContent).toContain('claude')
  })

  it('tab settings parity plugin: user/roster/captain/ops/provider + room meta save qua roomCmd update', async () => {
    getAppSettings.mockResolvedValue({
      ok: true,
      name: 'Hoi',
      roster: [{ av: '🔨', nm: 'smith', ti: 'BE Developer' }],
      settings: { concurrency: 4, defaultProvider: 'codex', autoFollowWorktree: true },
      workers: [{ live: true, room: 'orca', name: 'weaver', provider: 'claude' }]
    })
    getRoomStatus.mockResolvedValue({ captain: 'captain', state: 'adopt' })
    getRooms.mockResolvedValue([
      room('orca', { meta: { name: 'Orca room', linearIssue: 'HOI-99' } })
    ])
    useAppStore.setState({ activeWorktreeId: 'orca::/Users/hoivu/Desktop/projects/orca' })
    await renderPanel()
    const tabs = container?.querySelector('[data-testid="team-chat-sections"]')
    const settingsTab = Array.from(tabs?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent === 'settings'
    ) as HTMLButtonElement
    await act(async () => {
      settingsTab.dispatchEvent(new Event('click', { bubbles: true }))
    })
    // Người dùng + roster
    expect(
      (container?.querySelector('[data-testid="settings-ceo-name"]') as HTMLInputElement)?.value
    ).toBe('Hoi')
    const nmInput = container?.querySelector(
      '[data-testid="settings-roster"] input[aria-label="tên worker"]'
    ) as HTMLInputElement
    expect(nmInput?.value).toBe('smith')
    // Captain online + release enable
    expect(
      container?.querySelector('[data-testid="settings-captain-status"]')?.textContent
    ).toContain('🟢')
    // Ops + provider
    expect(
      (container?.querySelector('[data-testid="settings-concurrency"]') as HTMLInputElement)?.value
    ).toBe('4')
    expect(container?.querySelector('[data-testid="settings-workers"]')?.textContent).toContain(
      'Weaver'
    )
    // Room meta nạp từ rooms slot + save → roomCmd update
    const metaInput = container?.querySelector('[data-testid="room-meta-name"]') as HTMLInputElement
    expect(metaInput?.value).toBe('Orca room')
    // set value qua native setter rồi save
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set as (
      this: HTMLInputElement,
      v: string
    ) => void
    await act(async () => {
      setter.call(metaInput, 'Orca v2')
      metaInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const saveBtn = container?.querySelector(
      '[data-testid="settings-room-meta-save"]'
    ) as HTMLButtonElement
    expect(saveBtn?.disabled).toBe(false)
    await act(async () => {
      saveBtn.dispatchEvent(new Event('click', { bubbles: true }))
    })
    expect(roomCmd).toHaveBeenCalledWith({
      action: 'update',
      room: 'orca',
      meta: expect.objectContaining({ name: 'Orca v2', linearIssue: 'HOI-99' })
    })
  })

  it('gallery + form meta widgets render (urls lọc http, option gửi "<ref> <opt>")', async () => {
    getTail.mockResolvedValue([
      msg({ text: 'mock { "kind": "gallery", "urls": ["https://a/1.png", "javascript:x"] }' }),
      msg({
        at: 150,
        text: 'chọn { "kind": "form", "ref": "VU-1", "question": "Chọn?", "options": ["x", "y"] }'
      })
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

  it('infinite scroll: cuộn sát đầu → pageReq + pageRes prepend dedupe; nút Tin cũ hơn đã bỏ', async () => {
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
    const el = container?.querySelector('[data-testid="chat-scroll"]') as HTMLDivElement
    expect(el).toBeTruthy()
    // Nút 'Tin cũ hơn' bị infinite scroll thay thế — không còn trong DOM.
    expect(container?.querySelector('[data-testid="load-older"]')).toBeNull()
    // happy-dom không layout: stub kích thước + scrollTop để mô phỏng cuộn sát đầu.
    let scrollTopVal = 0
    Object.defineProperty(el, 'scrollTop', {
      configurable: true,
      get: () => scrollTopVal,
      set: (v: number) => {
        scrollTopVal = v
      }
    })
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 500 })
    Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => 100 })
    scrollTopVal = 10
    await act(async () => {
      el.dispatchEvent(new Event('scroll', { bubbles: false }))
    })
    expect(pageReq).toHaveBeenCalledWith(expect.objectContaining({ channel: 'general' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(textOf().split('tin cũ 1').length - 1).toBe(1)
  })

  it('infinite scroll: đang ở đáy không trigger; đã hết trang (hasOlder=false) không gọi pageReq', async () => {
    const pageReq = vi.fn().mockResolvedValue({ ok: true })
    const getPageRes = vi.fn().mockResolvedValue({ req: 'p0', lines: [] })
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
    const el = container?.querySelector('[data-testid="chat-scroll"]') as HTMLDivElement
    let scrollTopVal = 0
    Object.defineProperty(el, 'scrollTop', {
      configurable: true,
      get: () => scrollTopVal,
      set: (v: number) => {
        scrollTopVal = v
      }
    })
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 500 })
    Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => 100 })
    // Ở đáy (scrollTop=450) → không trigger load older.
    scrollTopVal = 450
    await act(async () => {
      el.dispatchEvent(new Event('scroll', { bubbles: false }))
    })
    expect(pageReq).not.toHaveBeenCalled()
    // Cuộn lên đầu → trigger lần 1; trang rỗng → hasOlder=false → lần sau không gọi nữa.
    scrollTopVal = 5
    await act(async () => {
      el.dispatchEvent(new Event('scroll', { bubbles: false }))
    })
    expect(pageReq).toHaveBeenCalledTimes(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6100)
    })
    await act(async () => {
      el.dispatchEvent(new Event('scroll', { bubbles: false }))
    })
    expect(pageReq).toHaveBeenCalledTimes(1)
  })

  it('auto-scroll: mở room + tin mới → scrollTop xuống đáy; user đọc lưng thì giữ viewport', async () => {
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
    const el = container?.querySelector('[data-testid="chat-scroll"]') as HTMLDivElement
    let scrollTopVal = 0
    Object.defineProperty(el, 'scrollTop', {
      configurable: true,
      get: () => scrollTopVal,
      set: (v: number) => {
        scrollTopVal = v
      }
    })
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 500 })
    Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => 100 })
    // Mount effect đã chạy trước khi stub — stick vẫn true → tin mới đầu tiên kéo xuống đáy.
    getTail.mockResolvedValue([msg(), msg({ at: 1500, from: 'weaver', text: 'tin mở room' })])
    await act(async () => {
      tailListener?.()
    })
    expect(scrollTopVal).toBe(500)
    // User đọc lưng (xa đáy → stick=false) → tin mới không kéo xuống.
    scrollTopVal = 120 // 500-120-100=280 ≥ 80 → stick off
    await act(async () => {
      el.dispatchEvent(new Event('scroll', { bubbles: false }))
    })
    getTail.mockResolvedValue([
      msg(),
      msg({ at: 1500, from: 'weaver', text: 'tin mở room' }),
      msg({ at: 2000, from: 'scout', text: 'tin mới trong lúc đọc lưng' })
    ])
    await act(async () => {
      tailListener?.()
    })
    expect(scrollTopVal).toBe(120)
    // Ở đáy → tin mới tiếp tục stick xuống đáy.
    scrollTopVal = 500
    await act(async () => {
      el.dispatchEvent(new Event('scroll', { bubbles: false }))
    })
    getTail.mockResolvedValue([
      msg(),
      msg({ at: 1500, from: 'weaver', text: 'tin mở room' }),
      msg({ at: 2000, from: 'scout', text: 'tin mới trong lúc đọc lưng' }),
      msg({ at: 3000, from: 'mason', text: 'tin mới số 2' })
    ])
    await act(async () => {
      tailListener?.()
    })
    expect(scrollTopVal).toBe(500)
  })

  it('MessageItem template chuẩn chat: timestamp HH:MM + màu sender + role badge (parity panel.html)', async () => {
    getRooms.mockResolvedValue([room('general'), room('orca')])
    getTail.mockResolvedValue([
      msg({ at: 1000, from: 'captain', role: 'captain', text: 'tin từ captain' }),
      msg({ at: 3_600_000 + 61_000, from: 'tên-la-cơ', role: 'worker', text: 'tin từ worker lạ' })
    ])
    await renderPanel()
    const hm = (ts: number): string => {
      const d = new Date(ts)
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }
    const times = Array.from(container?.querySelectorAll('[data-testid="msg-time"]') ?? []).map(
      (el) => el.textContent
    )
    expect(times).toContain(hm(1000))
    expect(times).toContain(hm(3_600_000 + 61_000))
    // captain → màu lớp (b) palette mặc định #e07a7a → rgb(224,122,122); tên capitalize
    const names = Array.from(container?.querySelectorAll('[data-testid="chat-msg-row"] span') ?? [])
    const captainName = names.find((el) => el.textContent?.startsWith('Captain'))
    expect((captainName as HTMLElement | undefined)?.getAttribute('style')).toContain('#e07a7a')
    // captain → role badge 'Điều phối (PM)'; worker lạ → badge 'Worker'
    expect(textOf()).toContain('Điều phối (PM)')
    expect(textOf()).toContain('Worker')
    // avatar SVG theo role: captain → neo; worker lạ → person fallback
    const svgs = Array.from(container?.querySelectorAll('[data-testid="msg-avatar"] svg') ?? [])
    expect(svgs.length).toBe(2)
  })

  it('tin system (poll/wake/RECEIPT/watchdog) render dòng meta nhỏ — khác bậc tin captain/worker', async () => {
    getRooms.mockResolvedValue([room('orca')])
    getTail.mockResolvedValue([
      msg({
        at: 1000,
        from: 'system',
        role: 'system',
        channel: 'orca',
        text: '🔄 poll: fetched 0 ticket (orca)'
      }),
      msg({ at: 2000, from: 'captain', role: 'captain', channel: 'orca', text: 'tin thường' })
    ])
    await renderPanel()
    // 1 dòng meta nhỏ: text muted-foreground, icon nhỏ đầu dòng, time inline
    const sysLine = container?.querySelector('[data-testid="chat-msg-system-line"]')
    expect(sysLine).toBeTruthy()
    const sysText = container?.querySelector('[data-testid="chat-msg-system-text"]')
    expect(sysText?.textContent).toContain('🔄 poll: fetched 0')
    expect((sysText as HTMLElement | null)?.className).toContain('text-muted-foreground')
    // tin system KHÔNG có avatar node + KHÔNG header tên riêng (không nền chip to)
    const avatars = Array.from(container?.querySelectorAll('[data-testid="msg-avatar"]') ?? [])
    expect(avatars.length).toBe(1) // chỉ tin captain
    expect(sysLine?.querySelectorAll('[data-testid="msg-avatar"]').length).toBe(0)
  })
})
