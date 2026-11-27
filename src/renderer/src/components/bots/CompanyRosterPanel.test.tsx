// @vitest-environment happy-dom

// Acceptance tests — Company roster kho bots (task_33da03e5dc3f slice 5b):
// kho = bảng member company roster theo selectedGroupId (null = pool công ty).
// Tuyển / giao phòng / điều động / thu pool ngay trong khung, qua IPC companyHr.
// Bots view độc lập đã revert (24/11): panel nhận selectedGroupId qua prop.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rosterUpsert = vi.fn<(m: unknown) => Promise<{ ok: true }>>(() =>
  Promise.resolve({ ok: true })
)
const rosterAssign = vi.fn<(a: unknown) => Promise<{ ok: true }>>(() =>
  Promise.resolve({ ok: true })
)
const rosterList = vi.fn<
  () => Promise<{
    ok: true
    members: {
      id: string
      name: string
      role: string
      skillIds: string[]
      groupId: string | null
    }[]
  }>
>(() =>
  Promise.resolve({
    ok: true,
    members: [
      { id: 'r1', name: 'scout', role: 'worker', skillIds: [], groupId: null },
      { id: 'r2', name: 'mason', role: 'qa', skillIds: [], groupId: 'g1' },
      { id: 'r3', name: 'weaver', role: 'worker', skillIds: [], groupId: 'g1' }
    ]
  })
)

beforeEach(() => {
  Object.assign(window, {
    api: { companyHr: { rosterList, rosterAssign, rosterUpsert, hireBots: vi.fn() } }
  })
})

import { CompanyRosterPanel } from './CompanyRosterPanel'

let root: Root | null = null
let container: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  root = null
  container = null
  rosterList.mockClear()
  rosterAssign.mockClear()
})

function renderPanel(selectedGroupId?: string | null) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root?.render(<CompanyRosterPanel selectedGroupId={selectedGroupId} />)
  })
  return act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('CompanyRosterPanel — kho bots theo group', () => {
  it('pool (groupId null): hiện member pool, ẩn member phòng', async () => {
    await renderPanel(null)
    const text = container?.textContent ?? ''
    expect(text).toContain('scout')
    expect(text).not.toContain('mason')
    expect(text).not.toContain('weaver')
  })

  it('company name build-time không đặt: label pool fallback "Company pool"', async () => {
    await renderPanel(null)
    expect(container?.textContent ?? '').toContain('Company pool')
  })

  it('group g1: hiện member của g1, ẩn pool', async () => {
    await renderPanel('g1')
    const text = container?.textContent ?? ''
    expect(text).toContain('mason')
    expect(text).toContain('weaver')
    expect(text).not.toContain('scout')
  })

  it('nút thu về pool gọi rosterAssign groupId null', async () => {
    await renderPanel('g1')
    const recall = container?.querySelector('[data-recall-member="r2"]') as HTMLButtonElement
    expect(recall).toBeTruthy()
    await act(async () => {
      recall.click()
      await Promise.resolve()
    })
    expect(rosterAssign).toHaveBeenCalledWith({ id: 'r2', groupId: null })
  })

  it('tuyển member mới vào group đang mở: rosterUpsert với groupId = selectedGroupId', async () => {
    await renderPanel('g1')
    const name = container?.querySelector('[data-hire-name]') as HTMLInputElement
    const role = container?.querySelector('[data-hire-role]') as HTMLInputElement
    const hire = container?.querySelector('[data-hire-submit]') as HTMLButtonElement
    const setValue = (element: HTMLInputElement, value: string): void => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )?.set
      setter?.call(element, value)
      element.dispatchEvent(new Event('input', { bubbles: true }))
    }
    act(() => {
      setValue(name, 'smith')
      setValue(role, 'builder')
    })
    await act(async () => {
      hire.click()
      await Promise.resolve()
    })
    expect(rosterUpsert).toHaveBeenCalled()
    const arg = rosterUpsert.mock.calls[0]?.[0] as { name: string; role: string; groupId: string }
    expect(arg.name).toBe('smith')
    expect(arg.role).toBe('builder')
    expect(arg.groupId).toBe('g1')
  })

  it('mỗi bot row có mascot avatar + role badge — nhất quán với Group Settings bots section', async () => {
    await renderPanel('g1')
    for (const row of container?.querySelectorAll('[data-roster-member]') ?? []) {
      expect(row.querySelector('svg, img')).toBeTruthy()
      const badge = row.querySelector('[data-member-role]')
      expect(badge?.getAttribute('data-slot')).toBe('badge')
    }
  })
})
