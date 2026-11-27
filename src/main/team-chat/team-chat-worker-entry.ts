// HOI-59 SF-1 — worker thread entry for the builtin team-chat backend.
// Electron-free (worker-thread graphs are scanned by plain-node-entry-guard).
// The tick + sqlite work runs here so a busy_timeout block never stalls the
// main process (U3). Storage slot reads/writes ride the parentPort bridge to
// the host, which serves the same plugin storage store panel.html polls.
import { parentPort } from 'node:worker_threads'
import type {
  TeamChatStorageRequest,
  TeamChatStorageResponse,
  TeamChatWorkerOutboundMessage
} from './team-chat-protocol'
import { startTeamChatTickLoop, createTeamChatTickState } from './team-chat-worker-tick'
import { createAutonomyWorker } from './team-chat-worker-autonomy'
import { setBotMentionHandoffEmit } from './bot-mention-prod'
import type { TeamChatStorageBridge } from './team-chat-protocol'

const pending = new Map<number, (response: TeamChatStorageResponse) => void>()
let bridgeSeq = 0

if (!parentPort) {
  throw new Error('Team chat worker must run with a parent port.')
}
const port = parentPort

function log(message: string): void {
  console.log(`[team-chat-builtin] ${message}`)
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
// `{value}` wrapper the tick unwraps; set/delete fire-and-forget like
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
  },
  onTailChanged: () => {
    port.postMessage({ kind: 'tail-changed' } satisfies TeamChatWorkerOutboundMessage)
  }
}

// HOI-59 SF-3 — autonomy consumers (wake/watchdog/cron/poll/respawn) run in
// this worker on the same 2s interval; kv claim keys stay identical to the
// plugin's so the two hosts can never double-spawn. Host-level gate
// (ORCA_TEAM_CHAT_BUILTIN !== '0', default ON) decides which host runs this.
const autonomy = createAutonomyWorker({ bridge, log })
startTeamChatTickLoop(bridge, log, createTeamChatTickState(), () => autonomy.runTick())

// Feature C SF-2 — hand-off @bot sang main qua parentPort (runtime bots chỉ
// sống main; worker không import — design §2.4 trade-off 6).
setBotMentionHandoffEmit((input) => {
  port.postMessage({ kind: 'bot-mention-handoff', input } satisfies TeamChatWorkerOutboundMessage)
})
