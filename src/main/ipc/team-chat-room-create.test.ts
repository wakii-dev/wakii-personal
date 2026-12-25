// IPC 'Tạo room team-chat' từ context menu worktree — INSERT thẳng rooms table
// app DB (không qua plugin invokeCommand — plugin disabled). Pattern electron
// mock: team-chat.test.ts; env tmp: team-chat-worker-test-env (đọc-first import).
import '../team-chat/team-chat-worker-test-env'
import type { BotController } from '../bots/bot-controller'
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

describe('teamChat:createRoom — room gắn group (meta.groupId) + seeding ghế roster', () => {
  it('tạo room từ group: id=slug tên group · worktree "" · meta {groupId, groupName}', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')

    const result = mod.handleTeamChatCreateRoom({ groupId: 'group-1', groupName: 'Platform' })

    expect(result).toEqual({ ok: true, room: 'platform', existed: false })
    const rows = await withTeamDbVal((db) => roomRows(db), [])
    const row = rows.find((entry) => entry.id === 'platform')
    expect(row?.worktree).toBe('')
    expect(JSON.parse(row?.meta ?? '{}')).toEqual({ groupId: 'group-1', groupName: 'Platform' })
  })

  it('group đã có room: existed=true, không ghi đè meta', async () => {
    const second = mod.handleTeamChatCreateRoom({ groupId: 'group-1', groupName: 'Platform' })

    expect(second).toEqual({ ok: true, room: 'platform', existed: true })
  })

  it('listRoomsByGroup: chỉ trả room có meta.groupId khớp', async () => {
    expect(mod.handleTeamChatListRoomsByGroup({ groupId: 'group-1' })).toEqual({
      ok: true,
      rooms: [{ id: 'platform', worktree: '' }]
    })
    expect(mod.handleTeamChatListRoomsByGroup({ groupId: 'group-other' })).toEqual({
      ok: true,
      rooms: []
    })
    expect(mod.handleTeamChatListRoomsByGroup(undefined)).toEqual({ ok: true, rooms: [] })
  })

  it('seeding ghế: chỉ member roster có groupId khớp, map bot có sẵn theo tên, không tạo bot mới', async () => {
    const { upsertRosterMember } = await import('../team-chat/company-roster')
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')

    upsertRosterMember({
      id: 'm-smith',
      name: 'Smith',
      role: 'worker',
      skillIds: [],
      groupId: 'group-2'
    })
    upsertRosterMember({
      id: 'm-weaver',
      name: 'Weaver',
      role: 'worker',
      skillIds: [],
      groupId: 'group-2'
    })
    upsertRosterMember({
      id: 'm-scout',
      name: 'Scout',
      role: 'worker',
      skillIds: [],
      groupId: 'group-other'
    })

    const botsStub = {
      enabled: () => true,
      // Smith có bot (adopt theo tên), Weaver chưa có bot — bỏ qua, KHÔNG tạo.
      list: () =>
        [{ id: 'bot-smith', name: 'Smith' }] as unknown as ReturnType<BotController['list']>
    }
    const result = mod.handleTeamChatCreateRoom(
      { groupId: 'group-2', groupName: 'Web' },
      () => botsStub
    )

    expect(result).toEqual({ ok: true, room: 'web', existed: false })
    const seats = await withTeamDbVal(
      (db) =>
        (db as { prepare: (sql: string) => { all: () => { key: string; value: string }[] } })
          .prepare("SELECT key, value FROM kv WHERE key LIKE 'team.chat.botseat.%'")
          .all(),
      []
    )
    expect(seats).toEqual([
      { key: 'team.chat.botseat.web.smith', value: JSON.stringify('bot-smith') }
    ])
  })

  it('seeding bot qua roster-import-<botId>: member rename vẫn trỏ đúng bot', async () => {
    const { upsertRosterMember } = await import('../team-chat/company-roster')
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')

    upsertRosterMember({
      id: 'roster-import-bot-forge',
      name: 'Forge Renamed',
      role: 'worker',
      skillIds: [],
      groupId: 'group-3'
    })

    mod.handleTeamChatCreateRoom({ groupId: 'group-3', groupName: 'Infra' }, () => ({
      enabled: () => true,
      list: () =>
        [{ id: 'bot-forge', name: 'Forge' }] as unknown as ReturnType<BotController['list']>
    }))

    const seats = await withTeamDbVal(
      (db) =>
        (db as { prepare: (sql: string) => { all: () => { key: string; value: string }[] } })
          .prepare("SELECT key, value FROM kv WHERE key LIKE 'team.chat.botseat.infra.%'")
          .all(),
      []
    )
    expect(seats).toContainEqual({
      key: 'team.chat.botseat.infra.forge-renamed',
      value: JSON.stringify('bot-forge')
    })
  })

  it('worktree thiếu + không groupId → ok:false (không room floating)', async () => {
    expect(mod.handleTeamChatCreateRoom({ groupId: '   ' })).toEqual({ ok: false })
  })
})

// (tk_bb6e84ea7f / GH #234) seed ghế captain mặc định cho room worktree/plain
describe('seedDefaultRoomSeats — room mới không trống (GH #234)', () => {
  const bots = {
    enabled: () => true,
    list: () => [
      { id: 'bot-agentos', name: 'AgentOS' },
      { id: 'bot-wakii', name: 'Wakii' }
    ]
  } as unknown as Pick<BotController, 'enabled' | 'list'>

  it('room mới → ghế captain seed ngay sau create, map bot đại diện đầu', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')
    const { getBotSeatBotId } = await import('../team-chat/bot-seat-map')

    const result = mod.handleTeamChatCreateRoom({ worktree: '/repo/feature-seed' }, () => bots)

    expect(result).toEqual({ ok: true, room: 'feature-seed', existed: false })
    const seat = await withTeamDbVal(() => getBotSeatBotId('feature-seed', 'captain'), null)
    expect(seat).toBe('bot-agentos') // bot đầu tiên = đại diện dự án
  })

  it('idempotent: create lại (existed) không đổi ghế đã có', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')
    const { setBotSeat, getBotSeatBotId } = await import('../team-chat/bot-seat-map')

    setBotSeat('feature-seed', 'captain', 'bot-wakii') // ghế có sẵn từ seed trước
    mod.handleTeamChatCreateRoom({ worktree: '/repo/feature-seed' }, () => bots)

    const seat = await withTeamDbVal(() => getBotSeatBotId('feature-seed', 'captain'), null)
    expect(seat).toBe('bot-wakii') // không ghi đè ghế hiện có
  })

  it('bots disabled → không seed', async () => {
    const { withTeamDbVal } = await import('../team-chat/lib/team-db.mjs')
    const { getBotSeatBotId } = await import('../team-chat/bot-seat-map')

    const result = mod.handleTeamChatCreateRoom({ worktree: '/repo/feature-noseed' }, () => ({
      enabled: () => false,
      list: () => []
    }))
    expect(result).toEqual({ ok: true, room: 'feature-noseed', existed: false })
    const seat = await withTeamDbVal(() => getBotSeatBotId('feature-noseed', 'captain'), null)
    expect(seat).toBeNull()
  })
})
