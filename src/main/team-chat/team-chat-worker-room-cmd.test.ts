// Bug CEO 19/11 — nút Tạo room vô hiệu: renderer chỉ ghi slot
// `team.chat.roomCmd`, consumer duy nhất là plugin tick (đã chết từ SF-3
// builtin mode). Builtin tick giờ consume qua consumeRoomCmd (SF-5 sớm).
// Contract test trên DB tạm THẬT: create (mới + trùng tên), close/open,
// delete hard, slot clear + chống re-consume.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { consumeRoomCmd } from './team-chat-worker-room-cmd'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

function fakeBridge(seed: Record<string, unknown> = {}): {
  store: Map<string, unknown>
  get: (key: string) => Promise<unknown>
  set: (key: string, value: unknown) => Promise<void>
  deleteKey: (key: string) => Promise<void>
  keys: () => Promise<string[]>
} {
  const store = new Map<string, unknown>(Object.entries(seed))
  return {
    store,
    get: async (key: string) => (store.has(key) ? { value: store.get(key) } : { value: null }),
    set: async (key: string, value: unknown) => {
      store.set(key, value)
    },
    deleteKey: async (key: string) => {
      store.delete(key)
    },
    keys: async () => [...store.keys()]
  }
}

type TestDbRow = Record<string, unknown>
type TeamDbModule = {
  withTeamDb: (
    fn: (db: {
      prepare: (sql: string) => {
        run: (...p: unknown[]) => unknown
        get: (...p: unknown[]) => TestDbRow | undefined
        all: (...p: unknown[]) => TestDbRow[]
      }
    }) => void
  ) => void
  upsertRoom: (db: unknown, r: { id: string; worktree?: string; status?: string }) => void
}

async function seedRoom(id: string, worktree = '/tmp/wt'): Promise<void> {
  const teamDb = (await import('./lib/team-db.mjs')) as TeamDbModule
  teamDb.withTeamDb((db) => {
    teamDb.upsertRoom(db, { id, worktree, status: 'open' })
  })
}

async function dbAll(sql: string, params: unknown[] = []): Promise<TestDbRow[]> {
  const teamDb = (await import('./lib/team-db.mjs')) as TeamDbModule
  let rows: TestDbRow[] = []
  teamDb.withTeamDb((db) => {
    rows = db.prepare(sql).all(...params)
  })
  return rows
}

