// @vitest-environment happy-dom

// Feature Member Card (CEO 19/11) — card 2 dòng/6 trường per member: dòng 1
// avatar·tên·chức vụ, dòng 2 provider select + brief + role (agents map, parity
// teamChat.agents). RED-first: suite này đỏ trước khi member-card-section.tsx tồn tại.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { RosterSection, type RosterMember } from './member-card-section'

type MemberAgent = { provider?: string; brief?: string; role?: string }

let container: HTMLDivElement | null = null
let root: Root | null = null

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  container?.remove()
  container = null
  root = null
})

const roster: RosterMember[] = [
  { av: '🔨', nm: 'smith', ti: 'BE' },
  { av: '🧵', nm: 'weaver', ti: 'FE' }
]

function render(opts: {
  onRoster: Mock
  onAgent: Mock
  onSave: Mock
  agents?: MemberAgent[]
  providerNames?: string[]
}): void {
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
  act(() => {
    root?.render(
      <RosterSection
        roster={roster}
        agents={opts.agents ?? []}
        providerNames={opts.providerNames ?? ['claude', 'codex']}
        onRoster={opts.onRoster}
        onAgent={opts.onAgent}
        onSave={opts.onSave}
      />
    )
  })
}

describe('RosterSection member card 6 trường (feature 19/11)', () => {
  it('render đủ 6 trường per member — dòng 2 có select provider + brief + role, testid settings-roster-agent-<i>', () => {
    render({ onRoster: vi.fn(), onAgent: vi.fn(), onSave: vi.fn() })
    for (let i = 0; i < roster.length; i++) {
      expect(container?.querySelector(`[data-testid="settings-roster-agent-${i}"]`)).toBeTruthy()
      expect(
        container?.querySelector(`[data-testid="settings-roster-agent-${i}-provider"]`)
      ).toBeTruthy()
      expect(
        container?.querySelector(`[data-testid="settings-roster-agent-${i}-brief"]`)
      ).toBeTruthy()
      expect(
        container?.querySelector(`[data-testid="settings-roster-agent-${i}-role"]`)
      ).toBeTruthy()
    }
    // provider select: option đầu rỗng = kế thừa mặc định, còn lại = providerNames
    const select = container?.querySelector(
      '[data-testid="settings-roster-agent-0-provider"]'
    ) as HTMLSelectElement
    const options = Array.from(select.options).map((o) => o.value)
    expect(options[0]).toBe('')
    expect(options.slice(1)).toEqual(['claude', 'codex'])
  })

  it('đổi provider/brief/role → onAgent(index, patch)', async () => {
    const onAgent: Mock = vi.fn()
    render({ onRoster: vi.fn(), onAgent, onSave: vi.fn() })
    await act(async () => {
      fireEvent.change(
        container!.querySelector('[data-testid="settings-roster-agent-0-provider"]')!,
        { target: { value: 'codex' } }
      )
    })
    expect(onAgent).toHaveBeenCalledWith(0, { provider: 'codex' })
    await act(async () => {
      fireEvent.change(container!.querySelector('[data-testid="settings-roster-agent-1-brief"]')!, {
        target: { value: '.claude/agents/fe-dev.md' }
      })
    })
    expect(onAgent).toHaveBeenCalledWith(1, { brief: '.claude/agents/fe-dev.md' })
    await act(async () => {
      fireEvent.change(container!.querySelector('[data-testid="settings-roster-agent-1-role"]')!, {
        target: { value: 'FE Developer' }
      })
    })
    expect(onAgent).toHaveBeenCalledWith(1, { role: 'FE Developer' })
  })

  it('dòng 2 hiển thị giá trị agents theo index (load lại từ map key nm)', () => {
    render({
      onRoster: vi.fn(),
      onAgent: vi.fn(),
      onSave: vi.fn(),
      agents: [{ provider: 'codex', brief: '.claude/agents/be-dev.md' }, {}]
    })
    const select = container?.querySelector(
      '[data-testid="settings-roster-agent-0-provider"]'
    ) as HTMLSelectElement
    expect(select.value).toBe('codex')
    const brief = container?.querySelector(
      '[data-testid="settings-roster-agent-0-brief"]'
    ) as HTMLInputElement
    expect(brief.value).toBe('.claude/agents/be-dev.md')
    expect(brief.placeholder).toBe('.claude/agents/<tên>.md')
  })

  it('+ Thêm worker → roster append và onAgent không nổ (dòng 2 mới rỗng = inherit)', async () => {
    const onRoster: Mock = vi.fn()
    const onAgent: Mock = vi.fn()
    render({ onRoster, onAgent, onSave: vi.fn() })
    await act(async () => {
      fireEvent.click(container!.querySelector('[data-testid="settings-roster-add"]')!)
    })
    expect(onRoster).toHaveBeenCalledTimes(1)
    expect(onAgent).not.toHaveBeenCalled()
  })
})

