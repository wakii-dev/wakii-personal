// HOI-59 SF-1 — wire protocol between the team-chat builtin worker thread and
// the main process. Electron-free: this module is reached by the worker entry
// (plain-node-entry-guard scans worker-thread graphs for Electron imports).

// DEPRECATION (22/11): plugin wakii.team-chat đã retire — team-chat chạy builtin
// (src/main/team-chat). Giữ string vìbuiltin vẫn ghi/đọc cùng storage slot
// plugins-data/wakii.team-chat/storage.json (data user cũ, panel đọc slot contract).
export const TEAM_CHAT_LEGACY_STORAGE_ID = 'wakii.team-chat'

/** Worker → main: storage bridge request (same store the plugin host serves). `key` unused for `keys`. */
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

// Feature C SF-2 — worker tick phát hiện @bot → hand-off sang main process
// (runtime bots chỉ sống main; worker KHÔNG import runtime — design §2.4).
// Type-only import từ impl module (Electron-free chuẩn worker graph).
import type { BotMentionHandoffInput } from './bot-mention-tick-section'

export type TeamChatBotMentionHandoffEvent = {
  kind: 'bot-mention-handoff'
  input: BotMentionHandoffInput
}

export type TeamChatWorkerOutboundMessage =
  | TeamChatStorageRequest
  | TeamChatTailChangedEvent
  | TeamChatBotMentionHandoffEvent

/** Injectable storage bridge so the tick is testable without a real thread. */
export type TeamChatStorageBridge = {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
  deleteKey(key: string): Promise<void>
  keys(): Promise<string[]>
  /** Fires when the tick publishes a new tail value. */
  onTailChanged?: () => void
}
