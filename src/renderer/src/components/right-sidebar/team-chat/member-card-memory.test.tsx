// @vitest-environment happy-dom

// Acceptance tests RED cho Feature B SF-3 (Member Card tab SOUL/MEMORY/Lịch sử) —
// design docs/superpowers/specs/2026-11-21-design-feature-b.md mục 3. KHÔNG sửa
// test mason cũ (member-card-section.test.tsx) — suite mới file riêng.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { RosterSection } from './member-card-section'

const seatHomeGet: Mock = vi.fn()
const seatSoulSet: Mock = vi.fn()
const seatMemoryForget: Mock = vi.fn()
const seatMemoryUndo: Mock = vi.fn()
const seatMemoryTidy: Mock = vi.fn()
const seatHistoryList: Mock = vi.fn()

const HOME_VIEW = {
  soul: 'bản sắc ghế warden',
  facts: ['- 2026-11-21 fact A · from: orca', '- 2026-11-20 fact B · from: chat'],
  count: 12,
  cap: 200,
  needsTidy: false
}

beforeEach(() => {
  seatHomeGet.mockReset().mockResolvedValue(HOME_VIEW)
  seatSoulSet.mockReset().mockResolvedValue({ ok: true })
  seatMemoryForget.mockReset().mockResolvedValue({ ok: true })
  seatMemoryUndo.mockReset().mockResolvedValue({ ok: true })
  seatMemoryTidy.mockReset().mockResolvedValue({ ok: true })
  seatHistoryList.mockReset().mockResolvedValue([
    { id: 'row-1', at: 1, by: { kind: 'host' }, undoable: true },
    { id: 'row-0', at: 0, by: { kind: 'tidy' }, undoable: true }
  ])
  ;(window as unknown as { api: unknown }).api = {
    teamChat: {
      seatHome: { get: seatHomeGet },
      seatSoul: { set: seatSoulSet },
      seatMemory: {
        forget: seatMemoryForget,
        undo: seatMemoryUndo,
        tidy: seatMemoryTidy
      },
      seatHistory: { list: seatHistoryList }
    }
  }
})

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

const roster = [
  { av: '🛡', nm: 'warden', ti: 'QA', id: 'seat-warden' },
  { av: '🔨', nm: 'smith', ti: 'BE' }
]

function render(): void {
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
  act(() => {
    root?.render(
      <RosterSection
        roster={roster}
        agents={[]}
        providerNames={['claude']}
        onRoster={vi.fn()}
        onAgent={vi.fn()}
        onSave={vi.fn()}
      />
    )
  })
}

const tabOf = (member: number, tab: string): Element | null =>
  container?.querySelector(`[data-testid="member-card-tab-${member}-${tab}"]`) ?? null

async function clickTab(member: number, tab: string): Promise<void> {
  await act(async () => {
    fireEvent.click(tabOf(member, tab) as Element)
    await Promise.resolve()
  })
}

describe('SF-3 Member Card — tab SOUL | MEMORY | Lịch sử khi member có id', () => {
  it('member có id → 3 tab render; member thường (không id) → không tab, không gọi IPC', () => {
    render()
    expect(tabOf(0, 'soul')).toBeTruthy()
    expect(tabOf(0, 'memory')).toBeTruthy()
    expect(tabOf(0, 'history')).toBeTruthy()
    expect(tabOf(1, 'soul')).toBeNull()
    expect(tabOf(1, 'memory')).toBeNull()
    expect(tabOf(1, 'history')).toBeNull()
    expect(seatHomeGet).not.toHaveBeenCalled()
  })

  it('tab SOUL: bấm → seatHome.get(seatId); textarea hiện soul; Lưu → seatSoul.set({seatId, text})', async () => {
    render()
    await clickTab(0, 'soul')
    expect(seatHomeGet).toHaveBeenCalledWith({ seatId: 'seat-warden' })
    const textarea = container?.querySelector(
      '[data-testid="member-soul-text"]'
    ) as HTMLTextAreaElement
    expect(textarea.value).toBe('bản sắc ghế warden')
    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'soul mới' } })
    })
    await act(async () => {
      fireEvent.click(
        container?.querySelector('[data-testid="member-soul-save"]') as HTMLButtonElement
      )
      await Promise.resolve()
    })
    expect(seatSoulSet).toHaveBeenCalledWith({ seatId: 'seat-warden', text: 'soul mới' })
  })

  it('tab MEMORY: facts render + gauge 12/200; ✕ → forget; Tidy → tidy; Undo lần trước → history.list rồi undo rowId mới nhất', async () => {
    render()
    await clickTab(0, 'memory')
    const facts = container?.querySelectorAll('[data-testid="member-memory-fact"]')
    expect(facts?.length).toBe(2)
    const gauge = container?.querySelector('[data-testid="member-memory-gauge"]')
    expect(gauge?.textContent).toBe('12/200')
    await act(async () => {
      fireEvent.click(
        container?.querySelector('[data-testid="member-memory-forget-0"]') as HTMLButtonElement
      )
      await Promise.resolve()
    })
    expect(seatMemoryForget).toHaveBeenCalledWith({
      seatId: 'seat-warden',
      fact: '- 2026-11-21 fact A · from: orca'
    })
    await act(async () => {
      fireEvent.click(
        container?.querySelector('[data-testid="member-memory-tidy"]') as HTMLButtonElement
      )
      await Promise.resolve()
    })
    expect(seatMemoryTidy).toHaveBeenCalledWith({ seatId: 'seat-warden' })
    await act(async () => {
      fireEvent.click(
        container?.querySelector('[data-testid="member-memory-undo"]') as HTMLButtonElement
      )
      await Promise.resolve()
    })
    expect(seatHistoryList).toHaveBeenCalledWith({ seatId: 'seat-warden' })
    expect(seatMemoryUndo).toHaveBeenCalledWith({ seatId: 'seat-warden', rowId: 'row-1' })
  })

  it('count > 160 → gauge text-warning; needsTidy → hàng ⚠️ cần tidy + Tidy bg-accent', async () => {
    seatHomeGet.mockResolvedValue({
      ...HOME_VIEW,
      count: 180,
      needsTidy: true
    })
    render()
    await clickTab(0, 'memory')
    const gauge = container?.querySelector('[data-testid="member-memory-gauge"]')
    expect(gauge?.className).toContain('text-warning')
    const warn = container?.querySelector('[data-testid="member-memory-warn"]')
    expect(warn?.textContent).toContain('cần tidy')
    const tidy = container?.querySelector('[data-testid="member-memory-tidy"]') as HTMLButtonElement
    expect(tidy.className).toContain('bg-accent')
  })

  it('tab Lịch sử: seatHistory.list → rows render mới nhất đầu + Undo per row → undo({seatId, rowId})', async () => {
    render()
    await clickTab(0, 'history')
    expect(seatHistoryList).toHaveBeenCalledWith({ seatId: 'seat-warden' })
    const rows = container?.querySelectorAll('[data-testid="member-history-row"]')
    expect(rows?.length).toBe(2)
    const firstText = rows?.[0].textContent ?? ''
    expect(firstText.indexOf('host')).toBeGreaterThanOrEqual(0)
    await act(async () => {
      fireEvent.click(
        container?.querySelector('[data-testid="member-history-undo-0"]') as HTMLButtonElement
      )
      await Promise.resolve()
    })
    expect(seatMemoryUndo).toHaveBeenCalledWith({ seatId: 'seat-warden', rowId: 'row-1' })
  })
})
