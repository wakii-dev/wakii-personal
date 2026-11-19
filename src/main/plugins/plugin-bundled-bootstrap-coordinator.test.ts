import { describe, expect, it, vi } from 'vitest'
import type { PluginBundledBootstrapResult, PluginBundledDrift } from './bootstrap/plugin-bundled-bootstrap'
import { PluginBundledBootstrapCoordinator } from './bootstrap/plugin-bundled-bootstrap-coordinator'

const unchanged: PluginBundledBootstrapResult = {
  installed: [],
  unchanged: ['stablyai.orca-theme'],
  retired: [],
  errors: []
}

const driftedTheme: PluginBundledDrift = {
  pluginKey: 'stablyai.orca-theme',
  fromHash: 'a'.repeat(64),
  toHash: 'b'.repeat(64)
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
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const { coordinator, bootstrap } = makeCoordinator(installed, {
        driftCheck: vi.fn().mockResolvedValue([driftedTheme]),
        refreshPlugins
      })

      const result = await coordinator.tick()

      expect(bootstrap).toHaveBeenCalledTimes(1)
      expect(result).toEqual(installed)
      expect(refreshPlugins).toHaveBeenCalledTimes(1)
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('[plugin-host] fingerprint đổi')
      )
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining(`fingerprint đổi ${'a'.repeat(64)} → ${'b'.repeat(64)}: re-extract + restart worker stablyai.orca-theme`)
      )
      logSpy.mockRestore()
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
      const driftGate = new Promise<PluginBundledDrift[]>((resolve) => {
        releaseDrift = () => resolve([driftedTheme])
      })
      const bootstrap = vi.fn(async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        return unchanged
      })
      let clock = 1_000
      const coordinator = new PluginBundledBootstrapCoordinator({
        root: 'resources',
        userDataPath: 'user-data',
        hostVersion: '1.4.0',
        isEnabled: () => true,
        refreshPlugins: vi.fn().mockResolvedValue(undefined),
        bootstrap,
        driftCheck: vi.fn().mockReturnValue(driftGate),
        now: () => clock
      })

      const first = coordinator.tick()
      const second = coordinator.tick()
      releaseDrift?.()
      expect(await second).toBeNull()
      expect(await first).toEqual(unchanged)
      expect(bootstrap).toHaveBeenCalledTimes(1)

      // Why: the in-flight guard must be temporary, not latch the tick shut forever.
      clock += 11 * 60_000
      await coordinator.tick()
      expect(bootstrap).toHaveBeenCalledTimes(2)
    })

    it('skips a second extract within the 10-minute cooldown and logs the skip', async () => {
      const installedResult: PluginBundledBootstrapResult = {
        installed: ['stablyai.orca-theme'],
        unchanged: [],
        retired: [],
        errors: []
      }
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      let clock = 1_000
      const { coordinator, bootstrap } = makeCoordinator(installedResult, {
        driftCheck: vi.fn().mockResolvedValue([driftedTheme]),
        now: () => clock
      })

      expect(await coordinator.tick()).toEqual(installedResult)
      clock += 5 * 60_000
      expect(await coordinator.tick()).toBeNull()
      expect(bootstrap).toHaveBeenCalledTimes(1)
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining("[plugin-host] extract skip — cooldown 10' (last: ")
      )
      logSpy.mockRestore()
    })

    it('extracts the pending change on the first tick after the cooldown expires', async () => {
      const installedResult: PluginBundledBootstrapResult = {
        installed: ['stablyai.orca-theme'],
        unchanged: [],
        retired: [],
        errors: []
      }
      let clock = 1_000
      const { coordinator, bootstrap } = makeCoordinator(installedResult, {
        driftCheck: vi.fn().mockResolvedValue([driftedTheme]),
        now: () => clock
      })

      await coordinator.tick()
      clock += 11 * 60_000
      await coordinator.tick()
      expect(bootstrap).toHaveBeenCalledTimes(2)
    })

    it('is inert when the plugin system is disabled', async () => {
      const driftCheck = vi.fn().mockResolvedValue([driftedTheme])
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
