// HOI-59 SF-1 — builtin team-chat backend tick, Phase-A core.
// Ported from resources/plugins/launch/wakii.team-chat/main.mjs tick()
// (consumeOwnerSlot ~133-158, tail publish ~1668-1681, rooms publish ~1685-1742)
// with the plugin host API replaced by an injectable storage bridge. The
// plugin stays running in parallel until SF-3 re-wires; this worker is
// enabled only via ORCA_TEAM_CHAT_BUILTIN=1 to avoid double cron spawns.
// Electron-free: reached by the worker entry.
import { normalizeChannel } from './lib/bus.mjs'
import { chatDir } from './lib/claude-root.mjs'
import { readOlderFromDb, readTailFromDb } from './lib/team-db-message-pages.mjs'
import {
  defaultDbPath,
  ensureRoom,
  insertMessage,
  loadRoomsDb,
  searchMessages,
  setTeamDbLogger,
  withTeamDb,
  withTeamDbVal
} from './lib/team-db.mjs'
import type { TeamChatStorageBridge } from './team-chat-protocol'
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

/** Unwrap the plugin host's storage.get envelope: `{value: {value: data}}` or `{value: data}`. */
function unwrapStoredValue(stored: unknown): unknown {
  const outer = stored as { value?: { value?: unknown } | unknown } | null
  if (!outer || typeof outer !== 'object') {
    return undefined
  }
  const inner = outer.value
  if (inner && typeof inner === 'object' && 'value' in (inner as Record<string, unknown>)) {
    return (inner as { value?: unknown }).value
  }
  return inner
}

export type TeamChatTickState = {
  lastSendAt: number
  lastInsert: { room: string; from: string; text: string; at: number } | null
  lastTailSig: string
  lastTailLen: number
  roomsSig: string
  lastPageResSig: string
  lastSearchResSig: string
  publishers: ReturnType<typeof createTeamChatPublisherState>
}

export function createTeamChatTickState(): TeamChatTickState {
  return {
    lastSendAt: 0,
    lastInsert: null,
    lastTailSig: '',
    lastTailLen: 0,
    roomsSig: '',
    lastPageResSig: '',
    lastSearchResSig: '',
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
    withTeamDb((db) => {
      ensureRoom(db, channel)
      insertMessage(db, { room: channel, from, role, text, at })
    })
    state.lastInsert = { room: channel, from, text, at }
  }
  await bridge.set('team.chat.send', null).catch(() => {})
}

// HOI-59 SF-2b — older-page + room search (plugin main.mjs:1755-1782 parity):
// panel writes team.chat.pageReq {sig, channel, before} / searchReq {sig, channel, query};
// worker answers via DB into pageRes/searchRes. Shapes stay plugin-compatible.
async function consumePageReq(bridge: TeamChatStorageBridge, state: TeamChatTickState): Promise<void> {
  const req = unwrapStoredValue(await bridge.get('team.chat.pageReq'))
  if (!req || typeof req !== 'object') return
  const page = req as { sig?: unknown; channel?: unknown; before?: unknown }
  if (typeof page.sig !== 'string' || page.sig === state.lastPageResSig) return
  state.lastPageResSig = page.sig
  let lines: string[] = []
  try {
    lines = readOlderFromDb(String(page.channel || 'general'), Number(page.before) || 0, 200)
  } catch {
    lines = []
  }
  await bridge
    .set('team.chat.pageRes', { req: page.sig, lines })
    .catch(() => {})
}

