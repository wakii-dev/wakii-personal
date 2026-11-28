import { BrowserWindow, app } from 'electron'
import { PluginInstallStatsService } from '../../plugins/catalog/plugin-install-stats-service'
import type { PluginBundledBootstrapResult } from '../../plugins/bootstrap/plugin-bundled-bootstrap'

export const logBundledBootstrapResult = (result: PluginBundledBootstrapResult | null): void => {
  for (const failure of result?.errors ?? []) {
    console.warn(`[plugins] failed to publish bundled ${failure.pluginKey}:`, failure.error)
  }
}

/** The install-stats service and its window broadcast: packaged runs alone may fetch, and every
 *  window hears install counts as they change. */
export function startPluginInstallStatsBroadcast(
  pluginsDataDir: string,
  pluginSystemEnabled: () => boolean
): PluginInstallStatsService {
  const service = new PluginInstallStatsService({
    pluginsDataDir,
    // Why packaged only (like the safety list): dev and e2e runs must not reach the network unasked.
    isFetchAllowed: () =>
      pluginSystemEnabled() && (app.isPackaged || process.env.ORCA_PLUGIN_INSTALL_STATS === '1')
  })
  service.onChanged(() => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send('plugins:installCountsChanged')
      }
    }
  })
  return service
}
