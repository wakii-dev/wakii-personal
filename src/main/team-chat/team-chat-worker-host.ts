// HOI-59 SF-3 — main-process host for the builtin team-chat worker thread.
// Serves the worker's storage bridge requests from the SAME plugin storage
// store the plugin host serves (PluginKvStore on storage.json), so panel.html
// keeps reading the slot contract unchanged. Relays desktop notifications
// (SF-3 `notify` outbound) via the runtime desktop surface. Structure mirrors
// SF-1 (autonomy/hoi59-readctx); SF-3 adds the notify branch. Enabled only
// when ORCA_TEAM_CHAT_BUILTIN=1: the plugin still runs its own consumers
// until the SF-3 flip skips them under the same env.
import { spawnWorkerThread } from '../worker-threads/worker-thread-spawn'
import { currentWorkerEntryLayout, resolveWorkerThreadEntryPath } from '../worker-threads/worker-thread-entry-path'
import { getPluginsDataDir } from '../plugins/plugin-discovery'
import { PluginKvStore } from '../plugins/plugin-storage-store'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'
import { getRuntimeDesktopSurface } from '../runtime/construction/runtime-desktop-surface'
import { TEAM_CHAT_PLUGIN_ID } from './team-chat-protocol'
import type {
  TeamChatStorageRequest,
  TeamChatStorageResponse,
  TeamChatWorkerOutboundMessage
} from './team-chat-protocol'

export const TEAM_CHAT_BUILTIN_ENV = 'ORCA_TEAM_CHAT_BUILTIN'

export type TeamChatWorkerHostOptions = {
  userDataPath: string
  onTailChanged?: () => void
}

export function isTeamChatBuiltinEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[TEAM_CHAT_BUILTIN_ENV] === '1'
}

/** Singleton start for registerCoreHandlers — keeps one worker handle for the app lifetime. */
export function startTeamChatBuiltinHost(userDataPath: string): boolean {
  if (!isTeamChatBuiltinEnabled()) {
    return false
  }
  if (!TeamChatWorkerHost.active) {
    TeamChatWorkerHost.active = new TeamChatWorkerHost({ userDataPath })
  }
  return TeamChatWorkerHost.active.start()
}

export class TeamChatWorkerHost {
  private worker: import('node:worker_threads').Worker | null = null

  constructor(private readonly options: TeamChatWorkerHostOptions) {}

  start(): boolean {
    if (!isTeamChatBuiltinEnabled() || this.worker) {
      return false
    }
    const workerPath = resolveWorkerThreadEntryPath(
      currentWorkerEntryLayout(__dirname),
      'team-chat-worker-entry.js'
    )
    const worker = spawnWorkerThread(workerPath)
    const storage = new PluginKvStore(
      getPluginsDataDir(this.options.userDataPath),
      TEAM_CHAT_PLUGIN_ID,
      'storage.json'
    )
    worker.on('message', (message: TeamChatWorkerOutboundMessage) => {
      if (!message || typeof message !== 'object') {
        return
      }
      if (message.kind === 'tail-changed') {
        this.options.onTailChanged?.()
        return
      }
      if (message.kind === 'notify') {
        try {
          getRuntimeDesktopSurface().showNotification({ title: message.title, body: message.body })
        } catch (error) {
          console.log('[team-chat-builtin] notify lỗi: ' + (error instanceof Error ? error.message : String(error)))
        }
        return
      }
      if (message.kind === 'storage') {
        worker.postMessage(this.serveStorage(storage, message))
      }
    })
    worker.on('error', (error) => {
      console.log('[team-chat-builtin] worker error: ' + (error?.message || String(error)))
    })
    // Never keep the app alive for background work.
    worker.unref()
    this.worker = worker
    return true
  }

  stop(): void {
    const worker = this.worker
    this.worker = null
    if (worker) {
      worker.removeAllListeners()
      void worker.terminate().catch(() => undefined)
    }
  }

  get running(): boolean {
    return this.worker !== null
  }

  static active: TeamChatWorkerHost | null = null

  private serveStorage(
    storage: PluginKvStore,
    request: TeamChatStorageRequest
  ): TeamChatStorageResponse {
    try {
      switch (request.op) {
        case 'get':
          return { kind: 'storage-result', id: request.id, ok: true, value: storage.get(request.key as string) ?? null }
        case 'set': {
          const result = storage.set(request.key as string, request.value as PluginJsonValue)
          return result.ok
            ? { kind: 'storage-result', id: request.id, ok: true }
            : { kind: 'storage-result', id: request.id, ok: false, error: result.error }
        }
        case 'delete':
          storage.delete(request.key as string)
          return { kind: 'storage-result', id: request.id, ok: true }
        case 'keys':
          return { kind: 'storage-result', id: request.id, ok: true, value: storage.keys() }
        default:
          return {
            kind: 'storage-result',
            id: request.id,
            ok: false,
            error: `unknown op: ${String((request as { op?: unknown }).op)}`
          }
      }
    } catch (error) {
      return {
        kind: 'storage-result',
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  }
}
