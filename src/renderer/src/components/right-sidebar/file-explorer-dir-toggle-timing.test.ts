import { describe, expect, it, vi } from 'vitest'
import {
  createDeferredDirToggleRun,
  resolveDirToggleTiming
} from './file-explorer-dir-toggle-timing'

describe('resolveDirToggleTiming', () => {
  it('defers rename-hotspot single clicks and skips the second click', () => {
    expect(resolveDirToggleTiming({ fromRenameHotspot: true, clickCount: 1 })).toBe('deferred')
    expect(resolveDirToggleTiming({ fromRenameHotspot: true, clickCount: 2 })).toBe('skip')
    expect(resolveDirToggleTiming({ fromRenameHotspot: false, clickCount: 1 })).toBe('immediate')
  })
})

describe('createDeferredDirToggleRun', () => {
  it('collapses the whole compact chain captured at click time', () => {
    const toggleDir = vi.fn()
    const toggleCompactDir = vi.fn()
    const run = createDeferredDirToggleRun({
      compactChainPaths: ['/repo/a', '/repo/a/b', '/repo/a/b/c'],
      dirPath: '/repo/a/b',
      toggleDir,
      toggleCompactDir
    })

    run('wt-1')

    expect(toggleCompactDir).toHaveBeenCalledWith('wt-1', ['/repo/a', '/repo/a/b', '/repo/a/b/c'])
    expect(toggleDir).not.toHaveBeenCalled()
  })

  it('keeps the click-time chain even when the projection re-folds before firing', () => {
    // Simulate the chain growing deeper after the click: the run must still
    // collapse the chain the user actually clicked, not a stale intermediate.
    const toggleDir = vi.fn()
    const toggleCompactDir = vi.fn()
    const run = createDeferredDirToggleRun({
      compactChainPaths: ['/repo/a', '/repo/a/b'],
      dirPath: '/repo/a/b',
      toggleDir,
      toggleCompactDir
    })

    run('wt-1')

    expect(toggleCompactDir).toHaveBeenCalledTimes(1)
    expect(toggleCompactDir.mock.calls[0][1]).not.toContain('/repo/a/b/c')
    expect(toggleDir).not.toHaveBeenCalled()
  })

  it('falls back to a plain toggle for non-compact directories', () => {
    const toggleDir = vi.fn()
    const toggleCompactDir = vi.fn()
    const run = createDeferredDirToggleRun({
      compactChainPaths: undefined,
      dirPath: '/repo/plain',
      toggleDir,
      toggleCompactDir
    })

    run('wt-1')

    expect(toggleDir).toHaveBeenCalledWith('wt-1', '/repo/plain')
    expect(toggleCompactDir).not.toHaveBeenCalled()
  })
})
