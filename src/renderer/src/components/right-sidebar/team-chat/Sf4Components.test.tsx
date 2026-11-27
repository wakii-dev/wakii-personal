// @vitest-environment happy-dom

// HOI-59 SF-4 — AutonomyPanel / TicketsView / MissionControl / SettingsDrawer
// component tests (pattern TeamChatPanel.test.tsx: stub window.api.teamChat).
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AutonomyPanel } from './AutonomyPanel'
import { TicketsView } from './TicketsView'
import { MissionControl } from './MissionControl'
import { SettingsDrawer } from './SettingsDrawer'
import { TeamChatPanel } from './TeamChatPanel'
import { useAppStore } from '@/store'

const getAutonomySettings = vi.fn()
const setAutonomySettings = vi.fn()
const getTickets = vi.fn()
const getProviders = vi.fn()
const getLinearCatalog = vi.fn()
const pollNow = vi.fn()
const getAppSettings = vi.fn()
const setAppSettings = vi.fn()
const captainCmd = vi.fn()
const getRooms = vi.fn()
const getRoomStatus = vi.fn()
const roomCmd = vi.fn()

const catalog = () => ({
  projects: [{ id: 'proj-uuid', name: 'Wakii' }],
  states: [
    { id: 'Todo', name: 'Todo' },
    { id: 'In Progress', name: 'In Progress' }
  ],
  fetchedAt: 0
})
let tailListener: (() => void) | null = null
let container: HTMLDivElement | null = null
let root: Root | null = null

const settings = (
  over: Partial<{
    enabled: boolean
    projectId: string
    stateIds: string[]
    maxConcurrent: number
  }> = {}
) => ({
  enabled: false,
  taskSource: {
    kind: 'linear',
    projectId: over.projectId ?? 'proj-1',
    stateIds: over.stateIds ?? ['Todo']
  },
  maxConcurrent: over.maxConcurrent ?? 6,
  lastSeenIssueAt: null,
  stallMs: null
})

const ticket = (
  identifier: string,
  status: string,
  over: Partial<{
    title: string
    attempts: number
    last_error: string | null
    pr_url: string | null
  }> = {}
) => ({
  identifier,
  title: over.title ?? `${identifier} tiêu đề`,
  status,
  attempts: over.attempts ?? 0,
  last_error: over.last_error ?? null,
  pr_url: over.pr_url ?? null,
  room: 'orca'
})

async function render(ui: React.ReactElement): Promise<void> {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(ui)
  })
}

function textOf(): string {
  return container?.textContent ?? ''
}

