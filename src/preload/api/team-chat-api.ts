// HOI-59 SF-1 — preload API types for the builtin team-chat backend (SF-2 chat core consumes these).
// Team chat viewer mỏng: rooms/tail/send/pagination/pollNow — các channel autonomy/tickets/
// settings/search/seat đã cắt (panel team-chat thành viewer mỏng, spec 2026-12-24).
export type TeamChatStatusResult = { builtinEnabled: boolean }
export type TeamChatSendArgs = { text: string; channel?: string }
export type TeamChatSendResult = { ok: boolean; reason?: string }
export type TeamChatPollNowResult = { ok: boolean; reason?: string }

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

// SF-2b — older-page (plugin parity: pageReq/pageRes).
export type TeamChatPageRow = {
  at: number
  from: string
  role?: string
  channel?: string
  text: string
}

export type TeamChatApi = {
  status: () => Promise<TeamChatStatusResult>
  send: (args: TeamChatSendArgs) => Promise<TeamChatSendResult>
  getTail: () => Promise<TeamChatMessage[]>
  getRooms: () => Promise<TeamChatRoom[]>
  /** Focused-worktree snapshot the worker publishes (currentPath drives room auto-follow). */
  getProjects: () => Promise<TeamChatProjects | null>
  createRoom: (args: TeamChatCreateRoomArgs) => Promise<TeamChatCreateRoomResult>
  listRoomsByWorktree: (args: TeamChatCreateRoomArgs) => Promise<TeamChatListRoomsByWorktreeResult>
  /** Room gắn group (meta.groupId) — pre-check menu Create Team Room của group. */
  listRoomsByGroup: (args: { groupId: string }) => Promise<TeamChatListRoomsByGroupResult>
  /** Item 6 — room live snapshot (ghế + vấn đề + events) cho strip đầu room. */
  getRoomLive: (args: { room: string; sinceEventId?: number }) => Promise<TeamChatRoomLiveResult>
  pageReq: (args: { sig: string; channel: string; before: number }) => Promise<TeamChatSendResult>
  getPageRes: (args: { sig: string }) => Promise<{ req: string; lines: TeamChatPageRow[] } | null>
  /** SF-4: room-aware — plugin consumer đọc pnVal.room; bỏ room = hành vi cũ. */
  pollNow: (args?: { room?: string; at?: number }) => Promise<TeamChatPollNowResult>
  /** Fires when the builtin worker publishes a new tail value. Returns an unsubscribe. */
  onTailChanged: (callback: () => void) => () => void
  // Task 6 spec 2026-12-24 — gate card: duyệt [PLAN] inline qua portal session.
  gateStatus: (
    gateId: string
  ) => Promise<{ status: 'pending' | 'approved' | 'rejected' | 'unknown' }>
  gateResolve: (
    gateId: string,
    resolution: 'Duyệt' | 'Từ chối'
  ) => Promise<{ ok: boolean; wakeBotId?: string | null }>
}
