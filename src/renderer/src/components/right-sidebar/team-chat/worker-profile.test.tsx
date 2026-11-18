// @vitest-environment happy-dom

// HOI-69 — popup profile worker khi click tên (room-status chip): render 4
// số liệu từ IPC getWorkerProfile; preload cũ chưa có channel → khung + '—'
// (không nổ); nút đóng gọi onClose.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkerProfilePopup } from './worker-profile'

let container: HTMLDivElement | null = null
let root: Root | null = null
const getWorkerProfile = vi.fn()
const onClose = vi.fn()

const count = (sel: string): number => container?.querySelectorAll(sel).length ?? 0
const text = (sel: string): string => container?.querySelector(sel)?.textContent ?? ''

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'))
  onClose.mockClear()
  getWorkerProfile.mockReset()
  vi.stubGlobal('window', {
    ...window,
    api: { teamChat: { getWorkerProfile } }
  })
})

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  container = null
  vi.unstubAllGlobals()
})

async function renderPopup(props?: { profile?: unknown; noApi?: boolean }): Promise<void> {
  if (props?.noApi) {
    vi.stubGlobal('window', { ...window, api: { teamChat: {} } })
  } else {
    getWorkerProfile.mockResolvedValue(
      props?.profile ?? {
        done: 4,
        passRate: 0.75,
        avgTicketMinutes: 22.5,
        violations: { stuck: 1, selfCommit: 2, missedAck: 0 }
      }
    )
  }
  await act(async () => {
    root = createRoot(container!)
    root.render(<WorkerProfilePopup room="orca" name="weaver" onClose={onClose} />)
  })
}

describe('WorkerProfilePopup (HOI-69) — 4 số liệu hiệu suất', () => {
  it('render đủ 4 số liệu từ DB thật (IPC)', async () => {
    await renderPopup()
    expect(getWorkerProfile).toHaveBeenCalledWith({ room: 'orca', name: 'weaver' })
    expect(count('[data-testid="worker-profile-popup"]')).toBe(1)
    expect(text('[data-testid="worker-profile-done"]')).toContain('4')
    expect(text('[data-testid="worker-profile-passrate"]')).toContain('75%')
    expect(text('[data-testid="worker-profile-avg"]')).toContain('22.5')
    expect(text('[data-testid="worker-profile-violations"]')).toContain('commit 2')
    expect(text('[data-testid="worker-profile-violations"]')).toContain('STUCK 1')
  })

  it('preload cũ không có channel → khung render với —, không nổ', async () => {
    await renderPopup({ noApi: true })
    expect(count('[data-testid="worker-profile-popup"]')).toBe(1)
    expect(text('[data-testid="worker-profile-passrate"]')).toContain('—')
  })

  it('nút đóng gọi onClose', async () => {
    await renderPopup()
    const btn = container?.querySelector<HTMLButtonElement>('[aria-label="Đóng profile"]')
    await act(async () => {
      btn?.click()
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
