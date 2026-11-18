// HOI-59 SF-1 — builtin team-chat backend tick, Phase-A core. Ported from
// resources/plugins/launch/wakii.team-chat/main.mjs tick() (consumeOwnerSlot
// ~133-158, tail publish ~1668-1681, rooms publish ~1685-1742) with the
// plugin host API replaced by an injectable storage bridge. The plugin stays
// running in parallel until SF-3 re-wires; this worker is enabled only via
// ORCA_TEAM_CHAT_BUILTIN=1 (avoid double cron spawns). Electron-free.
import { normalizeChannel } from './lib/bus.mjs'
import { chatDir } from './lib/claude-root.mjs'
import { readOlderFromDb, readTailFromDb } from './lib/team-db-message-pages.mjs'
import {
  getRoomWorktree,
  insertMessage,
  loadRoomsDb,
  searchMessages,
  setTeamDbLogger,
  withTeamDb,
  withTeamDbVal
} from './lib/team-db.mjs'
import type { TeamChatStorageBridge } from './team-chat-protocol'
import { unwrapStoredValue } from './team-chat-worker-autonomy-shared'
import { consumeRoomCmd } from './team-chat-worker-room-cmd'
import { maybeSnoozePush } from './team-chat-worker-snooze-section' // HOI-71 snooze push
import { maybeDigest } from './team-chat-worker-digest-section' // HOI-63 daily digest
import { restoreCaptainSeenAt, routeOwnerMessages } from './team-chat-worker-router'
import { buildRoomsList } from './team-chat-worker-rooms'
import {
  buildRoomSet,
  createTeamChatPublisherState,
  publishCaptain,
  publishProjects,
  publishRoomStatus,
  publishWorkers
} from './team-chat-worker-publishers'

const TICK_INTERVAL_MS = 2000
const OWNER_SEND_DUP_WINDOW_MS = 3000

// Logger do startTeamChatTickLoop cài (consumeOwnerSlot không nhận log) — cảnh báo skip room floating.
let tickLog: (message: string) => void = () => {}

export type TeamChatTickState = {
  lastSendAt: number
  lastRoomCmdAt: number
  // HOI-71 — mốc throttle snooze push (60s, như pending retry plugin).
  lastSnoozePushAt: number
  // HOI-63 — mốc throttle scan digest (15').
  lastDigestAt: number
  lastInsert: { room: string; from: string; text: string; at: number } | null
  lastTailSig: string
  lastTailLen: number
  roomsSig: string
  lastPageResSig: string
  lastSearchResSig: string
  captainSeenAt: number
  // CEO 'hello' 18/11 — restore mốc captainSeenAt từ kv đúng 1 lần trước tick
  // route đầu (tin giữa 2 restart không bị init Date.now() nuốt).
  captainSeenRestored: boolean
  publishers: ReturnType<typeof createTeamChatPublisherState>
}

export function createTeamChatTickState(): TeamChatTickState {
  return {
    lastSendAt: 0,
    lastRoomCmdAt: 0,
    lastSnoozePushAt: 0,
    lastDigestAt: 0,
    lastInsert: null,
    lastTailSig: '',
    lastTailLen: 0,
    roomsSig: '',
    lastPageResSig: '',
    lastSearchResSig: '',
    captainSeenAt: Date.now(),
    captainSeenRestored: false,
    publishers: createTeamChatPublisherState()
  }
}

