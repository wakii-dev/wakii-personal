// HOI-59 SF-4 — builtin autonomy settings store: kv table của team-chat.db,
// key riêng `teamChat.builtin.autonomy.<room>` — KHÔNG đụng key plugin
// `team.chat.autonomy.<room>` trong plugins-data (spec SF-4). Shape settings
// dùng normalizeAutonomySettings của plugin (verbatim copy) để parity.
import {
  getTeamKv,
  setTeamKv,
  withTeamDb,
  withTeamDbVal,
  loadRoomsDb,
  bumpCronRespawn
} from './lib/team-db.mjs'
import {
  autonomyKey,
  defaultAutonomySettings,
  normalizeAutonomySettings
} from './lib/autonomy-settings.mjs'

export type BuiltinAutonomySettings = {
  enabled: boolean
  taskSource: { kind: string; projectId: string; stateIds: string[] }
  maxConcurrent: number
  lastSeenIssueAt: string | null
  stallMs: number | null
}

export const BUILTIN_AUTONOMY_KEY_PREFIX = 'teamChat.builtin.autonomy.'

export function builtinAutonomyKey(roomId: string): string {
  return BUILTIN_AUTONOMY_KEY_PREFIX + roomId
}

export function getBuiltinAutonomySettings(roomId: string): BuiltinAutonomySettings {
  const stored = withTeamDbVal((db) => getTeamKv(db, builtinAutonomyKey(roomId)), null)
  if (!stored || typeof stored !== 'object') {
    return defaultAutonomySettings()
  }
  return normalizeAutonomySettings(stored)
}

// Bug 18/11 — về 1 store duy nhất: engine worker đọc builtin store (không còn
// plugin storage). Async wrapper giữ parity signature readAutonomySettings.
export async function readBuiltinAutonomySettings(
  roomId: string
): Promise<BuiltinAutonomySettings> {
  return getBuiltinAutonomySettings(roomId)
}

export function setBuiltinAutonomySettings(
  roomId: string,
  patch: Record<string, unknown>
): BuiltinAutonomySettings {
  const prev = getBuiltinAutonomySettings(roomId)
  // Parity panel.html: save path giữ lastSeenIssueAt từ prev (mốc dedupe chỉ
  // tiến) trừ khi patch đích thân mang giá trị mới (poll worker ghi).
  const merged = normalizeAutonomySettings({ ...prev, ...patch })
  if (patch.lastSeenIssueAt === undefined) {
    merged.lastSeenIssueAt = (prev.lastSeenIssueAt ?? null) as string | null
  }
  const written = withTeamDbVal((db) => {
    setTeamKv(db, builtinAutonomyKey(roomId), merged)
    return true
  }, false)
  if (written !== true) {
    // Bug 18/11 — write fail phải surface: withTeamDbVal nuốt lỗi (fallback
    // false); trả merged im lặng = handler ok:true trong khi kv vẫn cũ →
    // panel hiện OFF, poll vẫn chạy theo enabled:true.
    throw new Error(`setBuiltinAutonomySettings: kv write failed ${builtinAutonomyKey(roomId)}`)
  }
  // Bug 18/11 — flip enabled false→true phải bump respawn: room từng disband
  // có marker sleep cron (HOI-57 seam 2) — bumpAt < sleepAt → cronTick trả
  // 'sleep' im lặng vĩnh viễn dù kv enabled:true. Owner bật lại = hành động
  // thức (bumpAt mới hơn sleepAt → cronTick tự clearSleep + force tick).
  if (merged.enabled && !prev.enabled) {
    withTeamDbVal((db) => {
      bumpCronRespawn(db, roomId)
      return true
    }, false)
  }
  return merged
}

/** Key tồn tại thật trong builtin store (khác rơi-về-default khi chưa có). */
export function hasBuiltinAutonomySettings(roomId: string): boolean {
  return withTeamDbVal((db) => getTeamKv(db, builtinAutonomyKey(roomId)) !== null, false)
}

export const AUTONOMY_MIGRATED_FLAG_KEY = 'team.chat.autonomy.migrated'

// fix-settings-unwrap (CEO 14/11): plugin storage.get trả BỌC {value} — parity
// readAutonomySettings.
function unwrapPluginValue(raw: unknown): unknown {
  if (
    raw &&
    typeof raw === 'object' &&
    (raw as Record<string, unknown>).enabled === undefined &&
    (raw as Record<string, unknown>).value !== undefined
  ) {
    return (raw as Record<string, unknown>).value
  }
  return raw
}

// Bug 18/11 — về 1 store duy nhất: worker start, room nào builtin store chưa có
// key mà plugin storage có settings → copy (normalize) sang builtin store, rồi
// đặt flag kv chống re-run. Flag CHỈ đặt khi host còn trả lời được (storage.get
// thành công ≥ 1 lần kể cả miss) — host chết thì lần start kế thử lại.
export async function migratePluginAutonomyToBuiltin(host: {
  call: (method: string, params?: unknown) => Promise<unknown>
}): Promise<number> {
  const migrated = withTeamDbVal((db) => getTeamKv(db, AUTONOMY_MIGRATED_FLAG_KEY) !== null, false)
  if (migrated) {
    return 0
  }
  let rooms: Record<string, { status?: unknown }> = {}
  try {
    withTeamDb((db) => {
      rooms = loadRoomsDb(db) as Record<string, { status?: unknown }>
    })
  } catch {
    return 0
  }
  let copied = 0
  let hostReachable = false
  for (const roomId of Object.keys(rooms)) {
    if (rooms[roomId] && rooms[roomId].status === 'deleted') {
      continue
    }
    if (hasBuiltinAutonomySettings(roomId)) {
      hostReachable = true
      continue
    }
    let raw: unknown = null
    try {
      raw = unwrapPluginValue(await host.call('storage.get', { key: autonomyKey(roomId) }))
      hostReachable = true
    } catch {
      continue
    }
    if (!raw || typeof raw !== 'object') {
      continue
    }
    setBuiltinAutonomySettings(roomId, raw as Record<string, unknown>)
    copied++
  }
  if (hostReachable) {
    withTeamDbVal((db) => {
      setTeamKv(db, AUTONOMY_MIGRATED_FLAG_KEY, { at: Date.now() })
      return true
    }, false)
  }
  return copied
}
