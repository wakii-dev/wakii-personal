// HOI-59 SF-3 — wire protocol between the team-chat builtin worker thread and
// the main process. Electron-free: this module is reached by the worker entry
// (plain-node-entry-guard scans worker-thread graphs for Electron imports).
// Structure mirrors SF-1 (autonomy/hoi59-readctx) with one SF-3 addition:
// the `notify` outbound event so wake can raise desktop notifications from
// the worker thread (plugin called orca.host.call('notifications.show')).

export const TEAM_CHAT_PLUGIN_ID = 'wakii.team-chat'

/** Worker → main: storage bridge request (same store the plugin host serves). */
export type TeamChatStorageRequest = {
  kind: 'storage'
  id: number
  op: 'get' | 'set' | 'delete' | 'keys'
  key?: string
  value?: unknown
}

/** Main → worker: reply to a storage bridge request. */
export type TeamChatStorageResponse = {
  kind: 'storage-result'
  id: number
  ok: boolean
  value?: unknown
  error?: string
}

/** Worker → main (unsolicited): the tail slot changed this tick. */
export type TeamChatTailChangedEvent = { kind: 'tail-changed' }

/** Worker → main (unsolicited, SF-3): show a desktop notification. */
export type TeamChatNotifyEvent = { kind: 'notify'; title: string; body: string }

export type TeamChatWorkerOutboundMessage =
  | TeamChatStorageRequest
  | TeamChatTailChangedEvent
  | TeamChatNotifyEvent

/** Injectable storage bridge so the tick is testable without a real thread. */
export type TeamChatStorageBridge = {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
  deleteKey(key: string): Promise<void>
  keys(): Promise<string[]>
  /** Fires when the tick publishes a new tail value. */
  onTailChanged?: () => void
}
