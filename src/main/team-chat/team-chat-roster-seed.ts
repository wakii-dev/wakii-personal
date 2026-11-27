// Roster mặc định lần cài mới + mirror roster.json mà plugin wakii.team-chat
// (retire 2.3.26 builtin-only) từng ghi mỗi 2s qua registry.mjs mirrorRoster.
// Không còn ai ghi mirror → ensureWorkerBots không có gì để đọc → sidebar Bots
// trống vĩnh viễn trên máy mới. Module này sở hữu việc đó từ main process.
// Sync có chủ đích: ghi qua writeSecureFile, phải land TRƯỚC ensureWorkerBots
// đọc mirror trong cùng startup task (main-process-ready-runtime.ts).
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeSecureFile } from '../../shared/secure-storage/secure-file'
import { unwrapStoredValue } from '../ipc/team-chat-utils'
import type { PluginKvStore } from '../plugins/storage/plugin-storage-store'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'

/** Shape trùng RosterMember của Settings drawer (settings-sections-rows.tsx) —
 *  seeded row render y hệt row user tự thêm; ensureWorkerBots chỉ đọc nm/ti. */
export type TeamChatRosterSeedMember = {
  av: string
  nm: string
  ti: string
  /** SeatId ổn định, sinh 1 lần lúc seed (SF-3 contract: rename không đổi). */
  id: string
  kind: 'worker' | 'captain'
}

/** 7 agent chuẩn theo DEFAULT_ROSTER_AGENTS (kit-install.mjs), title từ bảng
 *  roster README. Id random mỗi lần gọi — caller persist 1 lần rồi thôi. */
export function defaultRosterMembers(): TeamChatRosterSeedMember[] {
  const seat = (
    av: string,
    nm: string,
    ti: string,
    kind: 'worker' | 'captain'
  ): TeamChatRosterSeedMember => ({
    av,
    nm,
    ti,
    id: randomUUID(),
    kind
  })
  return [
    seat(
      '🧭',
      'captain',
      'Receives your feature, runs the pipeline, owns gates and reviews',
      'captain'
    ),
    seat('🔨', 'smith', 'Backend / systems implementation', 'worker'),
    seat('🧵', 'weaver', 'Frontend implementation against the design system', 'worker'),
    seat('⚒️', 'forge', 'DevOps, CI/CD, packaging, release engineering', 'worker'),
    seat(
      '🧱',
      'mason',
      'Tests first: characterization tests, fixtures, acceptance gates',
      'worker'
    ),
    seat('🔭', 'scout', 'Research: codebase exploration, external landscape scans', 'worker'),
    seat('🛡️', 'warden', 'Review and verification — the independent gate before merge', 'worker')
  ]
}

/** Đường dẫn mirror roster.json; WAKII_CLAUDE_HOME thắng, như chuỗi seed startup. */
export function resolveTeamChatRosterMirrorPath(homeDir: string): string {
  return join(process.env.WAKII_CLAUDE_HOME || join(homeDir, '.claude'), 'chat', 'roster.json')
}

/** Seed roster mặc định CHỈ khi slot chưa từng tồn tại (undefined/null sau
 *  unwrap). [] do user chủ động xóa là giá trị hợp lệ — tôn trọng, không re-seed.
 *  Idempotent: lần chạy sau thấy slot đã có → không đụng. */
export function ensureDefaultTeamChatRoster(storage: Pick<PluginKvStore, 'get' | 'set'>): {
  seeded: boolean
  reason?: string
} {
  const current = unwrapStoredValue(storage.get('team.chat.roster'))
  if (current !== undefined && current !== null) {
    return { seeded: false }
  }
  const result = storage.set('team.chat.roster', defaultRosterMembers() as PluginJsonValue)
  if (!result.ok) {
    return { seeded: false, reason: result.error }
  }
  return { seeded: true }
}

/** Ghi mirror từ 3 slot name/roster/settings — port trung thành của
 *  mirrorRoster (registry.mjs:22-61): cùng default, cùng falsy-fallback
 *  (concurrency 0 → 3), members pass-through, bỏ ghi khi nội dung không đổi
 *  (cache in-memory xưa thành so bytes file), cùng bytes `JSON + '\n'`.
 *  Bỏ phần đã chết: wakii.yaml merge + rooms.json symlink (0 caller).
 *  Trả true khi đã ghi, false khi bỏ qua vì không đổi; lỗi IO propagate cho
 *  caller bắt + warn (best-effort như poller cũ). */
export function writeTeamChatRosterMirror(deps: {
  storage: Pick<PluginKvStore, 'get'>
  rosterPath: string
}): boolean {
  // Đọc tolerant như prev-map của setAppSettings (parity handlers): slot object
  // có thể là envelope {value:X} (writer chuẩn) hoặc raw object (setAppSettings
  // ghi raw — unwrap bỏ mất). String/array pass-through unchanged.
  const readSlot = (key: string): unknown => {
    const raw = deps.storage.get(key)
    const unwrapped = unwrapStoredValue(raw)
    if (unwrapped && typeof unwrapped === 'object' && !Array.isArray(unwrapped)) {
      return unwrapped
    }
    if (raw && typeof raw === 'object' && !Array.isArray(raw) && !('value' in raw)) {
      return raw
    }
    return unwrapped
  }
  const name = readSlot('team.chat.name')
  const roster = readSlot('team.chat.roster')
  const settings = readSlot('team.chat.settings')
  const sett =
    settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : null
  const data = {
    ceo: (typeof name === 'string' && name) || 'CEO',
    concurrency:
      (sett &&
        typeof (sett as { concurrency?: unknown }).concurrency === 'number' &&
        (sett as { concurrency?: number }).concurrency) ||
      3,
    defaultProvider:
      (sett &&
        typeof (sett as { defaultProvider?: unknown }).defaultProvider === 'string' &&
        (sett as { defaultProvider?: string }).defaultProvider) ||
      'claude',
    members: Array.isArray(roster) ? roster : []
  }
  const serialized = `${JSON.stringify(data)}\n`
  let existing = ''
  try {
    existing = readFileSync(deps.rosterPath, 'utf8')
  } catch {
    // Chưa có file → ghi mới
  }
  if (serialized === existing) {
    return false
  }
  writeSecureFile(deps.rosterPath, serialized)
  return true
}
