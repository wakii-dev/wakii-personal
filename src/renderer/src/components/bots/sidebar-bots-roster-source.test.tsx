// @vitest-environment happy-dom

// Acceptance — bug sidebar Bots vs Settings company roster (ảnh #orca 23:3x):
// hai chỗ đọc hai nguồn (bot registry vs kv company.roster.member) → sidebar
// chỉ hiện 1 bot trong khi roster có đủ. Sidebar Bots đọc roster làm nguồn
// sự thật qua useRosterMembers + botsInRoster (filter của SidebarBotsSection).
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emitBotsChangedWindowEvent } from '../../lib/bots-changed-window-event'
import type { Bot } from '../../../../shared/bot-types'

const ROSTER_MEMBERS = [
  { id: 'r1', name: 'forge', role: 'worker', skillIds: [], groupId: null },
  { id: 'r2', name: 'HoiVu', role: 'worker', skillIds: [], groupId: null },
  { id: 'r3', name: 'mason', role: 'worker', skillIds: [], groupId: null },
  { id: 'r4', name: 'scout', role: 'worker', skillIds: [], groupId: null },
  { id: 'r5', name: 'test', role: 'worker', skillIds: [], groupId: null },
  { id: 'r6', name: 'warden', role: 'worker', skillIds: [], groupId: null },
  { id: 'r7', name: 'weaver', role: 'worker', skillIds: [], groupId: null },
  { id: 'r8', name: 'smith', role: 'worker', skillIds: [], groupId: null }
]

const rosterList = vi.fn<() => Promise<{ ok: true; members: typeof ROSTER_MEMBERS }>>(() =>
  Promise.resolve({ ok: true, members: ROSTER_MEMBERS })
)

beforeEach(() => {
  Object.assign(window, { api: { companyHr: { rosterList } } })
})

import { botsInRoster, useRosterMembers } from './use-roster-members'

function bot(name: string): Bot {
  return {
    id: `bot-${name.trim().toLowerCase()}`,
    name,
    hostId: 'local'
  } as unknown as Bot
}

// The section's read: roster members + the same filter applied to the catalog.
function useRosterFilter(bots: readonly Bot[]): Bot[] {
  const members = useRosterMembers()
  return botsInRoster(bots, members)
}

let root: Root | null = null
let container: HTMLDivElement | null = null
let read: readonly Bot[] = []

function Probe({ bots }: { bots: readonly Bot[] }): null {
  read = useRosterFilter(bots)
  return null
}

async function renderProbe(bots: readonly Bot[]): Promise<void> {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root?.render(<Probe bots={bots} />)
  })
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  root = null
  container = null
  rosterList.mockClear()
})

describe('Sidebar Bots đọc company roster làm nguồn sự thật', () => {
  it('bots khớp roster hiện đủ — 6 bots catalog khớp 6 member roster', async () => {
    await renderProbe([
      bot('forge'),
      bot('mason'),
      bot('scout'),
      bot('warden'),
      bot('weaver'),
      bot('smith')
    ])
    expect(read.map((entry) => entry.name).sort()).toEqual([
      'forge',
      'mason',
      'scout',
      'smith',
      'warden',
      'weaver'
    ])
  })

  it('bot ngoài roster không hiện — chỉ bot có member roster được giữ', async () => {
    await renderProbe([bot('test'), bot('ghost')])
    expect(read.map((entry) => entry.name)).toEqual(['test'])
  })

  it('khớp tên trim + lower-case — cùng key roster import dùng', async () => {
    await renderProbe([bot('Forge '), bot('hoivu')])
    expect(read.map((entry) => entry.name).sort()).toEqual(['Forge ', 'hoivu'])
  })

  it('roster IPC fail → fallback registry cũ (sidebar không trống), không crash khi thiếu bridge', async () => {
    rosterList.mockImplementation(() =>
      Promise.resolve({ ok: false } as unknown as { ok: true; members: typeof ROSTER_MEMBERS })
    )
    const probe = [bot('test'), bot('ghost')]
    await renderProbe(probe)
    expect(read.map((entry) => entry.name)).toEqual(['test', 'ghost'])
  })

  it('roster rỗng (ok:true, []) → sidebar rỗng: kv là nguồn sự thật', async () => {
    rosterList.mockImplementation(() => Promise.resolve({ ok: true, members: [] }))
    await renderProbe([bot('test')])
    expect(read).toEqual([])
  })

  it('roster rỗng lúc mount (import startup chưa xong) → đọc lại đến khi có member', async () => {
    vi.useFakeTimers()
    try {
      rosterList
        .mockImplementationOnce(() => Promise.resolve({ ok: true, members: [] }))
        .mockImplementationOnce(() => Promise.resolve({ ok: true, members: ROSTER_MEMBERS }))
      await renderProbe([bot('smith')])
      expect(read).toEqual([])
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })
      expect(read.map((entry) => entry.name)).toEqual(['smith'])
      expect(rosterList).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  // Seed chain lần cài mới: roster kv fill SAU mount cùng đợt bots-changed mà
  // bot tạo phát ra — hook phải đọc lại theo event, không chờ remount/timer.
  it('bots-changed event → đọc lại roster ngay (roster fill sau mount, không remount)', async () => {
    vi.useFakeTimers()
    try {
      rosterList
        .mockImplementationOnce(() => Promise.resolve({ ok: true, members: [] }))
        .mockImplementationOnce(() => Promise.resolve({ ok: true, members: ROSTER_MEMBERS }))
      await renderProbe([bot('smith')])
      expect(read).toEqual([])
      // Event đến TRƯỚC khi timer 2s kịp chạy — cập nhật phải đến từ event.
      await act(async () => {
        emitBotsChangedWindowEvent('local')
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(read.map((entry) => entry.name)).toEqual(['smith'])
      expect(rosterList).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})
