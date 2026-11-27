// @vitest-environment happy-dom

// Acceptance tests — Bots section trong Group Settings (task_6c260a0b5c65):
// list bot thuộc group, search pool global, Mời = rosterAssign groupId group,
// gỡ = recall rosterAssign groupId null, KHÔNG đường tạo bot mới.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'

const rosterAssign = vi.fn<(a: unknown) => Promise<{ ok: true }>>(() =>
  Promise.resolve({ ok: true })
)
type Member = { id: string; name: string; role: string; skillIds: string[]; groupId: string | null }
const BASE_MEMBERS: Member[] = [
  { id: 'r1', name: 'scout', role: 'worker', skillIds: [], groupId: null },
  { id: 'r2', name: 'mason', role: 'qa', skillIds: [], groupId: 'g1' }
]
const rosterList = vi.fn<() => Promise<{ ok: true; members: Member[] }>>()

beforeEach(() => {
  rosterList.mockImplementation(() => Promise.resolve({ ok: true, members: BASE_MEMBERS }))
  Object.assign(window, { api: { companyHr: { rosterList, rosterAssign } } })
})

import { ProjectGroupBotsSection } from './ProjectGroupBotsSection'

const group: ProjectGroup = {
  id: 'g1',
  name: 'Platform',
  parentPath: null,
  parentGroupId: null,
  createdFrom: 'manual',
  tabOrder: 0,
  isCollapsed: false,
  color: null,
  createdAt: 0,
  updatedAt: 0
}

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

async function renderSection() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root?.render(<ProjectGroupBotsSection group={group} />)
  })
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

const setValue = (element: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  setter?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('Group Settings bots section', () => {
  it('lists only the group bots, not the global pool', async () => {
    await renderSection()
    const members = container?.querySelector('[data-group-bot-members]')?.textContent ?? ''
    expect(members).toContain('mason')
    expect(members).not.toContain('scout')
    expect(container?.querySelector('[data-group-bots-empty]')).toBeNull()
  })

  it('shows the idle empty state when the group has no bots', async () => {
    rosterList.mockResolvedValue({
      ok: true,
      members: [{ id: 'r1', name: 'scout', role: 'worker', skillIds: [], groupId: null }]
    })
    await renderSection()
    expect(container?.querySelector('[data-group-bots-empty]')).toBeTruthy()
    expect(container?.querySelector('[data-pool-bot="r1"]')).toBeTruthy()
  })

  it('search filters the global pool by name', async () => {
    await renderSection()
    const search = container?.querySelector('[data-bot-search]') as HTMLInputElement
    act(() => setValue(search, 'sco'))
    expect(container?.querySelector('[data-pool-bot="r1"]')).toBeTruthy()
    expect(container?.querySelector('[data-pool-bot="r2"]')).toBeNull()
  })

  it('renders a mascot avatar and a role badge on every bot row', async () => {
    await renderSection()
    for (const row of container?.querySelectorAll('[data-group-bot], [data-pool-bot]') ?? []) {
      expect(row.querySelector('svg, img')).toBeTruthy()
      const badge = row.querySelector('[data-member-role]')
      expect(badge?.getAttribute('data-slot')).toBe('badge')
    }
    const roles = [...(container?.querySelectorAll('[data-member-role]') ?? [])].map((badge) =>
      badge.getAttribute('data-member-role')
    )
    expect(roles).toContain('qa')
    expect(roles).toContain('worker')
  })

  it('keeps the avatar stable for the same name (hash mascot, not random)', async () => {
    await renderSection()
    const src = container?.querySelector('[data-pool-bot="r1"] img')?.getAttribute('src') ?? ''
    expect(src).not.toBe('')
    act(() => root?.render(<ProjectGroupBotsSection group={group} />))
    expect(container?.querySelector('[data-pool-bot="r1"] img')?.getAttribute('src')).toBe(src)
  })

  it('invite calls rosterAssign with the group id, no create path exists', async () => {
    await renderSection()
    expect(container?.querySelector('[data-hire-name]')).toBeNull()
    expect(container?.querySelector('[data-hire-submit]')).toBeNull()
    const invite = container?.querySelector('[data-invite-member="r1"]') as HTMLButtonElement
    await act(async () => {
      invite.click()
      await Promise.resolve()
    })
    expect(rosterAssign).toHaveBeenCalledWith({ id: 'r1', groupId: 'g1' })
  })

  it('remove recalls the bot to the pool with groupId null', async () => {
    await renderSection()
    const remove = container?.querySelector('[data-remove-member="r2"]') as HTMLButtonElement
    await act(async () => {
      remove.click()
      await Promise.resolve()
    })
    expect(rosterAssign).toHaveBeenCalledWith({ id: 'r2', groupId: null })
  })
})
