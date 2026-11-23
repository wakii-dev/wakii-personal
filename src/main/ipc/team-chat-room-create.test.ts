// IPC 'Tạo room team-chat' từ context menu worktree — INSERT thẳng rooms table
// app DB (không qua plugin invokeCommand — plugin disabled). Pattern electron
// mock: team-chat.test.ts; env tmp: team-chat-worker-test-env (đọc-first import).
import '../team-chat/team-chat-worker-test-env'
import type * as RoomCreate from './team-chat-room-create'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const handlers = new Map<string, (event: unknown, args?: unknown) => unknown>()

vi.mock('electron', () => ({
  ipcMain: {
    removeHandler: vi.fn((channel: string) => handlers.delete(channel)),
    handle: vi.fn((channel: string, handler: (event: unknown, args?: unknown) => unknown) =>
      handlers.set(channel, handler)
    )
  }
}))

type RoomRow = { id: string; worktree: string | null; status: string; meta: string | null }

async function roomRows(db: unknown): Promise<RoomRow[]> {
  return (db as { prepare: (sql: string) => { all: () => RoomRow[] } })
    .prepare('SELECT id, worktree, status, meta FROM rooms ORDER BY id')
    .all()
}

let mod: typeof RoomCreate

beforeAll(async () => {
  mod = await import('./team-chat-room-create')
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('teamChat:createRoom — INSERT OR IGNORE rooms app DB, bỏ qua plugin', () => {
  it('tạo mới: row rooms id=tên worktree · worktree path · status open · ok existed=false', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')

    const result = mod.handleTeamChatCreateRoom({ worktree: '/repo/feature-alpha' })

    expect(result).toEqual({ ok: true, room: 'feature-alpha', existed: false })
    const rows = await withTeamDbVal((db) => roomRows(db), [])
    expect(rows).toEqual([
      { id: 'feature-alpha', worktree: '/repo/feature-alpha', status: 'open', meta: '{}' }
    ])
  })

  it('tạo trùng id lần 2: ok, không lỗi, vẫn đúng 1 row (INSERT OR IGNORE)', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')

    const first = mod.handleTeamChatCreateRoom({ worktree: '/repo/feature-beta' })
    const second = mod.handleTeamChatCreateRoom({ worktree: '/other-path/feature-beta' })

    expect(first).toEqual({ ok: true, room: 'feature-beta', existed: false })
    expect(second).toEqual({ ok: true, room: 'feature-beta', existed: true })
    const rows = await withTeamDbVal((db) => roomRows(db), [])
    expect(rows.filter((row) => row.id === 'feature-beta')).toHaveLength(1)
  })

  it('meta linearIssue: JSON đọc ngược đúng {linearIssue}', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')

    const result = mod.handleTeamChatCreateRoom({
      worktree: '/repo/hoi79-dag',
      linearIssue: 'HOI-79'
    })

    expect(result).toEqual({ ok: true, room: 'hoi79-dag', existed: false })
    const rows = await withTeamDbVal((db) => roomRows(db), [])
    expect(rows.find((row) => row.id === 'hoi79-dag')?.meta).toBe(
      JSON.stringify({ linearIssue: 'HOI-79' })
    )
  })

  it('worktree thiếu/sai kiểu → {ok:false}, không ghi DB', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')

    expect(mod.handleTeamChatCreateRoom(undefined)).toEqual({ ok: false })
    expect(mod.handleTeamChatCreateRoom({ worktree: 42 })).toEqual({ ok: false })
    expect(mod.handleTeamChatCreateRoom({ worktree: '   ' })).toEqual({ ok: false })
    const rows = await withTeamDbVal((db) => roomRows(db), [])
    expect(rows).toHaveLength(3) // alpha, beta, hoi79-dag từ các test trên
  })

  it('listRoomsByWorktree: trả room gắn worktree path (pre-check menu item)', async () => {
    const rooms = mod.handleTeamChatListRoomsByWorktree({ worktree: '/repo/feature-alpha' })

    expect(rooms).toEqual({
      ok: true,
      rooms: [{ id: 'feature-alpha', worktree: '/repo/feature-alpha' }]
    })
    expect(mod.handleTeamChatListRoomsByWorktree({ worktree: '/repo/nope' })).toEqual({
      ok: true,
      rooms: []
    })
  })
})
