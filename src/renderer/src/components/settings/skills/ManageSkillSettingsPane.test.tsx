// @vitest-environment happy-dom

// Acceptance tests — Skills pane gộp (task_d0904f814472 + góp ý Wakii 23:5x):
// catalog bật/tắt 2 nguồn, TẠO skill (gọi IPC + cảnh báo trùng chặn submit),
// xoá skill home (confirm) + bundled không có nút xoá, provider chips per state,
// "Update all" gọi IPC, who-uses list roster members.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Toaster không mount trong test — spy sonner trực tiếp.
const toastError = vi.hoisted(() => vi.fn())
const toastSuccess = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({
  toast: { error: toastError, success: toastSuccess }
}))

const skillSet = vi.fn<
  (args: {
    name: string
    enabled: boolean
    source: 'bundled' | 'installed'
  }) => Promise<{ ok: true }>
>(() => Promise.resolve({ ok: true }))
const skillList = vi.fn<
  () => Promise<{
    ok: true
    skills: { name: string; enabled: boolean; source: 'bundled' | 'installed' }[]
  }>
>(() =>
  Promise.resolve({
    ok: true,
    skills: [{ name: 'off-skill', enabled: false, source: 'installed' }]
  })
)
const createHomeSkill = vi.fn<
  (input: unknown) => Promise<{ ok: true; canonicalPath: string; placements: [] }>
>(() => Promise.resolve({ ok: true, canonicalPath: '/home/u/.agents/skills/x', placements: [] }))
const homeProviderStatus = vi.fn<
  () => Promise<{
    ok: true
    skills: { name: string; providers: { provider: string; status: string }[] }[]
  }>
>(() =>
  Promise.resolve({
    ok: true,
    skills: [
      {
        name: 'home-skill',
        providers: [
          { provider: 'claude', status: 'ready' },
          { provider: 'cursor', status: 'missing' }
        ]
      }
    ]
  })
)
const updateHomeSkillPlacements = vi.fn<() => Promise<{ ok: true; placed: [] }>>(() =>
  Promise.resolve({ ok: true, placed: [] })
)
const syncHomeSkill = vi.fn<
  (input: unknown) => Promise<{ ok: true; placements: { provider: string; status: string }[] }>
>(() => Promise.resolve({ ok: true, placements: [{ provider: 'claude', status: 'installed' }] }))
const readHomeSkill = vi.fn<() => Promise<{ ok: true; markdown: string }>>(() =>
  Promise.resolve({
    ok: true,
    markdown: '---\nname: home-skill\ndescription: "Old"\n---\n\nBody text'
  })
)
const updateHomeSkill = vi.fn<(input: unknown) => Promise<{ ok: true }>>(() =>
  Promise.resolve({ ok: true })
)
const deleteHomeSkill = vi.fn<(input: unknown) => Promise<{ ok: true; removed: string[] }>>(() =>
  Promise.resolve({ ok: true, removed: ['/x'] })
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
    members: [{ id: 'm1', name: 'scout', role: 'worker', skillIds: ['home-skill'], groupId: null }]
  })
)
const discover = vi.fn<
  () => Promise<{
    skills: {
      id: string
      name: string
      description: string | null
      sourceKind: string
      sourceLabel: string
    }[]
  }>
>(() =>
  Promise.resolve({
    skills: [
      {
        id: 's1',
        name: 'bundled-skill',
        description: 'A bundled skill',
        sourceKind: 'bundled',
        sourceLabel: 'Bundled'
      },
      {
        id: 's2',
        name: 'home-skill',
        description: null,
        sourceKind: 'home',
        sourceLabel: 'Claude home'
      },
      {
        id: 's3',
        name: 'off-skill',
        description: null,
        sourceKind: 'home',
        sourceLabel: 'Claude home'
      }
    ]
  })
)

vi.mock('@/store/index', () => ({
  useAppStore: (selector: (state: object) => unknown) => selector({})
}))

beforeEach(() => {
  // window.api mock — pane đọc skills CRUD + companyHr qua window.api.
  Object.assign(window, {
    api: {
      skills: {
        discover,
        createHomeSkill,
        homeProviderStatus,
        syncHomeSkill,
        updateHomeSkillPlacements,
        readHomeSkill,
        updateHomeSkill,
        deleteHomeSkill
      },
      companyHr: { skillList, skillSet, rosterList }
    }
  })
})

