// SF-5 — builtin tick consumes the team.chat.roomCmd slot (parity plugin
// main.mjs:1552-1655). The panel's roomCmd IPC handler writes the slot; with
// the plugin tick flipped off (SF-3) nothing consumed it, so the "Tạo room"
// button was dead (CEO 19/11). Builtin keeps it DB-only: rooms live in the
// rooms table (upsertRoom), messages via insertMessage — no plugin rooms.json.
// Worktree policy: args.repo path-like → use directly; otherwise keep the
// existing room's worktree (no orca CLI spawn, no floating-room overwrite).
import {
  deleteRoomHard,
  insertMessage,
  loadRoomsDb,
  upsertRoom,
  withTeamDb
} from './lib/team-db.mjs'
import type { TeamChatStorageBridge } from './team-chat-protocol'
import { unwrapStoredValue } from './team-chat-worker-autonomy-shared'
import { setBuiltinAutonomySettings } from './builtin-autonomy-settings'

type RoomCmdReq = {
  at?: unknown
  action?: unknown
  room?: unknown
  repo?: unknown
  meta?: unknown
}

type RoomRow = Record<string, unknown>

// Columns of the rooms table — everything else in a loaded room is meta JSON.
const ROOM_FIXED_KEYS = new Set(['id', 'feature', 'repo', 'worktree', 'status', 'createdAt'])
// Metadata keys Wakii edits from settings (plugin main.mjs update branch).
const ROOM_META_KEYS = [
  'name',
  'description',
  'worktree',
  'ticket',
  'linearIssue',
  'files',
  'artifacts',
  'plan',
  'mindmap',
  'repo',
  'run'
]

// Parity plugin create branch: strip diacritics + slugify ('Đà Nẵng' → 'da-nang').
function normalizeRoomName(raw: string): string {
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// Absolute filesystem path (POSIX or Windows drive) → usable as worktree.
function isPathLike(s: string): boolean {
  return /^([a-zA-Z]:)?\//.test(s)
}

// HOI-66 — displayName worktree theo heuristic publishProjects (plugin
// registry.mjs): segment /workspaces/<name>/, fallback basename cuối.
function worktreeDisplayName(p: string): string {
  const s = p.replace(/\\/g, '/')
  const m = s.match(/\/workspaces\/([^/]+)\//)
  return (m ? m[1] : s.split('/').findLast(Boolean)) || ''
}

// Rebuild the meta JSON column from a loaded room (loadRoomsDb spreads meta
// into top-level keys; everything outside the fixed columns goes back).
function metaJson(row: RoomRow): string {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    if (!ROOM_FIXED_KEYS.has(k) && v !== null && v !== undefined) {
      out[k] = v
    }
  }
  return JSON.stringify(out)
}

function saveRoom(db: unknown, row: RoomRow): void {
  upsertRoom(db, {
    id: String(row.id),
    worktree: (row.worktree as string) ?? null,
    status: (row.status as string) ?? 'open',
    feature: (row.feature as string) ?? null,
    repo: (row.repo as string) ?? null,
    meta: metaJson(row),
    created_at: (row.createdAt as number) ?? Date.now()
  })
}

async function consumeRoomCmd(
  bridge: TeamChatStorageBridge,
  state: { lastRoomCmdAt: number }
): Promise<void> {
  const req = unwrapStoredValue(await bridge.get('team.chat.roomCmd'))
  if (!req || typeof req !== 'object') {
    return
  }
  const rc = req as RoomCmdReq
  // chống re-consume: mỗi slot at chỉ xử lý 1 lần (plugin lastRoomCmdAt parity)
  if (typeof rc.at !== 'number' || rc.at === state.lastRoomCmdAt) {
    return
  }
  const action = String(rc.action || '')
  const repoRaw = typeof rc.repo === 'string' && rc.repo ? rc.repo : 'team'
  const wtPath = isPathLike(repoRaw) ? repoRaw : null
  let room = typeof rc.room === 'string' ? rc.room.trim() : ''
  // HOI-66 template (a) — create từ worktree mà user không chỉ định room:
  // tên mặc định = displayName của worktree nguồn.
  if (!room && action === 'create' && wtPath) {
    room = worktreeDisplayName(wtPath)
  }
  if (!room) {
    return
  }
  state.lastRoomCmdAt = rc.at
  try {
    if (action === 'create') {
      const id = normalizeRoomName(room)
      if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(id)) {
        throw new Error('tên room không hợp lệ (sau chuẩn hoá vẫn rỗng — dùng ký tự a-z 0-9)')
      }
      const feature = id.includes('-') ? id.split('-').slice(1).join('-') : id
      withTeamDb((db: unknown) => {
        const rooms = loadRoomsDb(db)
        const existing = rooms[id]
        if (existing && existing.status !== 'deleted') {
          // Trùng tên room đang mở: open lại — không duplicate, KHÔNG clobber
          // worktree gốc, không xoá metadata (ruling task 19/11).
          saveRoom(db, {
            ...existing,
            id,
            status: 'open',
            worktree: existing.worktree ?? wtPath ?? null,
            repo: existing.repo ?? (wtPath ? null : repoRaw.toLowerCase())
          })
        } else {
          saveRoom(db, {
            id,
            status: 'open',
            feature,
            repo: repoRaw.toLowerCase(),
            worktree: wtPath
          })
          if (wtPath) {
            // HOI-66 template (c) — room từ worktree seed settings autonomy
            // mặc định (enabled OFF + maxConcurrent 6) ngay lúc tạo.
            setBuiltinAutonomySettings(id, {})
          }
          insertMessage(db, {
            room: id,
            from: 'captain',
            role: 'captain',
            text: `🏁 Room #${id} mở — đang tạo worktree cho room…`,
            at: Date.now()
          })
        }
      })
    } else if (action === 'update') {
      const meta = rc.meta && typeof rc.meta === 'object' ? (rc.meta as RoomRow) : {}
      withTeamDb((db: unknown) => {
        const cur = loadRoomsDb(db)[room] ?? {
          feature: room,
          status: 'open',
          createdAt: Date.now()
        }
        const merged: RoomRow = { ...cur, id: room }
        for (const k of ROOM_META_KEYS) {
          if (meta[k] !== undefined) {
            merged[k] = String(meta[k]).slice(0, 2000)
          }
        }
        saveRoom(db, merged)
      })
    } else if (action === 'close' || action === 'open') {
      withTeamDb((db: unknown) => {
        const cur = loadRoomsDb(db)[room]
        if (cur) {
          saveRoom(db, { ...cur, id: room, status: action === 'close' ? 'closed' : 'open' })
        }
      })
    } else if (action === 'delete') {
      // CEO 10/11: xoá room = XOÁ HOÀN TOÀN — messages + row (không soft-delete).
      withTeamDb((db: unknown) => deleteRoomHard(db, room))
    }
  } finally {
    // publishRooms trong tick sau consume sẽ thấy rooms DB đổi → team.chat.rooms
    await bridge.set('team.chat.roomCmd', null).catch(() => {})
  }
}

export { consumeRoomCmd }
