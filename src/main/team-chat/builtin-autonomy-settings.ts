// HOI-59 SF-4 — builtin autonomy settings store: kv table của team-chat.db,
// key riêng `teamChat.builtin.autonomy.<room>` — KHÔNG đụng key plugin
// `team.chat.autonomy.<room>` trong plugins-data (spec SF-4). Shape settings
// dùng normalizeAutonomySettings của plugin (verbatim copy) để parity.
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'
import { defaultAutonomySettings, normalizeAutonomySettings } from './lib/autonomy-settings.mjs'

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
  if (!stored || typeof stored !== 'object') return defaultAutonomySettings()
  return normalizeAutonomySettings(stored)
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
  withTeamDbVal((db) => {
    setTeamKv(db, builtinAutonomyKey(roomId), merged)
    return true
  }, false)
  return merged
}
