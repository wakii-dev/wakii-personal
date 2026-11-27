// HOI-59 SF-1 — main-process host for the builtin team-chat worker thread.
// Serves the worker's storage bridge requests from the SAME plugin storage
// store the plugin host serves (PluginKvStore on storage.json), so panel.html
// keeps reading the slot contract unchanged. Default ON (bug 2.3.22, 19/11):
// ORCA_TEAM_CHAT_BUILTIN !== '0' enables — opt out with ='0'. The plugin
// still runs its own tick until SF-3.
import type { Worker } from 'node:worker_threads'
import { spawnWorkerThread } from '../worker-threads/worker-thread-spawn'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../worker-threads/worker-thread-entry-path'
import { getPluginsDataDir } from '../plugins/discovery/plugin-discovery'
import { PluginKvStore } from '../plugins/storage/plugin-storage-store'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'
import { TEAM_CHAT_LEGACY_STORAGE_ID } from './team-chat-protocol'
import type {
  TeamChatStorageRequest,
  TeamChatStorageResponse,
  TeamChatWorkerOutboundMessage
} from './team-chat-protocol'

export const TEAM_CHAT_BUILTIN_ENV = 'ORCA_TEAM_CHAT_BUILTIN'

export type TeamChatWorkerHostOptions = {
  userDataPath: string
  onTailChanged?: () => void
  // Feature C SF-2 — hand-off @bot: worker phát hiện mention, main process
  // (runtime bots duy nhất) gửi turn. Undefined = worker vẫn route, handoff no-op.
  onBotMentionHandoff?: (input: {
    room: string
    seatId: string
    botId: string
    botName: string
    from: string
    text: string
    messageId: string
  }) => Promise<void>
}

export function isTeamChatBuiltinEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[TEAM_CHAT_BUILTIN_ENV] !== '0'
}

export class TeamChatWorkerHost {
  private worker: Worker | null = null

  constructor(private readonly options: TeamChatWorkerHostOptions) {}

  start(): boolean {
    if (!isTeamChatBuiltinEnabled() || this.worker) {
      return false
    }
    const workerPath = resolveWorkerThreadEntryPath(
      currentWorkerEntryLayout(__dirname),
      'team-chat-worker-entry.js'
    )
    // Why: worker threads inherit GUI env; dev instances resolve userData under
    // orca-dev (ORCA_DEV_USER_DATA_PATH, configure-process.ts) — without this
    // override the tick opens the packaged default team-chat.db instead of the
    // dev instance's (pattern plugin-worker-env.ts dev mapping).
    const worker = spawnWorkerThread(workerPath, {
      name: 'orca-team-chat-worker',
      env: { ...process.env, ORCA_APP_DATA: this.options.userDataPath }
    })
    const storage = new PluginKvStore(
      getPluginsDataDir(this.options.userDataPath),
      TEAM_CHAT_LEGACY_STORAGE_ID,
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
      if (message.kind === 'bot-mention-handoff') {
        console.log(
          `[bot-mention-debug] main host nhận handoff seat=${(message.input as { botName?: string })?.botName ?? '?'}`
        )
        const handler = this.options.onBotMentionHandoff
        if (!handler) {
          // Không nuốt im lặng — thiếu wire phải thấy trong log.
          console.log(
            '[team-chat-builtin] bot-mention-handoff nhận nhưng onBotMentionHandoff chưa wire — bỏ qua'
          )
          console.log('[bot-mention-debug] HANDLER UNDEFINED')
          return
        }
        void handler(message.input).catch((error: unknown) => {
          console.log(
            `[team-chat-builtin] bot mention handoff lỗi: ${(error as Error)?.message || String(error)}`
          )
        })
        return
      }
      if (message.kind === 'storage') {
        worker.postMessage(this.serveStorage(storage, message))
      }
    })
    worker.on('error', (error) => {
      console.log(`[team-chat-builtin] worker error: ${error?.message || String(error)}`)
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

  private serveStorage(
    storage: PluginKvStore,
    request: TeamChatStorageRequest
  ): TeamChatStorageResponse {
    try {
      switch (request.op) {
        case 'get':
          return {
            kind: 'storage-result',
            id: request.id,
            ok: true,
            value: storage.get(request.key as string) ?? null
          }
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

// HOI-59 SF-3 — named boot helper for register-core-handlers: creates the
// host and starts it. Returns the running host, or null when the builtin
// gate (ORCA_TEAM_CHAT_BUILTIN='0' opt-out) is off or a host is already running.
export function startTeamChatBuiltinHost(
  userDataPath: string,
  onTailChanged?: () => void,
  // Feature C SF-2 — hand-off @bot (main-side host, runtime bots duy nhất).
  onBotMentionHandoff?: TeamChatWorkerHostOptions['onBotMentionHandoff']
): TeamChatWorkerHost | null {
  const host = new TeamChatWorkerHost({ userDataPath, onTailChanged, onBotMentionHandoff })
  return host.start() ? host : null
}
