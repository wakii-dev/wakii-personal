// @vitest-environment happy-dom

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Virtualizer } from '@tanstack/react-virtual'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import type { OpenFile } from '@/store/slices/editor'
import { createFileExplorerRowProjection } from './file-explorer-row-projection'
import type { FileExplorerRowProjection } from './file-explorer-row-projection'
import {
  EXPLORER_AUTO_REVEAL_DEBOUNCE_MS,
  useFileExplorerAutoReveal
} from './useFileExplorerAutoReveal'

const initialAppState = useAppStore.getInitialState()

function editFile(filePath: string, worktreeId: string): OpenFile {
  return {
    id: filePath,
    filePath,
    relativePath: filePath.slice(1),
    worktreeId,
    language: 'typescript',
    isDirty: false,
    mode: 'edit'
  }
}

function projectionWithPaths(paths: string[]): FileExplorerRowProjection {
  return createFileExplorerRowProjection(
    paths.map((path) => ({
      name: path.slice(1),
      path,
      relativePath: path.slice(1),
      isDirectory: false,
      depth: 0
    }))
  )
}

describe('useFileExplorerAutoReveal debounce + setting (SC2)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useAppStore.setState(initialAppState, true)
  })

  afterEach(() => {
    cleanup()
    useAppStore.setState(initialAppState, true)
    vi.useRealTimers()
  })

  function renderRevealScenario(openFiles: OpenFile[], visiblePaths: string[]) {
    const setSelectedPath = vi.fn()
    const setFlashingPath = vi.fn()
    const virtualizer = {
      scrollToIndex: vi.fn()
    } as unknown as Virtualizer<HTMLDivElement, Element>
    const props = {
      activeFileId: openFiles[0]?.id ?? null,
      activeWorktreeId: openFiles[0]?.worktreeId ?? null,
      worktreePath: `/${(openFiles[0]?.id ?? '/x/y.ts').split('/')[1]}`,
      openFiles,
      rowProjection: projectionWithPaths(visiblePaths)
    }
    const hook = renderHook(
      (next: typeof props) =>
        useFileExplorerAutoReveal({
          activeFileId: next.activeFileId,
          activeWorktreeId: next.activeWorktreeId,
          worktreePath: next.worktreePath,
          pendingExplorerReveal: null,
          openFiles: next.openFiles,
          rowProjection: next.rowProjection,
          setSelectedPath,
          setFlashingPath,
          flashTimeoutRef: { current: null },
          virtualizer
        }),
      { initialProps: props }
    )
    return { hook, props, setSelectedPath, setFlashingPath }
  }

  function settle(ms: number): void {
    act(() => {
      vi.advanceTimersByTime(ms)
    })
  }

  it('coalesces rapid tab switches into one reveal of the last file', () => {
    const openFiles = [
      editFile('/repo/a.ts', 'wt-1'),
      editFile('/repo/b.ts', 'wt-1'),
      editFile('/repo/c.ts', 'wt-1')
    ]
    const { hook, props, setSelectedPath, setFlashingPath } = renderRevealScenario(openFiles, [
      '/repo/a.ts',
      '/repo/b.ts',
      '/repo/c.ts'
    ])

    settle(50)
    hook.rerender({ ...props, activeFileId: '/repo/b.ts' })
    settle(50)
    hook.rerender({ ...props, activeFileId: '/repo/c.ts' })
    settle(EXPLORER_AUTO_REVEAL_DEBOUNCE_MS)

    expect(setSelectedPath).toHaveBeenCalledTimes(1)
    expect(setSelectedPath).toHaveBeenCalledWith('/repo/c.ts')
    expect(setFlashingPath).toHaveBeenCalledWith('/repo/c.ts')
  })

  it('reveals nothing for the previous worktree after 5 consecutive worktree switches', () => {
    const openFiles = [
      editFile('/repo-a/old.ts', 'wt-a'),
      editFile('/repo-b/one.ts', 'wt-b'),
      editFile('/repo-c/two.ts', 'wt-c'),
      editFile('/repo-d/three.ts', 'wt-d'),
      editFile('/repo-e/four.ts', 'wt-e'),
      editFile('/repo-f/five.ts', 'wt-f')
    ]
    const { hook, props, setSelectedPath } = renderRevealScenario(
      openFiles,
      openFiles.map((file) => file.id)
    )

    settle(50)
    const switches: [string, string][] = [
      ['/repo-b/one.ts', 'wt-b'],
      ['/repo-c/two.ts', 'wt-c'],
      ['/repo-d/three.ts', 'wt-d'],
      ['/repo-e/four.ts', 'wt-e'],
      ['/repo-f/five.ts', 'wt-f']
    ]
    for (const [activeFileId, activeWorktreeId] of switches) {
      hook.rerender({ ...props, activeFileId, activeWorktreeId })
      settle(20)
    }
    settle(EXPLORER_AUTO_REVEAL_DEBOUNCE_MS + 50)

    const revealedPaths = setSelectedPath.mock.calls.map((call) => call[0])
    expect(revealedPaths).toEqual(['/repo-f/five.ts'])
  })

  it('does not reveal when the explorerAutoReveal setting is off', () => {
    useAppStore.setState({ settings: { explorerAutoReveal: false } as AppState['settings'] })
    const { setSelectedPath, setFlashingPath } = renderRevealScenario(
      [editFile('/repo/a.ts', 'wt-1')],
      ['/repo/a.ts']
    )

    settle(EXPLORER_AUTO_REVEAL_DEBOUNCE_MS + 50)

    expect(setSelectedPath).not.toHaveBeenCalled()
    expect(setFlashingPath).not.toHaveBeenCalled()
  })

  it('reveals when the setting is absent (default on)', () => {
    const { setSelectedPath } = renderRevealScenario(
      [editFile('/repo/a.ts', 'wt-1')],
      ['/repo/a.ts']
    )

    settle(EXPLORER_AUTO_REVEAL_DEBOUNCE_MS + 50)

    expect(setSelectedPath).toHaveBeenCalledWith('/repo/a.ts')
  })
})
