// Spec 2026-12-24 — worktree luôn đi kèm room team-chat (bất biến, B chốt).
// room id = tên worktree (basename), cùng quy tắc slug với IPC createRoom
// (team-chat-room-create) — room tạo từ menu hay từ worktree.create dùng chung
// MỘT id, watchdog agentos INV worktree_stale soi room thiếu theo quy ước này.
import { basename } from 'node:path'
import { ensureRoom } from './team-db.mjs'

/** room id = tên worktree (basename), chỉ giữ [a-zA-Z0-9._-] — kv/room id an toàn. */
export function roomIdForWorktree(worktree: string): string {
  const base = basename(worktree.replace(/\\/g, '/')).trim()
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, '')
  return (cleaned || 'room').slice(0, 60)
}

/** Idempotent (INSERT OR IGNORE trong ensureRoom): worktree đã có room → no-op. */
export function ensureRoomForWorktree(db: unknown, worktree: string): void {
  ensureRoom(db, roomIdForWorktree(worktree), worktree)
}