async function consumeSearchReq(bridge: TeamChatStorageBridge, state: TeamChatTickState): Promise<void> {
  const req = unwrapStoredValue(await bridge.get('team.chat.searchReq'))
  if (!req || typeof req !== 'object') return
  const search = req as { sig?: unknown; channel?: unknown; query?: unknown }
  if (typeof search.sig !== 'string' || search.sig === state.lastSearchResSig) return
  state.lastSearchResSig = search.sig
  let res: Record<string, unknown>
  try {
    const rows = withTeamDbVal(
      (db) => searchMessages(db, String(search.channel || 'general'), String(search.query || '')),
      [] as Array<{ id: number; sender: string; role: string | null; kind: string | null; text: string; ts: number }>
    )
    res = { sig: search.sig, channel: search.channel, rows }
  } catch (error) {
    res = { sig: search.sig, channel: search.channel, error: (error as Error)?.message || String(error) }
  }
  await bridge
    .set('team.chat.searchRes', res)
    .catch(() => {})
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
      const last = JSON.parse(tail[tail.length - 1]) as { at?: unknown; from?: unknown }
      lastSig = String(last.at ?? 0) + ':' + String(last.from ?? '')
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

export type PanelRoomEntry = {
  id: string
  status: string
  feature: string | null
  run: string | null
  meta: Record<string, unknown> | null
  msgs: number
  lastAt: number
}

/** Build the `team.chat.rooms` panel tab list from DB rooms + channels seen in tail. */
export function buildRoomsList(
  rooms: Record<string, Record<string, unknown>>,
  tail: string[]
): PanelRoomEntry[] {
  const seen = new Map<string, number>()
  for (const line of tail) {
    try {
      const m = JSON.parse(line) as { channel?: string }
      if (m.channel) {
        seen.set(m.channel, (seen.get(m.channel) || 0) + 1)
      }
    } catch {
      // skip broken line
    }
  }
  const lastAtOf = (channel: string): number => {
    let max = 0
    for (const line of tail) {
      try {
        const m = JSON.parse(line) as { channel?: string; at?: number }
        if (m.channel === channel && typeof m.at === 'number' && m.at > max) {
          max = m.at
        }
      } catch {
        // skip broken line
      }
    }
    return max
  }
  return [...new Set([...Object.keys(rooms), ...seen.keys()])]
    .filter((c) =>
      c === 'general'
        ? !(rooms[c] && rooms[c].status === 'deleted')
        : Boolean(rooms[c] && rooms[c].status === 'open')
    )
    .map((c) => ({
      id: c,
      status: rooms[c] ? String(rooms[c].status) : 'open',
      feature: rooms[c] && rooms[c].feature ? String(rooms[c].feature) : null,
      run: rooms[c] && rooms[c].run ? String(rooms[c].run) : null,
      meta: rooms[c] || null,
      msgs: seen.get(c) || 0,
      lastAt: lastAtOf(c)
    }))
    .sort((a, b) => (a.id === 'general' ? -1 : b.id === 'general' ? 1 : b.lastAt - a.lastAt))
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
    let roomsReg: Record<string, Record<string, unknown>> = {}
    withTeamDb((db) => {
      roomsReg = loadRoomsDb(db)
    })
    let tail: string[] = []
    try {
      tail = readTailFromDb()
    } catch {
      tail = []
    }
    const publisherState = state.publishers
    const roomSet = buildRoomSet(roomsReg, tail)
    await publishCaptain(bridge, publisherState, roomSet)
    await publishWorkers(bridge, publisherState)
    await publishProjects(bridge, publisherState)
    await publishRoomStatus(bridge, publisherState, roomSet, roomsReg, chatDir)
  } catch {
    // swallow — publishers are best-effort, never kill the tick
  }
}

export { buildRoomSet } from './team-chat-worker-publishers'

export function startTeamChatTickLoop(
  bridge: TeamChatStorageBridge,
  log: (message: string) => void,
  state: TeamChatTickState = createTeamChatTickState(),
  // HOI-59 SF-3 — autonomy consumers (wake/watchdog/cron/poll/respawn) ride the
  // same 2s interval; errors never kill the tick. Undefined = publishers only.
  autonomyTick?: () => Promise<void>
): NodeJS.Timeout {
  setTeamDbLogger(log)
  const timer = setInterval(() => {
    void runTeamChatTick(bridge, state).catch((err) => {
      log('[team-chat-builtin] tick lỗi: ' + ((err && (err as Error).message) || String(err)))
    })
    if (autonomyTick) {
      void autonomyTick().catch((err) => {
        log(
          '[team-chat-builtin] autonomy tick lỗi: ' +
            ((err && (err as Error).message) || String(err))
        )
      })
    }
  }, TICK_INTERVAL_MS)
  void runTeamChatTick(bridge, state).catch(() => {})
  return timer
}

export { defaultDbPath }
