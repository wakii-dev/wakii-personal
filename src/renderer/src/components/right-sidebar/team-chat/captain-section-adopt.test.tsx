// @vitest-environment happy-dom

// Bug 18/11 — bấm 🤝 Adopt xong im ru (không feedback). Section Captain phải
// hiện inline note "đã ghi lệnh adopt, chờ ACK" sau khi IPC ghi slot xong.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { CaptainSection } from './settings-sections-rows'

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

function render(onCmd: Mock) {
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
  act(() => {
    root?.render(<CaptainSection captain={null} state={null} onCmd={onCmd} />)
  })
}

describe('CaptainSection adopt feedback (bug 18/11)', () => {
  it('bấm 🤝 Adopt → IPC resolve → note "đã ghi lệnh adopt, chờ ACK"', async () => {
    const onCmd: Mock = vi.fn()
    onCmd.mockResolvedValue({ ok: true })
    render(onCmd)
    const input = container?.querySelector(
      '[data-testid="settings-captain-pane"]'
    ) as HTMLInputElement
    await act(async () => {
      fireEvent.change(input, { target: { value: 'term_abc1' } })
    })
    await act(async () => {
      fireEvent.click(container!.querySelector('[data-testid="settings-captain-adopt"]')!)
    })
    const note = container?.querySelector('[data-testid="settings-captain-note"]')
    expect(note?.textContent).toContain('đã ghi lệnh adopt, chờ ACK')
    expect(onCmd).toHaveBeenCalledWith('adopt', 'term_abc1')
  })

  it('IPC reject → note ⚠ thất bại (không im ru)', async () => {
    const onCmd: Mock = vi.fn()
    onCmd.mockRejectedValue(new Error('bridge down'))
    render(onCmd)
    const input = container?.querySelector(
      '[data-testid="settings-captain-pane"]'
    ) as HTMLInputElement
    await act(async () => {
      fireEvent.change(input, { target: { value: 'term_abc1' } })
    })
    await act(async () => {
      fireEvent.click(container!.querySelector('[data-testid="settings-captain-adopt"]')!)
    })
    expect(
      container?.querySelector('[data-testid="settings-captain-note"]')?.textContent
    ).toContain('thất bại')
  })
})
