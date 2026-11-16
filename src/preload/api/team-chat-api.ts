// HOI-59 SF-1 — preload API types for the builtin team-chat backend (SF-2 chat core consumes these).
export type TeamChatStatusResult = { builtinEnabled: boolean }
export type TeamChatSendArgs = { text: string; channel?: string }
export type TeamChatSendResult = { ok: boolean; reason?: string }
export type TeamChatPollNowResult = { ok: boolean; reason?: string }

export type TeamChatApi = {
  status: () => Promise<TeamChatStatusResult>
  send: (args: TeamChatSendArgs) => Promise<TeamChatSendResult>
  pollNow: (args?: { room?: string }) => Promise<TeamChatPollNowResult>
  /** Fires when the builtin worker publishes a new tail value. Returns an unsubscribe. */
  onTailChanged: (callback: () => void) => () => void
}
