// HOI-59 SF-3 — worker thread entry for the builtin team-chat autonomy loop.
// Electron-free (worker-thread graphs are scanned by plain-node-entry-guard).
// SF-3 scope: wake / watchdog / captain-respawn / autonomy poll + cron loop
// run here on a 2s interval with kv claim keys byte-identical to the plugin
// host (see team-chat-worker-autonomy.ts). Storage slot reads/writes ride the
// parentPort bridge to the host, which serves the same plugin storage store
// the panel polls. When SF-1 (autonomy/hoi59-readctx) merges, its tail/tick
// loop joins this entry with the same bridge — structure kept compatible.
import { parentPort } from 'node:worker_threads'
import type {
  TeamChatStorageRequest,
  TeamChatStorageResponse,
  TeamChatWorkerOutboundMessage,
  TeamChatStorageBridge
} from './team-chat-protocol'
import { createAutonomyWorker } from './team-chat-worker-autonomy'

const AUTONOMY_TICK_INTERVAL_MS = 2000

const pending = new Map<number, (response: TeamChatStorageResponse) => void>()
let bridgeSeq = 0

if (!parentPort) {
  throw new Error('Team chat worker must run with a parent port.')
}
const port = parentPort

function log(message: string): void {
  console.log('[team-chat-builtin] ' + message)
}

port.on('message', (response: TeamChatStorageResponse) => {
  if (response && response.kind === 'storage-result') {
    const resolve = pending.get(response.id)
    if (resolve) {
      pending.delete(response.id)
      resolve(response)
    }
  }
})

type StorageRequestInput =
  | { op: 'get'; key: string }
  | { op: 'set'; key: string; value: unknown }
  | { op: 'delete'; key: string }
  | { op: 'keys' }

function requestStorage(request: StorageRequestInput): Promise<TeamChatStorageResponse> {
  const id = ++bridgeSeq
  const message: TeamChatStorageRequest = { kind: 'storage', id, ...request }
  return new Promise((resolve) => {
    pending.set(id, resolve)
    port.postMessage(message as TeamChatWorkerOutboundMessage)
  })
}

// The storage bridge mirrors the plugin host's envelope: get returns the raw
// `{value}` wrapper the tick unwraps; set fire-and-forget like
// `orca.host.call('storage.set', ...)` with `.catch(() => {})`.
const bridge: TeamChatStorageBridge = {
  get: async (key) => {
    const res = await requestStorage({ op: 'get', key })
    return res.ok ? { value: res.value } : null
  },
  set: async (key, value) => {
    const res = await requestStorage({ op: 'set', key, value })
    if (!res.ok) {
      throw new Error(res.error || 'storage.set rejected')
    }
  },
  deleteKey: async (key) => {
    await requestStorage({ op: 'delete', key })
  },
  keys: async () => {
    const res = await requestStorage({ op: 'keys' })
    return Array.isArray(res.value) ? (res.value as string[]) : []
  }
}

const notify = (n: { title: string; body: string }): Promise<void> => {
  port.postMessage({ kind: 'notify', title: n.title, body: n.body } satisfies TeamChatWorkerOutboundMessage)
  return Promise.resolve()
}

const worker = createAutonomyWorker({ bridge, log, notify })

async function autonomyTick(): Promise<void> {
  try {
    await worker.runTick()
  } catch (e) {
    log('autonomy tick LỖI (bỏ qua, tick kế tiếp): ' + ((e && (e as Error).stack) || String(e)))
  }
}

log('autonomy loop activate: tick đầu…')
void autonomyTick()
const autonomyTimer = setInterval(() => {
  void autonomyTick()
}, AUTONOMY_TICK_INTERVAL_MS)
// Never keep the app alive for background work.
autonomyTimer.unref()