import { ManageSkillSettingsPane } from './ManageSkillSettingsPane'

let root: Root | null = null
let container: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  root = null
  container = null
  skillSet.mockClear()
  createHomeSkill.mockClear()
  deleteHomeSkill.mockClear()
  updateHomeSkillPlacements.mockClear()
  syncHomeSkill.mockClear()
})

function renderPane() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root?.render(<ManageSkillSettingsPane />)
  })
}

async function settle() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

const setValue = (element: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
  const proto =
    element instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement : window.HTMLInputElement
  Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('ManageSkillSettingsPane — catalog skill chính thức', () => {
  it('liệt kê skill 2 nguồn (bundled + installed home) với badge nguồn', async () => {
    renderPane()
    await settle()
    const text = container?.textContent ?? ''
    expect(text).toContain('bundled-skill')
    expect(text).toContain('home-skill')
    expect(text).toContain('off-skill')
    expect(discover).toHaveBeenCalled()
  })

  it('entry catalog có sẵn wins trạng thái hiển thị: off-skill catalog enabled=false hiện "Tắt"', async () => {
    renderPane()
    await settle()
    const rows = Array.from(container?.querySelectorAll('[data-skill-name]') ?? [])
    const off = rows.find((row) => row.getAttribute('data-skill-name') === 'off-skill')
    expect(off?.getAttribute('data-enabled')).toBe('false')
    // Chưa duyệt (không entry) → mặc định bật
    const bundled = rows.find((row) => row.getAttribute('data-skill-name') === 'bundled-skill')
    expect(bundled?.getAttribute('data-enabled')).toBe('true')
  })

  it('toggle gọi companyHr.skillSet đúng tên + nguồn, cập nhật UI optimistic', async () => {
    renderPane()
    await settle()
    const switchEl = container?.querySelector('[aria-label="bundled-skill"]') as HTMLButtonElement
    expect(switchEl).toBeTruthy()
    await act(async () => {
      switchEl.click()
      await Promise.resolve()
    })
    expect(skillSet).toHaveBeenCalledWith({
      name: 'bundled-skill',
      enabled: false,
      source: 'bundled'
    })
    const bundled = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'bundled-skill'
    )
    expect(bundled?.getAttribute('data-enabled')).toBe('false')
  })
})

