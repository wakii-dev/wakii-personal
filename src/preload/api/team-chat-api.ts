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

// Item 6 — room live: ghế (workers sống + ghế bot), vấn đề đang mở, events mới.
export type TeamChatRoomLiveSeat = {
  name: string
  agent: string
  state: 'working' | 'idle'
  task: string
  botId?: string | null
}

export type TeamChatRoomLiveProblem = {
  kind: string
  title: string
  at: number
  severity: 'blocker' | 'warn'
}

export type TeamChatRoomLiveEvent = {
  id: number
  kind: string
  at: number
  text: string
  severity: 'info' | 'warn' | 'blocker'
}

export type TeamChatRoomLiveResult = {
  ok: boolean
  reason?: string
  seats?: TeamChatRoomLiveSeat[]
  problems?: TeamChatRoomLiveProblem[]
  events?: TeamChatRoomLiveEvent[]
}

// SF-2 — chat core shapes (plugin parity: panel.html room/tail/projects slots).
export type TeamChatMessage = {
  at: number
  from: string
  role?: string
  channel?: string
  text: string
  [key: string]: unknown
}

export type TeamChatRoom = {
  id: string
  status: string
  feature: string | null
  run: string | null
  meta: Record<string, unknown> | null
  msgs: number
  lastAt: number
  [key: string]: unknown
}

export type TeamChatProjects = {
  current?: string
  currentPath?: string
  root?: string
  items?: { name: string; path: string }[]
}

/** Autonomy dropdown catalog — Linear projects + team states (stateIds lưu NAME). */
export type TeamChatLinearCatalog = {
  projects: { id: string; name: string }[]
  states: { id: string; name: string }[]
  fetchedAt: number
}

export type TeamChatLinearCatalogResult = {
  ok: boolean
  catalog?: TeamChatLinearCatalog | null
  reason?: string
}

export type TeamChatRoomCmdArgs = {
  action: 'create' | 'close' | 'open' | 'delete' | 'update'
  room: string
  repo?: string
  /** action 'update' — room meta fields (plugin parity saveRoomMeta). */
  meta?: Record<string, unknown>
}

/** 'Tạo room team-chat' từ context menu worktree — INSERT rooms app DB (không qua plugin). */
export type TeamChatCreateRoomArgs = {
  worktree?: string
  linearIssue?: string
  /** Tạo room gắn group (mô hình công ty) — worktree bỏ trống. */
  groupId?: string
  groupName?: string
}
export type TeamChatCreateRoomResult = { ok: true; room: string; existed: boolean } | { ok: false }
export type TeamChatListRoomsByGroupResult = {
  ok: boolean
  rooms?: { id: string; worktree: string }[]
}
export type TeamChatListRoomsByWorktreeResult = {
  ok: boolean
  rooms?: { id: string; worktree: string | null }[]
}

// SF-2b — older-page + search (plugin parity: pageReq/pageRes, searchReq/searchRes).
export type TeamChatPageRow = {
  at: number
  from: string
  role?: string
  channel?: string
  text: string
}

export type TeamChatSearchRow = {
  id: number
  sender: string
  role?: string | null
  kind?: string | null
  text: string
  ts: number
}

export type TeamChatSearchRes = {
  sig: string
  channel?: string
  rows?: TeamChatSearchRow[]
  error?: string
}

/** HOI-69 — worker profile aggregate (lib worker-profile.mjs). */
export type TeamChatWorkerProfile = {
  done: number
  passRate: number | null
  avgTicketMinutes: number | null
  violations: { stuck: number; selfCommit: number; missedAck: number }
}

// Feature B SF-3 — seat SOUL/MEMORY cho Member Card (6 IPC, design feature-b mục 3).
export type TeamChatSeatHomeView = {
  soul: string | null
  facts: string[]
  count: number
  cap: number
  needsTidy: boolean
}

export type TeamChatSeatHistoryRow = {
  id: string
  at: number
  by?: { kind?: string }
  added?: unknown
  removed?: unknown
  undoable?: boolean
}

export type TeamChatSeatWriteResult = { ok: boolean; reason?: string }

