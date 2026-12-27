import { describe, expect, it } from 'vitest'
import {
  resolveWindowShortcutAction,
  type WindowShortcutInput
} from './keybindings/window-shortcut-policy'
import type { KeybindingMatchOptions } from './keybindings/types'

describe('command palette terminal yield (SF-1)', () => {
  const chord: WindowShortcutInput = { code: 'KeyP', key: 'P', meta: true, shift: true }
  const appContext: KeybindingMatchOptions = { context: 'app' }

  it('opens the palette from app focus under either policy', () => {
    expect(
      resolveWindowShortcutAction(chord, 'darwin', undefined, {
        ...appContext,
        terminalShortcutPolicy: 'orca-first'
      })
    ).toEqual({ type: 'toggleCommandPalette' })
    expect(
      resolveWindowShortcutAction(chord, 'darwin', undefined, {
        ...appContext,
        terminalShortcutPolicy: 'terminal-first'
      })
    ).toEqual({ type: 'toggleCommandPalette' })
  })

  it('never resolves when a terminal owns focus — the chord reaches the PTY', () => {
    for (const terminalShortcutPolicy of ['orca-first', 'terminal-first'] as const) {
      expect(
        resolveWindowShortcutAction(chord, 'darwin', undefined, {
          context: 'terminal',
          terminalShortcutPolicy
        })
      ).toBeNull()
    }
  })
})
