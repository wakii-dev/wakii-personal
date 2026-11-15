import {
  bootstrapBundledPlugins,
  bundledDriftedPlugins,
  type PluginBundledBootstrapResult
} from './plugin-bundled-bootstrap'

type PluginBundledBootstrapRequest = Parameters<typeof bootstrapBundledPlugins>[0]

export class PluginBundledBootstrapCoordinator {
  private readonly options: PluginBundledBootstrapRequest & {
    isEnabled: () => boolean
    refreshPlugins: () => Promise<void>
    /** Turns on shipped plugins that are content only; anything else waits for review. */
    approveContentPlugins?: (pluginKeys: readonly string[]) => Promise<void>
    bootstrap?: typeof bootstrapBundledPlugins
    driftCheck?: typeof bundledDriftedPlugins
  }
  private pending: Promise<void> = Promise.resolve()
  private ticking = false

  constructor(options: PluginBundledBootstrapCoordinator['options']) {
    this.options = options
  }

  request(): Promise<PluginBundledBootstrapResult | null> {
    const run = this.pending.then(() => this.runOnce())
    // Preserve overlapping startup/toggle request order even after resource-read failure.
    this.pending = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  /** Periodic entry point: reinstalls only when an installed snapshot drifted from the bundle. */
  async tick(): Promise<PluginBundledBootstrapResult | null> {
    if (this.ticking) {
      return null
    }
    this.ticking = true
    try {
      if (!this.options.isEnabled()) {
        return null
      }
      const drifted = await (this.options.driftCheck ?? bundledDriftedPlugins)({
        root: this.options.root,
        userDataPath: this.options.userDataPath
      })
      if (drifted.length === 0) {
        return null
      }
      for (const drift of drifted) {
        console.log(
          `[plugin-host] fingerprint đổi ${drift.fromHash ?? 'none'} → ${drift.toHash}: re-extract + restart worker ${drift.pluginKey}`
        )
      }
      return await this.request()
    } finally {
      this.ticking = false
    }
  }

  private async runOnce(): Promise<PluginBundledBootstrapResult | null> {
    if (!this.options.isEnabled()) {
      return null
    }
    const result = await (this.options.bootstrap ?? bootstrapBundledPlugins)({
      root: this.options.root,
      userDataPath: this.options.userDataPath,
      hostVersion: this.options.hostVersion,
      ...(this.options.blockedPluginReason
        ? { blockedPluginReason: this.options.blockedPluginReason }
        : {}),
      ...(this.options.beforeRetire ? { beforeRetire: this.options.beforeRetire } : {}),
      ...(this.options.afterRetire ? { afterRetire: this.options.afterRetire } : {})
    })
    if (result.installed.length > 0 || result.retired.length > 0) {
      await this.options.refreshPlugins()
    }
    await this.options.approveContentPlugins?.([...result.installed, ...result.unchanged])
    return result
  }
}
