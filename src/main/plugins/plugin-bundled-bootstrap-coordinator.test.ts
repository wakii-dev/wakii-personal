import { describe, expect, it, vi } from 'vitest'
import type { PluginBundledBootstrapResult } from './plugin-bundled-bootstrap'
import { PluginBundledBootstrapCoordinator } from './plugin-bundled-bootstrap-coordinator'

const unchanged: PluginBundledBootstrapResult = {
  installed: [],
  unchanged: ['stablyai.orca-theme'],
  retired: [],
  errors: []
}

describe('PluginBundledBootstrapCoordinator', () => {
  it('serializes overlapping startup and feature-toggle requests', async () => {
    let active = 0
    let maximumActive = 0
    let releaseFirst: (() => void) | undefined
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const bootstrap = vi.fn(async (): Promise<PluginBundledBootstrapResult> => {
      active += 1
      maximumActive = Math.max(maximumActive, active)
      if (bootstrap.mock.calls.length === 1) {
        await firstGate
      }
      active -= 1
      return unchanged
    })
    const coordinator = new PluginBundledBootstrapCoordinator({
      root: 'resources',
      userDataPath: 'user-data',
      hostVersion: '1.4.0',
      isEnabled: () => true,
      refreshPlugins: vi.fn().mockResolvedValue(undefined),
      bootstrap
    })

    const first = coordinator.request()
    const second = coordinator.request()
    await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(1))
    releaseFirst?.()
    await Promise.all([first, second])

    expect(bootstrap).toHaveBeenCalledTimes(2)
    expect(maximumActive).toBe(1)
  })

  describe('tick (periodic drift check)', () => {
    const makeCoordinator = (
      bootstrapResult: PluginBundledBootstrapResult = unchanged,
      overrides: Partial<ConstructorParameters<typeof PluginBundledBootstrapCoordinator>[0]> = {}
    ) => {
      const bootstrap = vi.fn(async (): Promise<PluginBundledBootstrapResult> => bootstrapResult)
      const coordinator = new PluginBundledBootstrapCoordinator({
        root: 'resources',
        userDataPath: 'user-data',
        hostVersion: '1.4.0',
        isEnabled: () => true,
        refreshPlugins: vi.fn().mockResolvedValue(undefined),
        bootstrap,
        driftCheck: vi.fn().mockResolvedValue([]),
        ...overrides
      })
      return { coordinator, bootstrap }
    }

    it('reinstalls when the installed snapshot drifted from the bundle', async () => {
      const installed: PluginBundledBootstrapResult = {
        installed: ['stablyai.orca-theme'],
        unchanged: [],
        retired: [],
        errors: []
      }
      const refreshPlugins = vi.fn().mockResolvedValue(undefined)
      const { coordinator, bootstrap } = makeCoordinator(installed, {
        driftCheck: vi.fn().mockResolvedValue(['stablyai.orca-theme']),
        refreshPlugins
      })

      const result = await coordinator.tick()

      expect(bootstrap).toHaveBeenCalledTimes(1)
      expect(result).toEqual(installed)
      expect(refreshPlugins).toHaveBeenCalledTimes(1)
    })

    it('does not reinstall when snapshots match the bundle', async () => {
      const { coordinator, bootstrap } = makeCoordinator(unchanged, {
        driftCheck: vi.fn().mockResolvedValue([])
      })

      expect(await coordinator.tick()).toBeNull()
      expect(bootstrap).not.toHaveBeenCalled()
    })

    it('does not run twice while a tick is in flight', async () => {
      let releaseDrift: (() => void) | undefined
      const driftGate = new Promise<string[]>((resolve) => {
        releaseDrift = () => resolve(['stablyai.orca-theme'])
      })
      const bootstrap = vi.fn(async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        return unchanged
      })
      const coordinator = new PluginBundledBootstrapCoordinator({
        root: 'resources',
        userDataPath: 'user-data',
        hostVersion: '1.4.0',
        isEnabled: () => true,
        refreshPlugins: vi.fn().mockResolvedValue(undefined),
        bootstrap,
        driftCheck: vi.fn().mockReturnValue(driftGate)
      })

      const first = coordinator.tick()
      const second = coordinator.tick()
      releaseDrift?.()
      expect(await second).toBeNull()
      expect(await first).toEqual(unchanged)
      expect(bootstrap).toHaveBeenCalledTimes(1)

      // Why: the in-flight guard must be temporary, not latch the tick shut forever.
      await coordinator.tick()
      expect(bootstrap).toHaveBeenCalledTimes(2)
    })

    it('is inert when the plugin system is disabled', async () => {
      const driftCheck = vi.fn().mockResolvedValue(['stablyai.orca-theme'])
      const { coordinator, bootstrap } = makeCoordinator(unchanged, {
        isEnabled: () => false,
        driftCheck
      })

      expect(await coordinator.tick()).toBeNull()
      expect(driftCheck).not.toHaveBeenCalled()
      expect(bootstrap).not.toHaveBeenCalled()
    })
  })
})