export type TeamChatApi = {
  status: () => Promise<TeamChatStatusResult>
  send: (args: TeamChatSendArgs) => Promise<TeamChatSendResult>
  getTail: () => Promise<TeamChatMessage[]>
  getRooms: () => Promise<TeamChatRoom[]>
  /** Focused-worktree snapshot the worker publishes (currentPath drives room auto-follow). */
  getProjects: () => Promise<TeamChatProjects | null>
  roomCmd: (args: TeamChatRoomCmdArgs) => Promise<TeamChatSendResult>
  createRoom: (args: TeamChatCreateRoomArgs) => Promise<TeamChatCreateRoomResult>
  listRoomsByWorktree: (args: TeamChatCreateRoomArgs) => Promise<TeamChatListRoomsByWorktreeResult>
  /** Room gắn group (meta.groupId) — pre-check menu Create Team Room của group. */
  listRoomsByGroup: (args: { groupId: string }) => Promise<TeamChatListRoomsByGroupResult>
  /** Per-room status entry (captain adopt state, mission; plugin header parity). */
  getRoomStatus: (args: { room: string }) => Promise<Record<string, unknown> | null>
  /** HOI-69 — worker profile (4 số liệu hiệu suất aggregate từ team-chat.db). */
  getWorkerProfile: (args: { room: string; name: string }) => Promise<TeamChatWorkerProfile | null>
  /** Item 6 — room live snapshot (ghế + vấn đề + events) cho strip đầu room. */
  getRoomLive: (args: { room: string; sinceEventId?: number }) => Promise<TeamChatRoomLiveResult>
  pageReq: (args: { sig: string; channel: string; before: number }) => Promise<TeamChatSendResult>
  getPageRes: (args: { sig: string }) => Promise<{ req: string; lines: TeamChatPageRow[] } | null>
  // HOI-64 — sender/kind/since/until filter tùy chọn (bỏ qua = mọi giá trị).
  searchReq: (args: {
    sig: string
    channel: string
    query: string
    sender?: string
    kind?: string
    since?: number
    until?: number
  }) => Promise<TeamChatSendResult>
  getSearchRes: (args: { sig: string }) => Promise<TeamChatSearchRes | null>
  /** SF-4: room-aware — plugin consumer đọc pnVal.room; bỏ room = hành vi cũ. */
  pollNow: (args?: { room?: string; at?: number }) => Promise<TeamChatPollNowResult>
  getAutonomySettings: (args: { room: string }) => Promise<TeamChatAutonomySettingsResult>
  setAutonomySettings: (
    args: TeamChatSetAutonomySettingsArgs
  ) => Promise<TeamChatAutonomySettingsResult>
  getTickets: (args: { room: string }) => Promise<TeamChatTicketsResult>
  getProviders: () => Promise<TeamChatProvidersResult>
  /** Autonomy dropdown catalog (Linear projects + states) — cache 30' main-side. */
  getLinearCatalog: () => Promise<TeamChatLinearCatalogResult>
  /** Parity settings drawer: slots name/roster/settings/workers/agents (plugin panel.html saveSettings). */
  getAppSettings: () => Promise<{
    ok: boolean
    name?: string
    roster?: unknown[]
    settings?: Record<string, unknown>
    workers?: unknown[]
    /** Feature Member Card (19/11) — agents map key nm (slot team.chat.agents). */
    agents?: Record<string, unknown>
  }>
  setAppSettings: (patch: {
    name?: string
    roster?: { av?: string; nm?: string; ti?: string; color?: string }[]
    settings?: { concurrency?: number; defaultProvider?: string; autoFollowWorktree?: boolean }
    agents?: Record<string, { provider?: string; brief?: string; role?: string }>
  }) => Promise<{ ok: boolean; reason?: string }>
  /** Captain wake/adopt/release — slot team.chat.captainCmd (plugin parity). */
  captainCmd: (args: {
    action: 'wake' | 'adopt' | 'release'
    room: string
    pane?: string
  }) => Promise<{
    ok: boolean
    reason?: string
  }>
  /** SF-3 — seat home view cho Member Card tab SOUL/MEMORY (ghế chưa có home → null). */
  seatHome: {
    get: (args: { seatId: string }) => Promise<TeamChatSeatHomeView | null>
  }
  seatSoul: {
    set: (args: { seatId: string; text: string }) => Promise<TeamChatSeatWriteResult>
  }
  seatMemory: {
    forget: (args: { seatId: string; fact: string }) => Promise<TeamChatSeatWriteResult>
    undo: (args: { seatId: string; rowId: string }) => Promise<TeamChatSeatWriteResult>
    tidy: (args: { seatId: string }) => Promise<TeamChatSeatWriteResult>
  }
  seatHistory: {
    list: (args: { seatId: string }) => Promise<TeamChatSeatHistoryRow[]>
  }
  /** Fires when the builtin worker publishes a new tail value. Returns an unsubscribe. */
  onTailChanged: (callback: () => void) => () => void
}