async function consumeOwnerSlot(
  bridge: TeamChatStorageBridge,
  state: TeamChatTickState
): Promise<void> {
  const req = unwrapStoredValue(await bridge.get('team.chat.send'))
  if (!req || typeof req !== 'object') {
    return
  }
  const send = req as {
    at?: unknown
    text?: unknown
    channel?: unknown
    from?: unknown
    role?: unknown
  }
  if (typeof send.at !== 'number' || send.at === state.lastSendAt) {
    return
  }
  if (typeof send.text !== 'string' || !send.text.trim()) {
    return
  }
  state.lastSendAt = send.at
  // DB-only cutover (CEO 10/11): panel messages go to the DB only here.
  const channel = normalizeChannel(String(send.channel ?? 'general'))
    .slice(0, 32)
    .replace(/-+$/, '')
  const from = String(send.from || 'owner')
  const at: number = send.at
  const text: string = send.text
  const role = typeof send.role === 'string' ? send.role : 'owner'
  const dup =
    state.lastInsert &&
    state.lastInsert.room === channel &&
    state.lastInsert.from === from &&
    state.lastInsert.text === text &&
    Math.abs(at - state.lastInsert.at) <= OWNER_SEND_DUP_WINDOW_MS
  if (!dup) {
    // HOI-59 debug fix: ensureRoom(db, channel) không worktree là no-op (ruling
    // CEO 10/11 cấm room floating) → insert vào room thiếu row từng nổ FOREIGN
    // KEY + slot bị xoá = tin rơi câm. Room phải có row trong DB mới insert.
    const known = withTeamDbVal((db) => getRoomWorktree(db, channel), null as string | null)
    if (known === null) {
      tickLog(
        `[team-chat-builtin] send skip — room chưa có trong DB (không tạo room floating): ${channel}`
      )
    } else {
      withTeamDb((db) => {
        insertMessage(db, { room: channel, from, role, text, at })
      })
      state.lastInsert = { room: channel, from, text, at }
    }
  }
  await bridge.set('team.chat.send', null).catch(() => {})
}

// HOI-59 SF-2b — older-page + room search (plugin main.mjs:1755-1782 parity):
// panel writes pageReq/searchReq; worker answers via DB. Shapes stay plugin-compatible.
async function consumePageReq(
  bridge: TeamChatStorageBridge,
  state: TeamChatTickState
): Promise<void> {
  const req = unwrapStoredValue(await bridge.get('team.chat.pageReq'))
  if (!req || typeof req !== 'object') {
    return
  }
  const page = req as { sig?: unknown; channel?: unknown; before?: unknown }
  if (typeof page.sig !== 'string' || page.sig === state.lastPageResSig) {
    return
  }
  state.lastPageResSig = page.sig
  let lines: string[] = []
  try {
    lines = readOlderFromDb(String(page.channel || 'general'), Number(page.before) || 0, 200)
  } catch {
    lines = []
  }
  await bridge.set('team.chat.pageRes', { req: page.sig, lines }).catch(() => {})
}

async function consumeSearchReq(
  bridge: TeamChatStorageBridge,
  state: TeamChatTickState
): Promise<void> {
  const req = unwrapStoredValue(await bridge.get('team.chat.searchReq'))
  if (!req || typeof req !== 'object') {
    return
  }
  const search = req as { sig?: unknown; channel?: unknown; query?: unknown }
  if (typeof search.sig !== 'string' || search.sig === state.lastSearchResSig) {
    return
  }
  state.lastSearchResSig = search.sig
  let res: Record<string, unknown>
  try {
    const rows = withTeamDbVal(
      (db) => searchMessages(db, String(search.channel || 'general'), String(search.query || '')),
      [] as {
        id: number
        sender: string
        role: string | null
        kind: string | null
        text: string
        ts: number
      }[]
    )
    res = { sig: search.sig, channel: search.channel, rows }
  } catch (error) {
    res = {
      sig: search.sig,
      channel: search.channel,
      error: (error as Error)?.message || String(error)
    }
  }
  await bridge.set('team.chat.searchRes', res).catch(() => {})
}

/** Publish the DB tail into the `team.chat.tail` slot, capped at the host's 256KB value limit. */
async function publishTail(bridge: TeamChatStorageBridge, state: TeamChatTickState): Promise<void> {
  let tail: string[] = []
  try {
    tail = readTailFromDb()
  } catch {
    return // best-effort: keep the last good slot on read failure
  }
  // Compare the LAST line instead of length: bus growth no longer blocks updates.
  let lastSig = ''
  if (tail.length) {
    try {
      const last = JSON.parse(tail.at(-1) ?? '') as { at?: unknown; from?: unknown }
      lastSig = `${String(last.at ?? 0)}:${String(last.from ?? '')}`
    } catch {
      lastSig = ''
    }
  }
  if (lastSig === state.lastTailSig && tail.length === state.lastTailLen) {
    return
  }
  state.lastTailLen = tail.length
  state.lastTailSig = lastSig
  try {
    await bridge.set('team.chat.tail', JSON.parse(JSON.stringify(tail)))
    bridge.onTailChanged?.()
  } catch {
    // The host rejects over-cap values; keep the last good slot (log in entry).
  }
}

