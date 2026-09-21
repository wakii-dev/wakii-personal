// @vitest-environment happy-dom

import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import CommandPalette from './CommandPalette'

// Why: the palette renders Radix + cmdk primitives directly (design B), so the mount
// gating is observed through a lightweight Root stand-in that exposes the open state.
vi.mock('radix-ui', () => ({
  Dialog: {
    Root: ({ children, open }: { children?: ReactNode; open?: boolean }) => (
      <div data-command-dialog={String(Boolean(open))}>{children}</div>
    ),
    Portal: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Overlay: () => <div />,
    Content: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Title: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Description: ({ children }: { children?: ReactNode }) => <div>{children}</div>
  }
}))

vi.mock('cmdk', () => ({
  Command: Object.assign(({ children }: { children?: ReactNode }) => <div>{children}</div>, {
    Root: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
      <input data-command-palette-input="true" {...props} />
    ),
    List: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Empty: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Item: ({ children }: { children?: ReactNode }) => <div>{children}</div>
  })
}))

vi.mock('@/hooks/useModalReturnFocus', () => ({
  useModalReturnFocus: () => ({ captureReturnFocus: vi.fn(), skipReturnFocus: vi.fn() })
}))

vi.mock('@/i18n/i18n', () => ({
  translate: (_key: string, fallback: string) => fallback,
  // Why: localized-catalog reads i18n.language to key its cache; the cmd-j catalog flows through it.
  i18n: { language: 'en' }
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), message: vi.fn() } }))

const initialAppState = useAppStore.getInitialState()
let testContainer: HTMLDivElement
let testRoot: Root

beforeEach(() => {
  testContainer = document.createElement('div')
  document.body.appendChild(testContainer)
  testRoot = createRoot(testContainer)
})

afterEach(() => {
  act(() => {
    useAppStore.setState(initialAppState, true)
  })
  act(() => {
    testRoot.unmount()
  })
  testContainer.remove()
})

describe('CommandPalette mount gating', () => {
  it('renders nothing while the modal slot is closed', async () => {
    await act(async () => {
      testRoot.render(<CommandPalette />)
    })
    expect(document.querySelector('[data-command-dialog]')).toBeNull()
  })

  it('renders the palette while command-palette owns the modal slot', async () => {
    await act(async () => {
      testRoot.render(<CommandPalette />)
    })
    await act(async () => {
      useAppStore.getState().openModal('command-palette')
    })
    expect(document.querySelector('[data-command-dialog="true"]')).not.toBeNull()
  })

  it('lingers through the close animation before unmounting', async () => {
    vi.useFakeTimers()
    try {
      await act(async () => {
        testRoot.render(<CommandPalette />)
      })
      await act(async () => {
        useAppStore.getState().openModal('command-palette')
      })
      await act(async () => {
        useAppStore.getState().closeModal()
      })
      // Still mounted (dialog present but closed) during the linger window.
      expect(document.querySelector('[data-command-dialog="false"]')).not.toBeNull()
      await act(async () => {
        vi.advanceTimersByTime(400)
      })
      expect(document.querySelector('[data-command-dialog]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
