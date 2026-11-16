// HOI-59 SF-1 — preload API types for the builtin team-chat backend (SF-2 chat core consumes these).
// SF-4 — autonomy settings/tickets/providers + room-aware pollNow.
export type TeamChatStatusResult = { builtinEnabled: boolean }
export type TeamChatSendArgs = { text: string; channel?: string }
export type TeamChatSendResult = { ok: boolean; reason?: string }
export type TeamChatPollNowResult = { ok: boolean; reason?: string }

export type TeamChatTaskSource = {
  kind: 'linear' | 'jira' | 'github-issues' | 'github-projects' | string
  projectId: string
  stateIds: string[]
}

export type TeamChatAutonomySettings = {
  enabled: boolean
  taskSource: TeamChatTaskSource
  maxConcurrent: number
  lastSeenIssueAt: string | null
  stallMs: number | null
}

export type TeamChatAutonomySettingsResult = {
  ok: boolean
  settings?: TeamChatAutonomySettings
  reason?: string
}

export type TeamChatSetAutonomySettingsArgs = {
  room: string
  patch: Partial<TeamChatAutonomySettings>
}

export type TeamChatTicket = {
  identifier?: string
  title?: string
  status?: string
  state?: string
  pr_url?: string | null
  attempts?: number
  last_error?: string | null
  dispatch_id?: string | null
  [key: string]: unknown
}

export type TeamChatTicketsResult = {
  ok: boolean
  tickets?: TeamChatTicket[]
  reason?: string
}

export type TeamChatProviders = {
  config?: Record<string, { cli?: string } & Record<string, unknown>>
  availability?: Record<string, boolean>
  roomAgent?: Record<string, string>
}

export type TeamChatProvidersResult = { ok: boolean; providers: TeamChatProviders }

export type TeamChatApi = {
  status: () => Promise<TeamChatStatusResult>
  send: (args: TeamChatSendArgs) => Promise<TeamChatSendResult>
  /** SF-4: room-aware — plugin consumer đọc pnVal.room; bỏ room = hành vi cũ. */
  pollNow: (args?: { room?: string; at?: number }) => Promise<TeamChatPollNowResult>
  getAutonomySettings: (args: { room: string }) => Promise<TeamChatAutonomySettingsResult>
  setAutonomySettings: (
    args: TeamChatSetAutonomySettingsArgs
  ) => Promise<TeamChatAutonomySettingsResult>
  getTickets: (args: { room: string }) => Promise<TeamChatTicketsResult>
  getProviders: () => Promise<TeamChatProvidersResult>
  /** Fires when the builtin worker publishes a new tail value. Returns an unsubscribe. */
  onTailChanged: (callback: () => void) => () => void
}