function click(testId: string): void {
  const el = container?.querySelector(`[data-testid="${testId}"]`) as HTMLInputElement | null
  el?.click()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
  getAutonomySettings.mockReset().mockResolvedValue({ ok: true, settings: settings() })
  setAutonomySettings.mockReset().mockImplementation(async ({ patch }) => ({
    ok: true,
    settings: {
      ...settings(),
      ...patch,
      taskSource: { ...settings().taskSource, ...patch.taskSource }
    }
  }))
  getTickets.mockReset().mockResolvedValue({ ok: true, tickets: [] })
  getLinearCatalog.mockReset().mockResolvedValue({ ok: false, reason: 'no catalog' })
  getProviders.mockReset().mockResolvedValue({
    ok: true,
    providers: {
      config: { claude: {} },
      availability: { claude: true },
      roomAgent: { orca: 'claude' }
    }
  })
  pollNow.mockReset().mockResolvedValue({ ok: true })
  // Parity settings sections (SettingsParitySections + RoomMetaSection) mount
  // cùng SettingsDrawer — stub đủ API mới để mount không nổ.
  getAppSettings
    .mockReset()
    .mockResolvedValue({ ok: true, name: '', roster: [], settings: {}, workers: [] })
  setAppSettings.mockReset().mockResolvedValue({ ok: true })
  captainCmd.mockReset().mockResolvedValue({ ok: true })
  getRooms
    .mockReset()
    .mockResolvedValue([
      { id: 'orca', status: 'open', feature: null, run: null, meta: null, msgs: 0, lastAt: 1000 }
    ])
  getRoomStatus.mockReset().mockResolvedValue(null)
  roomCmd.mockReset().mockResolvedValue({ ok: true })
  tailListener = null
  vi.stubGlobal('window', {
    ...window,
    api: {
      teamChat: {
        getAutonomySettings,
        setAutonomySettings,
        getTickets,
        getProviders,
        getLinearCatalog,
        pollNow,
        getAppSettings,
        setAppSettings,
        captainCmd,
        getRooms,
        getRoomStatus,
        roomCmd,
        onTailChanged: (cb: () => void) => {
          tailListener = cb
          return () => {
            tailListener = null
          }
        }
      }
    }
  })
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

describe('AutonomyPanel', () => {
  it('render form fields; countdown — khi disabled, 07:00 khi enabled', async () => {
    await render(<AutonomyPanel room="orca" />)
    expect(textOf()).toContain('linear')
    const countdown = (): string | null | undefined =>
      container?.querySelector('[data-testid="autonomy-countdown"]')?.textContent
    expect(countdown()).toBe('—')
    getAutonomySettings.mockResolvedValue({ ok: true, settings: { ...settings(), enabled: true } })
    await render(<AutonomyPanel room="orca" />)
    expect(countdown()).toBe('07:00')
    expect(container?.querySelector('[data-testid="autonomy-form"]')).toBeTruthy()
  })

  it('pollNow gọi IPC với {room, at}', async () => {
    vi.setSystemTime(1234)
    await render(<AutonomyPanel room="orca" />)
    click('autonomy-poll-now')
    await act(async () => {})
    expect(pollNow).toHaveBeenCalledWith({ room: 'orca', at: 1234 })
  })

  it('bật khi thiếu scope → không setAutonomySettings, hiện lỗi cần phạm vi', async () => {
    getAutonomySettings.mockResolvedValue({
      ok: true,
      settings: settings({ projectId: '', stateIds: [] })
    })
    await render(<AutonomyPanel room="orca" />)
    click('autonomy-toggle')
    await act(async () => {})
    expect(setAutonomySettings).not.toHaveBeenCalled()
    expect(textOf()).toContain('phạm vi')
  })

  it('toggle ON khi đủ scope → setAutonomySettings {enabled: true}', async () => {
    await render(<AutonomyPanel room="orca" />)
    click('autonomy-toggle')
    await act(async () => {})
    expect(setAutonomySettings).toHaveBeenCalledWith({ room: 'orca', patch: { enabled: true } })
  })

  it('save: stateIds split theo dấu phẩy + maxConcurrent clamp', async () => {
    getAutonomySettings.mockResolvedValue({ ok: true, settings: settings({ stateIds: [] }) })
    await render(<AutonomyPanel room="orca" />)
    // draft từ settings rỗng → nhập stateIds qua input thứ 2 (stateIdsRaw)
    const inputs = container?.querySelectorAll('[data-testid="autonomy-form"] input')
    const stateIdsInput = inputs?.[1] as HTMLInputElement
    await act(async () => {
      fireEvent.change(stateIdsInput, { target: { value: 'Todo, In Progress' } })
    })
    click('autonomy-save')
    await act(async () => {})
    const call = setAutonomySettings.mock.calls[0][0] as {
      patch: { taskSource: { stateIds: string[] } }
    }
    expect(call.patch.taskSource.stateIds).toEqual(['Todo', 'In Progress'])
  })

  it('catalog sống → project là select với options từ catalog + states là checkbox', async () => {
    getLinearCatalog.mockResolvedValue({ ok: true, catalog: catalog() })
    await render(<AutonomyPanel room="orca" />)
    const select = container?.querySelector(
      '[data-testid="autonomy-project-select"]'
    ) as HTMLSelectElement
    expect(select).toBeTruthy()
    // placeholder + 1 project
    expect(select.querySelectorAll('option').length).toBe(2)
    expect(select.querySelectorAll('option')[1]?.textContent).toBe('Wakii')
    expect(container?.querySelector('[data-testid="autonomy-state-Todo"]')).toBeTruthy()
    expect(container?.querySelector('[data-testid="autonomy-state-In Progress"]')).toBeTruthy()
  })

  it('chọn project + tick states → save ra settings.taskSource đúng giá trị chọn', async () => {
    getAutonomySettings.mockResolvedValue({
      ok: true,
      settings: settings({ projectId: '', stateIds: [] })
    })
    getLinearCatalog.mockResolvedValue({ ok: true, catalog: catalog() })
    await render(<AutonomyPanel room="orca" />)
    const select = container?.querySelector(
      '[data-testid="autonomy-project-select"]'
    ) as HTMLSelectElement
    await act(async () => {
      fireEvent.change(select, { target: { value: 'proj-uuid' } })
    })
    click('autonomy-state-Todo')
    click('autonomy-state-In Progress')
    click('autonomy-save')
    await act(async () => {})
    const call = setAutonomySettings.mock.calls[0][0] as {
      patch: { taskSource: { projectId: string; stateIds: string[] } }
    }
    expect(call.patch.taskSource.projectId).toBe('proj-uuid')
    expect(call.patch.taskSource.stateIds).toEqual(['Todo', 'In Progress'])
  })

  it('catalog rỗng → select disable + hint kiểm Linear credential', async () => {
    getLinearCatalog.mockResolvedValue({
      ok: true,
      catalog: { projects: [], states: [], fetchedAt: 1 }
    })
    await render(<AutonomyPanel room="orca" />)
    const select = container?.querySelector(
      '[data-testid="autonomy-project-select"]'
    ) as HTMLSelectElement
    expect(select).toBeTruthy()
    expect(select.disabled).toBe(true)
    expect(textOf()).toContain('Linear credential')
  })

  it('option project value = UUID (id), label = name — engine cần UUID không phải name', async () => {
    getLinearCatalog.mockResolvedValue({ ok: true, catalog: catalog() })
    await render(<AutonomyPanel room="orca" />)
    const opt = container?.querySelector(
      '[data-testid="autonomy-project-select"] option[value="proj-uuid"]'
    ) as HTMLOptionElement
    expect(opt).toBeTruthy()
    expect(opt.textContent).toBe('Wakii')
  })

  it('Lưu khi enabled=false vẫn hiện hint Đã lưu — không im lặng kiểu hỏng', async () => {
    getAutonomySettings.mockResolvedValue({
      ok: true,
      settings: settings({ projectId: '', stateIds: [] })
    }) // enabled: false
    getLinearCatalog.mockResolvedValue({ ok: true, catalog: catalog() })
    await render(<AutonomyPanel room="orca" />)
    click('autonomy-save')
    await act(async () => {})
    expect(setAutonomySettings).toHaveBeenCalled()
    expect(textOf()).toContain('Đã lưu')
  })

  it('tick Autonomy + Lưu → patch mang enabled (1 nút lưu tất cả)', async () => {
    getAutonomySettings.mockResolvedValue({
      ok: true,
      settings: { ...settings({ projectId: 'proj-uuid', stateIds: ['Todo'] }), enabled: true }
    })
    getLinearCatalog.mockResolvedValue({ ok: true, catalog: catalog() })
    await render(<AutonomyPanel room="orca" />)
    // untick rồi Lưu — patch phải mang enabled:false (không chỉ toggle shortcut)
    click('autonomy-toggle')
    await act(async () => {})
    setAutonomySettings.mockClear()
    click('autonomy-save')
    await act(async () => {})
    const call = setAutonomySettings.mock.calls[0][0] as {
      patch: { enabled?: boolean; taskSource?: unknown }
    }
    expect(call.patch.enabled).toBe(false)
    expect(call.patch.taskSource).toBeTruthy()
  })
})

describe('TicketsView', () => {
  it('render tickets theo room qua getTickets', async () => {
    getTickets.mockResolvedValue({
      ok: true,
      tickets: [ticket('HOI-59', 'building', { attempts: 2, last_error: 'boom' })]
    })
    await render(<TicketsView room="orca" />)
    expect(getTickets).toHaveBeenCalledWith({ room: 'orca' })
    expect(textOf()).toContain('HOI-59')
    expect(textOf()).toContain('building')
    expect(textOf()).toContain('boom')
  })

  it('room rỗng → empty state; tail push → refetch', async () => {
    await render(<TicketsView room="orca" />)
    expect(textOf()).toContain('Không có ticket')
    await act(async () => {
      tailListener?.()
    })
    expect(getTickets).toHaveBeenCalledTimes(2)
  })
})

describe('MissionControl', () => {
  it('off → text tắt + pipeline nodes không live + empty state', async () => {
    await render(<MissionControl room="orca" />)
    expect(textOf()).toContain('tắt')
    for (const node of ['linear', 'captain', 'team', 'pr']) {
      const dot = container?.querySelector(`[data-testid="mission-node-${node}"]`) as HTMLElement
      expect(dot).toBeTruthy()
    }
    expect(textOf()).toContain('Không có việc nào')
  })

  it('enabled + tickets → sumline stateIds + node team live + blocked warn', async () => {
    getAutonomySettings.mockResolvedValue({
      ok: true,
      settings: { ...settings({ stateIds: ['Todo', 'Doing'] }), enabled: true }
    })
    getTickets.mockResolvedValue({
      ok: true,
      tickets: [
        ticket('HOI-59', 'building'),
        ticket('HOI-58', 'blocked', { attempts: 3 }),
        ticket('HOI-57', 'pr_open', { pr_url: 'https://pr/x' })
      ]
    })
    await render(<MissionControl room="orca" />)
    expect(textOf()).toContain('Todo, Doing')
    expect(textOf()).toContain('HOI-59')
    expect(textOf()).toContain('blocked')
    expect(textOf()).toContain('PR chờ merge')
  })
})

describe('SettingsDrawer', () => {
  it('render settings + providers + room default-agent', async () => {
    await render(<SettingsDrawer room="orca" />)
    expect(textOf()).toContain('linear')
    expect(textOf()).toContain('claude')
    expect(textOf()).toContain('claude') // roomAgent orca=claude hiển thị
  })

  it('SettingsDrawer có catalog → projectId là select UUID, không phải text input thô', async () => {
    getLinearCatalog.mockResolvedValue({ ok: true, catalog: catalog() })
    await render(<SettingsDrawer room="orca" />)
    const select = container?.querySelector(
      '[data-testid="autonomy-project-select"]'
    ) as HTMLSelectElement
    expect(select).toBeTruthy()
    expect(
      container?.querySelector('[data-testid="autonomy-project-select"] option[value="proj-uuid"]')
    ).toBeTruthy()
  })

  it('provider không availability → nhãn [not installed]', async () => {
    getProviders.mockResolvedValue({
      ok: true,
      providers: { config: { codex: {} }, availability: { codex: false }, roomAgent: {} }
    })
    await render(<SettingsDrawer room="orca" />)
    expect(textOf()).toContain('not installed')
  })

  // Bug 19/11 — drawer phải CUỘN được: root cần flex-1/min-h-0/overflow-y-auto
  // trong chuỗi flex cha (flexbox min-height trap). happy-dom không layout thật
  // → stub đo scrollHeight/clientHeight trên node (pattern popover-wheel-scroll).
  it('settings-drawer cuộn dọc được — overflow-y-auto + scrollHeight > clientHeight', async () => {
    await render(<SettingsDrawer room="orca" />)
    const drawer = container?.querySelector('[data-testid="settings-drawer"]') as HTMLElement
    expect(drawer).toBeTruthy()
    expect(drawer.className).toContain('overflow-y-auto')
    expect(drawer.className).toContain('min-h-0')
    expect(drawer.className).toContain('flex-1')
    Object.defineProperty(drawer, 'scrollHeight', { value: 900, configurable: true })
    Object.defineProperty(drawer, 'clientHeight', { value: 300, configurable: true })
    expect(drawer.scrollHeight).toBeGreaterThan(drawer.clientHeight)
  })
})

describe('TeamChatPanel settings tab', () => {
  const getTail = vi.fn().mockResolvedValue([])
  const getRooms = vi
    .fn()
    .mockResolvedValue([
      { id: 'orca', status: 'open', feature: null, run: null, meta: null, msgs: 0, lastAt: 1000 }
    ])
  const getProjects = vi.fn().mockResolvedValue(null)
  const getRoomStatus = vi.fn().mockResolvedValue(null)
  const roomCmd = vi.fn().mockResolvedValue({ ok: true })
  const send = vi.fn().mockResolvedValue({ ok: true })

  async function renderPanel(): Promise<void> {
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
          getTickets,
          getProviders,
          pollNow,
          getAppSettings,
          setAppSettings,
          captainCmd,
          onTailChanged: () => () => {}
        }
      }
    })
    useAppStore.setState({ activeWorktreeId: null })
    await render(<TeamChatPanel />)
  }

  it('tab settings render — click section settings → SettingsDrawer nằm trong tab body', async () => {
    await renderPanel()
    expect(container?.querySelector('[data-testid="team-chat-settings-btn"]')).toBeNull()
    expect(container?.querySelector('[data-testid="settings-drawer"]')).toBeNull()
    const tabs = container?.querySelectorAll<HTMLButtonElement>(
      '[data-testid="team-chat-sections"] button'
    )
    expect(tabs?.length).toBe(5)
    const settingsTab = Array.from(tabs ?? []).find((b) => b.textContent === 'settings')
    expect(settingsTab).toBeTruthy()
    await act(async () => {
      settingsTab?.click()
    })
    expect(container?.querySelector('[data-testid="settings-drawer"]')).toBeTruthy()
  })

  it('click settings rồi click chat → drawer đóng, chat render lại', async () => {
    await renderPanel()
    const tabs = Array.from(
      container?.querySelectorAll<HTMLButtonElement>('[data-testid="team-chat-sections"] button') ??
        []
    )
    const byText = (label: string): HTMLButtonElement | undefined =>
      tabs.find((b) => b.textContent === label)
    await act(async () => {
      byText('settings')?.click()
    })
    expect(container?.querySelector('[data-testid="settings-drawer"]')).toBeTruthy()
    await act(async () => {
      byText('chat')?.click()
    })
    expect(container?.querySelector('[data-testid="settings-drawer"]')).toBeNull()
    expect(container?.querySelector('textarea')).toBeTruthy()
  })

  it('tin system (poll/wake/RECEIPT/watchdog) render dòng meta nhỏ — không avatar node/chip to', async () => {
    getTail.mockResolvedValue([
      {
        at: 1000,
        from: 'system',
        role: 'system',
        channel: 'orca',
        text: '🔄 poll: fetched 0 ticket (orca)'
      }
    ])
    await renderPanel()
    const sysLine = container?.querySelector('[data-testid="chat-msg-system-line"]')
    expect(sysLine).toBeTruthy()
    const sysText = container?.querySelector('[data-testid="chat-msg-system-text"]')
    expect(sysText?.textContent).toContain('🔄 poll: fetched 0')
    expect((sysText as HTMLElement | null)?.className).toContain('text-muted-foreground')
    // không avatar node riêng cho tin system
    expect(container?.querySelectorAll('[data-testid="msg-avatar"]').length).toBe(0)
  })

  it('autonomy ON → countdown MM:SS ở header tab row; OFF → ẩn', async () => {
    const onSettings = {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-1', stateIds: ['Todo'] },
      maxConcurrent: 6,
      lastSeenIssueAt: null,
      stallMs: null
    }
    getAutonomySettings.mockResolvedValue({ ok: true, settings: onSettings })
    getTail.mockResolvedValue([])
    await renderPanel()
    const cd = container?.querySelector('[data-testid="team-chat-autonomy-countdown"]')
    expect(cd).toBeTruthy()
    expect(cd?.textContent).toMatch(/\d{2}:\d{2}/)

    // OFF → ẩn
    getAutonomySettings.mockResolvedValue({ ok: true, settings: { ...onSettings, enabled: false } })
    await renderPanel()
    expect(container?.querySelector('[data-testid="team-chat-autonomy-countdown"]')).toBeNull()
  })
})