// Save path — container build agents map key nm khi Lưu (spec: map theo nm
// CHỈ LÚC SAVE; nm rỗng/whitespace hoặc cả 3 trường rỗng → bỏ khỏi payload).
describe('SettingsParitySections save payload agents (feature 19/11)', () => {
  it('Lưu → setAppSettings nhận patch {roster, agents} map đúng key nm, merge key cũ', async () => {
    const getAppSettings = vi.fn().mockResolvedValue({
      ok: true,
      name: 'Hoi',
      roster,
      settings: {},
      workers: [],
      agents: { smith: { provider: 'codex', role: 'BE' }, ghost: { role: 'cũ' } }
    })
    const setAppSettings = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('window', {
      ...window,
      api: {
        teamChat: {
          getAppSettings,
          setAppSettings,
          getRoomStatus: vi.fn().mockResolvedValue(null),
          getProviders: vi.fn().mockResolvedValue({ ok: false }),
          captainCmd: vi.fn().mockResolvedValue({ ok: true })
        }
      }
    })
    const { SettingsParitySections } = await import('./settings-sections')
    container = document.body.appendChild(document.createElement('div'))
    root = createRoot(container)
    act(() => {
      root?.render(<SettingsParitySections room="orca" />)
    })
    await act(async () => {
      await vi.waitFor(() => {
        expect(container!.querySelector('[data-testid="settings-roster"]')).toBeTruthy()
      })
    })
    // sửa brief smith (index 0)
    await act(async () => {
      fireEvent.change(container!.querySelector('[data-testid="settings-roster-agent-0-brief"]')!, {
        target: { value: '.claude/agents/be-dev.md' }
      })
    })
    await act(async () => {
      fireEvent.click(container!.querySelector('[data-testid="settings-roster-save"]')!)
    })
    await act(async () => {
      await vi.waitFor(() => expect(setAppSettings).toHaveBeenCalled())
    })
    const patch = setAppSettings.mock.calls[0][0] as {
      roster?: RosterMember[]
      agents?: Record<string, MemberAgent>
    }
    expect(patch.roster).toEqual(roster)
    expect(patch.agents).toEqual({
      // key cũ giữ nguyên (KHÔNG xoá), smith merge đè field sửa,
      // weaver cả 3 rỗng → {} (FIX-2 P1: reset về inherit)
      ghost: { role: 'cũ' },
      smith: { provider: 'codex', role: 'BE', brief: '.claude/agents/be-dev.md' },
      weaver: {}
    })
    vi.unstubAllGlobals()
  })

  function stubSettingsApi(getAppSettings: Mock, setAppSettings: Mock): void {
    vi.stubGlobal('window', {
      ...window,
      api: {
        teamChat: {
          getAppSettings,
          setAppSettings,
          getRoomStatus: vi.fn().mockResolvedValue(null),
          getProviders: vi.fn().mockResolvedValue({ ok: false }),
          captainCmd: vi.fn().mockResolvedValue({ ok: true })
        }
      }
    })
  }

  async function renderSections(): Promise<void> {
    const { SettingsParitySections } = await import('./settings-sections')
    container = document.body.appendChild(document.createElement('div'))
    root = createRoot(container)
    act(() => {
      root?.render(<SettingsParitySections room="orca" />)
    })
    await act(async () => {
      await vi.waitFor(() => {
        expect(container!.querySelector('[data-testid="settings-roster"]')).toBeTruthy()
      })
    })
  }

  // FIX-2 P1 (warden 19/11): reset provider về mặc định phải CÓ HIỆU LỰC —
  // cả 3 trường rỗng → agents[nm] = {} thay entry cũ qua merge-upsert
  // (reset về inherit), KHÔNG skip khỏi payload.
  it('reset cả 3 trường trên member có entry cũ → payload agents[nm] = {} thay entry cũ', async () => {
    const setAppSettings = vi.fn().mockResolvedValue({ ok: true })
    stubSettingsApi(
      vi.fn().mockResolvedValue({
        ok: true,
        name: 'Hoi',
        roster,
        settings: {},
        workers: [],
        agents: { smith: { provider: 'codex', role: 'BE' } }
      }),
      setAppSettings
    )
    await renderSections()
    await act(async () => {
      fireEvent.change(
        container!.querySelector('[data-testid="settings-roster-agent-0-provider"]')!,
        { target: { value: '' } }
      )
      fireEvent.change(container!.querySelector('[data-testid="settings-roster-agent-0-brief"]')!, {
        target: { value: '' }
      })
      fireEvent.change(container!.querySelector('[data-testid="settings-roster-agent-0-role"]')!, {
        target: { value: '' }
      })
    })
    await act(async () => {
      fireEvent.click(container!.querySelector('[data-testid="settings-roster-save"]')!)
    })
    await act(async () => {
      await vi.waitFor(() => expect(setAppSettings).toHaveBeenCalled())
    })
    const patch = setAppSettings.mock.calls[0][0] as {
      agents?: Record<string, MemberAgent>
    }
    // smith reset → {} (thay {provider:'codex', role:'BE'}); weaver cả 3 rỗng → {}
    expect(patch.agents).toEqual({ smith: {}, weaver: {} })
    vi.unstubAllGlobals()
  })

  // FIX-2 P2 (warden 19/11): xoá member giữa list → draft agents splice
  // khớp index (member sau dồn lên giữ đúng draft của nó).
  it('xoá member giữa list → draft agents splice khớp index', async () => {
    const roster3: RosterMember[] = [
      { av: '🔨', nm: 'smith', ti: 'BE' },
      { av: '🧵', nm: 'weaver', ti: 'FE' },
      { av: '⚙️', nm: 'mason', ti: 'QA' }
    ]
    const setAppSettings = vi.fn().mockResolvedValue({ ok: true })
    stubSettingsApi(
      vi.fn().mockResolvedValue({
        ok: true,
        name: 'Hoi',
        roster: roster3,
        settings: {},
        workers: [],
        agents: {
          smith: { brief: 's-brief' },
          weaver: { brief: 'w-brief' },
          mason: { brief: 'm-brief' }
        }
      }),
      setAppSettings
    )
    await renderSections()
    await act(async () => {
      fireEvent.click(container!.querySelectorAll('[aria-label="xoá member"]')[1]!)
    })
    const brief0 = container!.querySelector(
      '[data-testid="settings-roster-agent-0-brief"]'
    ) as HTMLInputElement
    const brief1 = container!.querySelector(
      '[data-testid="settings-roster-agent-1-brief"]'
    ) as HTMLInputElement
    expect(brief0.value).toBe('s-brief')
    // weaver bay → mason dồn về index 1, draft phải theo mason
    expect(brief1.value).toBe('m-brief')
    vi.unstubAllGlobals()
  })
})
