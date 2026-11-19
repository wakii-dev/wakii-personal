import {
  bootstrapBundledPlugins,
  bundledStableDriftedPlugins,
  type PluginBundledBootstrapResult
} from './plugin-bundled-bootstrap'

type PluginBundledBootstrapRequest = Parameters<typeof bootstrapBundledPlugins>[0]

const EXTRACT_COOLDOWN_MS = 10 * 60_000

export class PluginBundledBootstrapCoordinator {
  private readonly options: PluginBundledBootstrapRequest & {
    isEnabled: () => boolean
    refreshPlugins: () => Promise<void>
    /** Turns on shipped plugins that are content only; anything else waits for review. */
    approveContentPlugins?: (pluginKeys: readonly string[]) => Promise<void>
    bootstrap?: typeof bootstrapBundledPlugins
    driftCheck?: typeof bundledStableDriftedPlugins
    cooldownMs?: number
    now?: () => number
  }
  private pending: Promise<void> = Promise.resolve()
  private ticking = false
  /** Epoch ms of the last extract this coordinator ran; 0 = none yet. */
  private lastExtractAt = 0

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

  /** Periodic entry point: reinstalls only when an installed snapshot drifted from the bundle
   *  (stable content only), rate-limited to one extract per cooldown window. */
  async tick(): Promise<PluginBundledBootstrapResult | null> {
    if (this.ticking) {
      return null
    }
    this.ticking = true
    try {
      if (!this.options.isEnabled()) {
        return null
      }
      const drifted = await (this.options.driftCheck ?? bundledStableDriftedPlugins)({
        root: this.options.root,
        userDataPath: this.options.userDataPath
      })
      if (drifted.length === 0) {
        return null
      }
      const cooldownMs = this.options.cooldownMs ?? EXTRACT_COOLDOWN_MS
      const at = this.options.now?.() ?? Date.now()
      if (this.lastExtractAt > 0 && at - this.lastExtractAt < cooldownMs) {
        console.log(
          `[plugin-host] extract skip — cooldown 10' (last: ${new Date(this.lastExtractAt).toISOString()})`
        )
        return null
      }
      for (const drift of drifted) {
        console.log(
          `[plugin-host] fingerprint đổi ${drift.fromHash ?? 'none'} → ${drift.toHash}: re-extract + restart worker ${drift.pluginKey}`
        )
      }
      const result = await this.request()
      this.lastExtractAt = this.options.now?.() ?? Date.now()
      return result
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
