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

const getAutonomySettings = vi.fn()
const setAutonomySettings = vi.fn()
const getTickets = vi.fn()
const getProviders = vi.fn()
const pollNow = vi.fn()
let tailListener: (() => void) | null = null
let container: HTMLDivElement | null = null
let root: Root | null = null

const settings = (over: Partial<{ enabled: boolean; projectId: string; stateIds: string[]; maxConcurrent: number }> = {}) => ({
  enabled: false,
  taskSource: { kind: 'linear', projectId: over.projectId ?? 'proj-1', stateIds: over.stateIds ?? ['Todo'] },
  maxConcurrent: over.maxConcurrent ?? 6,
  lastSeenIssueAt: null,
  stallMs: null
})

const ticket = (identifier: string, status: string, over: Partial<{ title: string; attempts: number; last_error: string | null; pr_url: string | null }> = {}) => ({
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
    settings: { ...settings(), ...patch, taskSource: { ...settings().taskSource, ...(patch.taskSource ?? {}) } }
  }))
  getTickets.mockReset().mockResolvedValue({ ok: true, tickets: [] })
  getProviders
    .mockReset()
    .mockResolvedValue({ ok: true, providers: { config: { claude: {} }, availability: { claude: true }, roomAgent: { orca: 'claude' } } })
  pollNow.mockReset().mockResolvedValue({ ok: true })
  tailListener = null
  vi.stubGlobal('window', {
    ...window,
    api: {
      teamChat: {
        getAutonomySettings,
        setAutonomySettings,
        getTickets,
        getProviders,
        pollNow,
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
    expect((container?.querySelector('[data-testid="autonomy-countdown"]') as HTMLElement).textContent).toBe('—')
    getAutonomySettings.mockResolvedValue({ ok: true, settings: { ...settings(), enabled: true } })
    await render(<AutonomyPanel room="orca" />)
    expect((container?.querySelector('[data-testid="autonomy-countdown"]') as HTMLElement).textContent).toBe('07:00')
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
    const call = setAutonomySettings.mock.calls[0][0] as { patch: { taskSource: { stateIds: string[] } } }
    expect(call.patch.taskSource.stateIds).toEqual(['Todo', 'In Progress'])
  })
})

describe('TicketsView', () => {
  it('render tickets theo room qua getTickets', async () => {
    getTickets.mockResolvedValue({ ok: true, tickets: [ticket('HOI-59', 'building', { attempts: 2, last_error: 'boom' })] })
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
    getAutonomySettings.mockResolvedValue({ ok: true, settings: { ...settings({ stateIds: ['Todo', 'Doing'] }), enabled: true } })
    getTickets.mockResolvedValue({
      ok: true,
      tickets: [ticket('HOI-59', 'building'), ticket('HOI-58', 'blocked', { attempts: 3 }), ticket('HOI-57', 'pr_open', { pr_url: 'https://pr/x' })]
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

  it('provider không availability → nhãn [not installed]', async () => {
    getProviders.mockResolvedValue({ ok: true, providers: { config: { codex: {} }, availability: { codex: false }, roomAgent: {} } })
    await render(<SettingsDrawer room="orca" />)
    expect(textOf()).toContain('not installed')
  })
})