async function publishRooms(
  bridge: TeamChatStorageBridge,
  state: TeamChatTickState
): Promise<void> {
  let rooms: Record<string, Record<string, unknown>> = {}
  let roomsLoadOk = true
  try {
    withTeamDb((db) => {
      rooms = loadRoomsDb(db)
    })
  } catch {
    roomsLoadOk = false
  }
  // loadRooms failure keeps the last good slot instead of clobbering the panel.
  if (!roomsLoadOk) {
    return
  }
  let tail: string[] = []
  try {
    tail = readTailFromDb()
  } catch {
    tail = []
  }
  const list = buildRoomsList(rooms, tail)
  const roomsSig = JSON.stringify(list)
  if (roomsSig === state.roomsSig) {
    return
  }
  state.roomsSig = roomsSig
  try {
    await bridge.set('team.chat.rooms', JSON.parse(JSON.stringify(list)))
  } catch {
    // over-cap: keep the last good slot
  }
}

/** One tick: consume owner send slot, then publish tail + rooms + Phase-B slots. Errors never kill the loop. */
export async function runTeamChatTick(
  bridge: TeamChatStorageBridge,
  state: TeamChatTickState = createTeamChatTickState()
): Promise<void> {
  try {
    await consumeOwnerSlot(bridge, state)
  } catch {
    // swallow — tick must survive DB/storage hiccups
  }
  // SF-5 — roomCmd slot (nút Tạo room vô hiệu, CEO 19/11): consume trước publishRooms.
  await consumeRoomCmd(bridge, state).catch(() => {})
  // HOI-71 snooze push (plugin tick chết từ SF-3) — throttle 60s trong section.
  await maybeSnoozePush(state, tickLog).catch(() => {})
  await maybeDigest(state, tickLog).catch(() => {}) // HOI-63 digest, throttle 15'
  try {
    await consumePageReq(bridge, state)
  } catch {
    // swallow
  }
  try {
    await consumeSearchReq(bridge, state)
  } catch {
    // swallow
  }
  try {
    await publishTail(bridge, state)
  } catch {
    // swallow
  }
  try {
    await publishRooms(bridge, state)
  } catch {
    // swallow
  }
  // Phase-B publishers — fire-and-forget like the plugin's (main.mjs:1771-1807).
  try {
    const roomsReg = withTeamDbVal((db) => loadRoomsDb(db), {})
    let tail: string[] = []
    try {
      tail = readTailFromDb()
    } catch {
      tail = []
    }
    const roomSet = buildRoomSet(roomsReg, tail)
    await publishCaptain(bridge, state.publishers, roomSet)
    await publishWorkers(bridge, state.publishers)
    await publishProjects(bridge, state.publishers)
    await publishRoomStatus(bridge, state.publishers, roomSet, roomsReg, chatDir)
  } catch {
    // swallow — publishers are best-effort, never kill the tick
  }
  // Router Captain (bug 18/11): tin owner/@captain phải luôn ACK + forward khi
  // captain sống — logic chỉ còn trong plugin main.mjs mà plugin tick không
  // chạy khi builtin flip SF-3 (port main.mjs:1899-1941).
  try {
    restoreCaptainSeenAt(state)
    await routeOwnerMessages(readTailFromDb(), state)
  } catch {
    // swallow — chat là best-effort
  }
}

export function startTeamChatTickLoop(
  bridge: TeamChatStorageBridge,
  log: (message: string) => void,
  state: TeamChatTickState = createTeamChatTickState(),
  // HOI-59 SF-3 — autonomy consumers (wake/watchdog/cron/poll/respawn) ride the
  // same 2s interval; errors never kill the tick. Undefined = publishers only.
  autonomyTick?: () => Promise<void>
): NodeJS.Timeout {
  setTeamDbLogger(log)
  tickLog = log
  const timer = setInterval(() => {
    void runTeamChatTick(bridge, state).catch((err) => {
      log(`[team-chat-builtin] tick lỗi: ${(err && (err as Error).message) || String(err)}`)
    })
    if (autonomyTick) {
      void autonomyTick().catch((err) => {
        log(
          `[team-chat-builtin] autonomy tick lỗi: ${(err && (err as Error).message) || String(err)}`
        )
      })
    }
  }, TICK_INTERVAL_MS)
  void runTeamChatTick(bridge, state).catch(() => {})
  return timer
}
