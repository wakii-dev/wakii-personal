// @vitest-environment happy-dom

// HOI-74 — BotSeatSection: render ghế từ bots.seat.list, drop chip bot vào ghế
// = bots.seat.assign (re-drop = re-assign), drop vào ghế mới theo input seatId
// (slug validation, invalid → error + KHÔNG gọi assign).
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BotSeatSection } from './bot-seat-section'

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }))
vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({ callRuntimeRpc: rpcMock }))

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

beforeEach(() => {
  rpcMock.mockReset()
  rpcMock.mockImplementation(async (_target: unknown, method: string) => {
    if (method === 'bots.seat.list') {
      return { seats: [{ seatId: 'smith', botId: 'uid-smith', botName: 'smith' }] }
    }
    return { room: 'orca', seatId: 'x', botId: 'y' }
  })
})

const BOTS = [
  { id: 'uid-smith', name: 'smith' },
  { id: 'uid-mason', name: 'mason' }
]

function render(room = 'orca'): void {
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
  act(() => {
    root?.render(<BotSeatSection room={room} bots={BOTS} />)
  })
}

function dropAt(testId: string, botId: string): void {
  const row = container!.querySelector(`[data-testid="${testId}"]`)!
  act(() => {
    fireEvent.drop(row, {
      dataTransfer: { getData: () => botId, preventDefault: () => {} }
    })
  })
}

const callsOf = (method: string): unknown[][] =>
  rpcMock.mock.calls.filter((c: unknown[]) => c[1] === method)

describe('BotSeatSection', () => {
  it('render ghế từ bots.seat.list + chip bot khả dụng', async () => {
    render()
    await act(async () => {})
    expect(callsOf('bots.seat.list').length).toBe(1)
    expect(callsOf('bots.seat.list')[0][2]).toEqual({ room: 'orca' })
    expect(container!.querySelector('[data-testid="settings-bot-seat-smith"]')).not.toBeNull()
    expect(container!.textContent).toContain('smith → smith')
    expect(container!.querySelector('[data-testid="settings-bot-chip-uid-mason"]')).not.toBeNull()
  })

  it('drop chip bot vào ghế → bots.seat.assign + reload danh sách', async () => {
    render()
    await act(async () => {})
    dropAt('settings-bot-seat-smith', 'uid-mason')
    await act(async () => {})
    const assigns = callsOf('bots.seat.assign')
    expect(assigns.length).toBe(1)
    expect(assigns[0][2]).toEqual({ room: 'orca', seatId: 'smith', botId: 'uid-mason' })
    // reload sau assign: 2 lần list (lúc mount + sau assign)
    expect(callsOf('bots.seat.list').length).toBe(2)
  })

  it('drop vào ghế mới với seatId hợp lệ → assign theo input + xoá input', async () => {
    render()
    await act(async () => {})
    const input = container!.querySelector(
      '[data-testid="settings-bot-seat-new-input"]'
    ) as HTMLInputElement
    act(() => {
      fireEvent.change(input, { target: { value: 'forge' } })
    })
    dropAt('settings-bot-seat-new', 'uid-forge')
    await act(async () => {})
    const assigns = callsOf('bots.seat.assign')
    expect(assigns.length).toBe(1)
    expect(assigns[0][2]).toEqual({ room: 'orca', seatId: 'forge', botId: 'uid-forge' })
    expect(
      (container!.querySelector('[data-testid="settings-bot-seat-new-input"]') as HTMLInputElement)
        .value
    ).toBe('')
  })

  it('seatId không khớp slug → hiện lỗi, KHÔNG gọi assign', async () => {
    render()
    await act(async () => {})
    const input = container!.querySelector(
      '[data-testid="settings-bot-seat-new-input"]'
    ) as HTMLInputElement
    act(() => {
      fireEvent.change(input, { target: { value: 'bad seat.dot' } })
    })
    dropAt('settings-bot-seat-new', 'uid-smith')
    await act(async () => {})
    expect(callsOf('bots.seat.assign').length).toBe(0)
    expect(
      container!.querySelector('[data-testid="settings-bot-seats-error"]')?.textContent
    ).toMatch(/a-z 0-9/)
  })

  it('RPC assign reject → hiện lỗi trong span error, không crash', async () => {
    render()
    await act(async () => {})
    rpcMock.mockImplementation(async (_t: unknown, method: string) => {
      if (method === 'bots.seat.assign') {
        throw new Error('seat write failed: orca/smith')
      }
      return { seats: [] }
    })
    dropAt('settings-bot-seat-smith', 'uid-mason')
    await act(async () => {})
    expect(
      container!.querySelector('[data-testid="settings-bot-seats-error"]')?.textContent
    ).toContain('seat write failed')
  })

  it('drop thiếu botId (getData rỗng) → KHÔNG gọi assign', async () => {
    render()
    await act(async () => {})
    const row = container!.querySelector('[data-testid="settings-bot-seat-smith"]')!
    act(() => {
      fireEvent.drop(row, { dataTransfer: { getData: () => '', preventDefault: () => {} } })
    })
    await act(async () => {})
    expect(callsOf('bots.seat.assign').length).toBe(0)
  })
})