describe('builtin consume slot team.chat.roomCmd (SF-5 sớm, plugin parity)', () => {
  it('action=create → rooms DB có room (worktree từ repo path) + slot clear + tin ACK', async () => {
    const bridge = fakeBridge({
      'team.chat.roomCmd': { at: 1001, action: 'create', room: 'wt-room', repo: '/tmp/proj-wt' }
    })
    await consumeRoomCmd(bridge, { lastRoomCmdAt: 0 })
    const rows = await dbAll('SELECT id, worktree, status FROM rooms WHERE id = ?', ['wt-room'])
    expect(rows).toHaveLength(1)
    expect(rows[0].worktree).toBe('/tmp/proj-wt')
    expect(rows[0].status).toBe('open')
    expect(bridge.store.get('team.chat.roomCmd')).toBeNull()
    const msgs = await dbAll('SELECT sender FROM messages WHERE room = ?', ['wt-room'])
    expect(msgs.length).toBeGreaterThan(0)
  })

  it('create trùng tên → không clobber worktree, status open, không duplicate', async () => {
    await seedRoom('dup-room', '/tmp/wt-goc')
    const bridge = fakeBridge({
      'team.chat.roomCmd': { at: 1002, action: 'create', room: 'dup-room', repo: '/tmp/repo-khac' }
    })
    await consumeRoomCmd(bridge, { lastRoomCmdAt: 0 })
    const rows = await dbAll('SELECT id, worktree, status FROM rooms WHERE id = ?', ['dup-room'])
    expect(rows).toHaveLength(1)
    expect(rows[0].worktree).toBe('/tmp/wt-goc')
    expect(rows[0].status).toBe('open')
    expect(bridge.store.get('team.chat.roomCmd')).toBeNull()
  })

  it('action=close rồi open → status closed rồi open (parity tab mờ giữ lịch sử)', async () => {
    await seedRoom('life-room')
    await consumeRoomCmd(
      fakeBridge({ 'team.chat.roomCmd': { at: 1003, action: 'close', room: 'life-room' } }),
      {
        lastRoomCmdAt: 0
      }
    )
    expect((await dbAll('SELECT status FROM rooms WHERE id = ?', ['life-room']))[0]?.status).toBe(
      'closed'
    )
    await consumeRoomCmd(
      fakeBridge({ 'team.chat.roomCmd': { at: 1004, action: 'open', room: 'life-room' } }),
      {
        lastRoomCmdAt: 0
      }
    )
    expect((await dbAll('SELECT status FROM rooms WHERE id = ?', ['life-room']))[0]?.status).toBe(
      'open'
    )
  })

  it('action=delete → xoá hard room + tin (không hoàn tác)', async () => {
    await seedRoom('die-room')
    await consumeRoomCmd(
      fakeBridge({ 'team.chat.roomCmd': { at: 1005, action: 'delete', room: 'die-room' } }),
      {
        lastRoomCmdAt: 0
      }
    )
    expect(await dbAll('SELECT id FROM rooms WHERE id = ?', ['die-room'])).toHaveLength(0)
  })

  // HOI-66 — template khi tạo room TỪ worktree: tên mặc định = displayName
  // worktree khi user không chỉ định room; seed settings autonomy mặc định
  // (OFF + maxConcurrent 6) vào kv builtin. Không worktree nguồn → hành vi cũ.
  it('create từ worktree KHÔNG room → tên = displayName worktree + seed autonomy default', async () => {
    const bridge = fakeBridge({
      'team.chat.roomCmd': { at: 2001, action: 'create', repo: '/x/workspaces/hoi66-wt/repo' }
    })
    await consumeRoomCmd(bridge, { lastRoomCmdAt: 0 })
    const rows = await dbAll('SELECT id, worktree FROM rooms WHERE id = ?', ['hoi66-wt'])
    expect(rows).toHaveLength(1)
    expect(rows[0].worktree).toBe('/x/workspaces/hoi66-wt/repo')
    const kv = await dbAll('SELECT value FROM kv WHERE key = ?', [
      'teamChat.builtin.autonomy.hoi66-wt'
    ])
    expect(kv).toHaveLength(1)
    const settings = JSON.parse(String(kv[0].value))
    expect(settings.enabled).toBe(false)
    expect(settings.maxConcurrent).toBe(6)
  })

  it('create từ worktree CÓ room → worktree + seed autonomy, tên user giữ nguyên', async () => {
    const bridge = fakeBridge({
      'team.chat.roomCmd': { at: 2002, action: 'create', room: 'my-room-66', repo: '/tmp/wt-src' }
    })
    await consumeRoomCmd(bridge, { lastRoomCmdAt: 0 })
    const rows = await dbAll('SELECT id, worktree FROM rooms WHERE id = ?', ['my-room-66'])
    expect(rows).toHaveLength(1)
    expect(rows[0].worktree).toBe('/tmp/wt-src')
    const kv = await dbAll('SELECT value FROM kv WHERE key = ?', [
      'teamChat.builtin.autonomy.my-room-66'
    ])
    expect(kv).toHaveLength(1)
    expect(JSON.parse(String(kv[0].value)).enabled).toBe(false)
  })

  it('create KHÔNG worktree nguồn → hành vi cũ: worktree null, không seed kv autonomy', async () => {
    const bridge = fakeBridge({
      'team.chat.roomCmd': { at: 2003, action: 'create', room: 'plain-66' }
    })
    await consumeRoomCmd(bridge, { lastRoomCmdAt: 0 })
    const rows = await dbAll('SELECT id, worktree FROM rooms WHERE id = ?', ['plain-66'])
    expect(rows).toHaveLength(1)
    expect(rows[0].worktree).toBeNull()
    expect(
      await dbAll('SELECT value FROM kv WHERE key = ?', ['teamChat.builtin.autonomy.plain-66'])
    ).toHaveLength(0)
  })

  it('slot rỗng → no-op; at trùng lastRoomCmdAt → không re-run cùng lệnh', async () => {
    const bridge = fakeBridge({})
    await consumeRoomCmd(bridge, { lastRoomCmdAt: 0 })
    expect(bridge.store.has('team.chat.roomCmd')).toBe(false)

    await seedRoom('once-room')
    const seeded = fakeBridge({
      'team.chat.roomCmd': { at: 1006, action: 'close', room: 'once-room' }
    })
    const state = { lastRoomCmdAt: 1006 } // đã xử lý at này → no-op
    await consumeRoomCmd(seeded, state)
    expect((await dbAll('SELECT status FROM rooms WHERE id = ?', ['once-room']))[0]?.status).toBe(
      'open'
    )
  })
})