describe('Skills pane gộp — create/status/edit/delete/who-uses', () => {
  it('provider chips hiện trạng thái ready/missing per provider + Update all gọi IPC', async () => {
    renderPane()
    await settle()
    expect(
      container?.querySelector('[data-provider="claude"][data-provider-state="ready"]')
    ).toBeTruthy()
    expect(
      container?.querySelector('[data-provider="cursor"][data-provider-state="missing"]')
    ).toBeTruthy()
    const updateAll = container?.querySelector('[data-update-all]') as HTMLButtonElement
    expect(updateAll).toBeTruthy()
    await act(async () => {
      updateAll.click()
      await Promise.resolve()
    })
    expect(updateHomeSkillPlacements).toHaveBeenCalled()
  })

  it('skill nhóm theo nguồn: bundled và home ở group riêng', async () => {
    renderPane()
    await settle()
    const bundledGroup = container?.querySelector('[data-skill-group="bundled"]')
    const homeGroup = container?.querySelector('[data-skill-group="home"]')
    expect(bundledGroup?.textContent).toContain('bundled-skill')
    expect(bundledGroup?.textContent).not.toContain('home-skill')
    expect(homeGroup?.textContent).toContain('home-skill')
    expect(homeGroup?.textContent).not.toContain('bundled-skill')
  })

  it('tạo skill: form điền đủ → gọi createHomeSkill; trùng tên chặn nút submit', async () => {
    renderPane()
    await settle()
    const toggle = container?.querySelector('[data-create-skill-toggle]') as HTMLButtonElement
    act(() => toggle.click())
    const nameInput = container?.querySelector('[data-create-name]') as HTMLInputElement
    const descriptionInput = container?.querySelector(
      '[data-create-description]'
    ) as HTMLInputElement
    const contentInput = container?.querySelector('[data-create-content]') as HTMLTextAreaElement
    act(() => {
      setValue(nameInput, 'fresh-skill')
      setValue(descriptionInput, 'A brand new skill for testing')
      setValue(contentInput, '# Fresh\nDo things.')
    })
    const submit = container?.querySelector('[data-create-submit]') as HTMLButtonElement
    expect(submit.disabled).toBe(false)
    await act(async () => {
      submit.click()
      await Promise.resolve()
    })
    expect(createHomeSkill).toHaveBeenCalledWith({
      name: 'fresh-skill',
      description: 'A brand new skill for testing',
      content: '# Fresh\nDo things.'
    })

    const reopenToggle = container?.querySelector(
      '[data-create-skill-toggle]'
    ) as HTMLButtonElement | null
    act(() => reopenToggle?.click())
    const nameInput2 = container?.querySelector('[data-create-name]') as HTMLInputElement
    act(() => setValue(nameInput2, 'bundled-skill'))
    const warning = container?.querySelector('[data-duplicate-warning]')
    expect(warning).toBeTruthy()
    const blockedSubmit = container?.querySelector(
      '[data-create-submit]'
    ) as HTMLButtonElement | null
    expect(blockedSubmit?.disabled).toBe(true)
  })

  it('bundled: nút Edit hiện rõ DISABLED + tooltip; home: click mở modal — cả 2 luồng click thật', async () => {
    renderPane()
    await settle()
    // Bundled: disabled, không onClick → bấm không mở modal (đúng thiết kế).
    const bundledRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'bundled-skill'
    )
    const bundledEdit = bundledRow?.querySelector('[data-edit-skill]') as HTMLButtonElement
    expect(bundledEdit).toBeTruthy()
    expect(bundledEdit.disabled).toBe(true)
    expect(bundledEdit.getAttribute('data-edit-disabled')).toBe('')
    bundledEdit.click()
    await act(async () => {
      await Promise.resolve()
    })
    expect(document.body.querySelector('[data-skill-editor]')).toBeNull()
    // Home: click thật → readHomeSkill → modal mở (không phải mock state thủ công).
    const homeRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'home-skill'
    )
    const homeEdit = homeRow?.querySelector('[data-edit-skill]') as HTMLButtonElement
    expect(homeEdit.disabled).toBe(false)
    act(() => homeEdit.click())
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(document.body.querySelector('[data-skill-editor]')).toBeTruthy()
    act(() => root?.unmount())
    document.body.querySelector('[data-skill-editor]')?.remove()
  })

  it('readHomeSkill fail → toast lỗi, modal KHÔNG mở (hết nuốt im)', async () => {
    readHomeSkill.mockRejectedValueOnce(new Error('read exploded'))
    renderPane()
    await settle()
    const homeRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'home-skill'
    )
    const edit = homeRow?.querySelector('[data-edit-skill]') as HTMLButtonElement
    await act(async () => {
      edit.click()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(toastError).toHaveBeenCalledWith('read exploded')
    expect(document.body.querySelector('[data-skill-editor]')).toBeNull()
  })

  it('bundled skill không có nút xoá; home skill xoá qua confirm gọi deleteHomeSkill', async () => {
    renderPane()
    await settle()
    const bundledRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'bundled-skill'
    )
    expect(bundledRow?.querySelector('[data-delete-skill]')).toBeNull()
    const homeRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'home-skill'
    )
    const remove = homeRow?.querySelector('[data-delete-skill]') as HTMLButtonElement
    expect(remove).toBeTruthy()
    act(() => remove.click())
    expect(container?.querySelector('[data-skill-delete-confirm]')).toBeTruthy()
    const confirm = container?.querySelector('[data-confirm-delete]') as HTMLButtonElement
    await act(async () => {
      confirm.click()
      await Promise.resolve()
    })
    expect(deleteHomeSkill).toHaveBeenCalledWith({ name: 'home-skill' })
  })

  it('catalog group theo name: skill ở 2 provider root → 1 dòng + badge provider', async () => {
    discover.mockResolvedValueOnce({
      skills: [
        {
          id: 's-a',
          name: 'twin-skill',
          description: 'Same skill',
          sourceKind: 'home',
          sourceLabel: 'Claude home'
        },
        {
          id: 's-b',
          name: 'twin-skill',
          description: 'Same skill',
          sourceKind: 'home',
          sourceLabel: 'ZCode home'
        }
      ]
    })
    renderPane()
    await settle()
    const rows = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).filter(
      (row) => row.getAttribute('data-skill-name') === 'twin-skill'
    )
    expect(rows).toHaveLength(1)
  })

  it('search lọc skill theo tên/description client-side', async () => {
    renderPane()
    await settle()
    const searchInput = container?.querySelector('[data-skill-search]') as HTMLInputElement
    act(() => setValue(searchInput, 'bundled'))
    const text = container?.querySelector('[data-testid="manage-skill-pane"]')?.textContent ?? ''
    expect(text).toContain('bundled-skill')
    expect(text).not.toContain('home-skill')
  })

  it('Edit mở modal (không collapse inline): diff hiện trước save; save gọi IPC + đóng modal', async () => {
    renderPane()
    await settle()
    const homeRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'home-skill'
    )
    const edit = homeRow?.querySelector('[data-edit-skill]') as HTMLButtonElement
    act(() => edit.click())
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    // Radix Dialog portal ra document.body — không nằm trong container.
    const modal = document.body.querySelector('[data-skill-editor]')
    expect(modal).toBeTruthy()
    expect(modal?.querySelector('[data-edit-name]')?.textContent).toContain('home-skill')
    expect(modal?.querySelector('[data-diff-old]')?.textContent).toContain('description: "Old"')
    expect(modal?.querySelector('[data-diff-new]')?.textContent).toContain('name: home-skill')
    const descriptionInput = modal?.querySelector('[data-edit-description]') as HTMLInputElement
    act(() => setValue(descriptionInput, 'Updated description'))
    const save = modal?.querySelector('[data-save-edit]') as HTMLButtonElement
    await act(async () => {
      save.click()
      await Promise.resolve()
    })
    expect(updateHomeSkill).toHaveBeenCalledWith({
      name: 'home-skill',
      description: 'Updated description',
      content: 'Body text'
    })
    expect(document.body.querySelector('[data-skill-editor]')).toBeNull()
  })

  it('Sync per-row: loading state → IPC await → toast + badge refresh', async () => {
    let resolveSync: (value: {
      ok: true
      placements: { provider: string; status: string }[]
    }) => void = () => {}
    syncHomeSkill.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSync = resolve
        })
    )
    renderPane()
    await settle()
    const homeRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'home-skill'
    )
    const sync = homeRow?.querySelector('[data-sync-skill]') as HTMLButtonElement
    expect(sync).toBeTruthy()
    let click: Promise<void>
    act(() => {
      click = Promise.resolve(sync.click())
    })
    await act(async () => {
      await Promise.resolve()
    })
    const syncingRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'home-skill'
    )
    expect(syncingRow?.querySelector('[data-syncing="true"]')).toBeTruthy()
    await act(async () => {
      resolveSync({ ok: true, placements: [{ provider: 'claude', status: 'installed' }] })
      await click
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(syncHomeSkill).toHaveBeenCalledWith({ name: 'home-skill' })
    expect(toastSuccess).toHaveBeenCalled()
    expect(container?.querySelector('[data-syncing="true"]')).toBeNull()
    // Badge refresh sau sync (reload chạy lại providerStatus).
    expect(
      container?.querySelector('[data-provider="claude"][data-provider-state="ready"]')
    ).toBeTruthy()
  })

  it('Sync lỗi IPC → toast đỏ, không nuốt im', async () => {
    syncHomeSkill.mockRejectedValueOnce(new Error('placement exploded'))
    renderPane()
    await settle()
    const sync = container?.querySelector('[data-sync-skill]') as HTMLButtonElement
    await act(async () => {
      sync.click()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(toastError).toHaveBeenCalledWith('placement exploded')
    expect(container?.querySelector('[data-syncing="true"]')).toBeNull()
  })

  it('who-uses hiện roster members link skill', async () => {
    renderPane()
    await settle()
    const homeRow = Array.from(container?.querySelectorAll('[data-skill-name]') ?? []).find(
      (row) => row.getAttribute('data-skill-name') === 'home-skill'
    )
    const who = homeRow?.querySelector('[data-who-uses]') as HTMLButtonElement
    act(() => who.click())
    expect(container?.querySelector('[data-skill-user="scout"]')).toBeTruthy()
  })
})
