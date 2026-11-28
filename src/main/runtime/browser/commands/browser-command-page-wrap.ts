import type {
  BrowserCommandTargetParams,
  RuntimeBrowserCommandHost
} from './browser-command-contracts'
import type { RuntimeBrowserCommandTargets } from './browser-command-targets'
import type { RuntimeBrowserTabQueries } from '../tabs/browser-tab-queries'

type BrowserPageCommand = (
  params: BrowserCommandTargetParams & { index?: number },
  ...rest: unknown[]
) => unknown
function isBrowserPageCommand(value: unknown): value is BrowserPageCommand {
  return typeof value === 'function'
}

/** Commands that carry no page target: page admission neither resolves nor admits one. */
export const PASSIVE_COMMANDS: ReadonlySet<string> = new Set([
  // Page admission waits for the main-frame load, the very load a stop ends.
  'browserStop',
  'browserTabList',
  'browserTabCurrent',
  'browserTabAnnotations',
  'browserTabClose',
  'browserTabCreate',
  'browserOpenUrlOnClient',
  'browserProfileList',
  'browserProfileCreate',
  'browserProfileDelete',
  'browserProfileDetectBrowsers',
  'browserProfileImportFromBrowser',
  'browserProfileClearGoogleCookies',
  'browserProfileClearDefaultCookies',
  // Profile-scoped actions carry no page target; page admission cannot resolve one.
  'browserProfileClearCookies',
  'browserCloseServerPagesOfMissingProfiles'
])

export function wrapBrowserPageCommands(context: {
  commands: object
  host: RuntimeBrowserCommandHost
  targets: RuntimeBrowserCommandTargets
  queries: RuntimeBrowserTabQueries
}): void {
  for (const [name, value] of Object.entries(context.commands)) {
    if (PASSIVE_COMMANDS.has(name)) {
      continue
    }
    if (!isBrowserPageCommand(value)) {
      continue
    }
    const command = value
    Reflect.set(
      context.commands,
      name,
      async (params: BrowserCommandTargetParams & { index?: number }, ...rest: unknown[]) => {
        const answer =
          name === 'browserDialogAccept' ||
          name === 'browserDialogDismiss' ||
          name === 'browserProceedCertificate'
        if (name === 'browserProceedCertificate' && !params.page) {
          return command.call(context.commands, params)
        }
        let target = params
        if (name === 'browserTabSwitch' && !params.page) {
          const listed = await context.queries.browserTabList(params)
          const page = listed.tabs[params.index ?? -1]?.browserPageId
          if (page) {
            target = { ...params, page }
          }
        }
        if (target.page && context.host.getRuntimeBrowserPageRegistry().getPage(target.page)) {
          return command.call(context.commands, target, ...(answer ? [] : rest))
        }
        return context.targets.withPageOperation(
          target,
          (admitted, admitAnswer) =>
            Promise.resolve(
              command.call(
                context.commands,
                { ...target, ...admitted },
                ...(answer ? [admitAnswer] : rest)
              )
            ),
          answer
            ? 'answer'
            : name === 'browserReload' || name === 'browserGoto'
              ? 'recover'
              : 'ordinary'
        )
      }
    )
  }
}
