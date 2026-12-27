// First-run kit deploy từ bundle app (audit fresh-machine 05/12 fix #1).
// Plugin wakii.team-chat đã retire — máy trắng không còn đường installKit nào.
// Main spawn CLI kit-first-run.mjs (shipped qua extraResources team-chat-kit)
// qua ELECTRON_RUN_AS_NODE (pattern plugin-host-process.ts:77, KHÔNG resurrect
// plugin host). Fire-and-forget: không chặn startup, app mở dù install lỗi.
// Zero-leak: mọi ghi ~/.claude đi qua installKit vốn có — wrapper không tự ghi.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const KIT_FIRST_RUN_TIMEOUT_MS = 120_000

// Bundle root candidates: packaged = <resourcesPath>/team-chat-kit/kit;
// dev (electron-vite, resourcesPath trỏ dist Electron) = <appPath>/config/team-chat-kit/kit.
export function resolveKitBundleRoot(resourcesPath: string, appPath: string): string | null {
  const candidates = [
    resourcesPath ? join(resourcesPath, 'team-chat-kit', 'kit') : '',
    appPath ? join(appPath, 'config', 'team-chat-kit', 'kit') : ''
  ].filter(Boolean)
  for (const kitRoot of candidates) {
    if (existsSync(join(kitRoot, 'kit.json'))) {
      return kitRoot
    }
  }
  return null
}

export type FirstRunKitOptions = {
  resourcesPath?: string
  appPath?: string
  log?: (message: string) => void
  warn?: (message: string) => void
  spawn?: typeof execFile
}

export function ensureFirstRunKitInstalled(options: FirstRunKitOptions = {}): void {
  const log = options.log ?? ((m: string) => console.log(`[team-chat-kit] ${m}`))
  const warn = options.warn ?? ((m: string) => console.warn(`[team-chat-kit] ${m}`))
  try {
    const kitRoot = resolveKitBundleRoot(
      options.resourcesPath ?? process.resourcesPath,
      options.appPath ?? ''
    )
    if (!kitRoot) {
      log('first-run skip — không tìm thấy team-chat-kit/kit.json trong bundle/dev repo')
      return
    }
    const cliPath = join(kitRoot, '..', 'lib', 'kit-first-run.mjs')
    const execFileFn = options.spawn ?? execFile
    execFileFn(
      process.execPath,
      [cliPath, kitRoot],
      {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        timeout: KIT_FIRST_RUN_TIMEOUT_MS
      },
      (error, stdout) => {
        if (error) {
          warn(
            `first-run install lỗi (app vẫn mở) — ${error.message}${stdout ? ` | ${stdout.trim()}` : ''}`
          )
          return
        }
        const last = stdout.trim().split('\n').pop()
        if (last) {
          log(last)
        }
      }
    )
  } catch (e) {
    warn(`first-run skip — ${e instanceof Error ? e.message : String(e)}`)
  }
}
