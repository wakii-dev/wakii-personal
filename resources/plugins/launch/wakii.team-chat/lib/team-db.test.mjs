// team-chat.db init — 4 gate bắt buộc của task init DB (plan đã duyệt):
// init idempotent · tail đúng thứ tự · take-command không trả hàng taken ·
// 2 connection ghi đồng thời không deadlock.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb, resolveDbPath, tailMessages, takeCommands, upsertWorker,
  insertMessage, upsertRoom, deleteRoomMessages, deleteWorker, recentPollMessages,
  syncRoomsFromJson, syncWorkersFromJson, insertEvent, appendLedger, enqueueCommand,
  appendMessageDb, readTailDb, readOlderDb, upsertRoomFull, saveRoomsDb, loadRoomsDb,
  saveWorkersDb, loadWorkersDb, withTeamDb, withTeamDbVal, ensureRoom, upsertWorkerFull,
  savePendingAnnounce, listPendingAnnounces, clearPendingAnnounce, claimTicketStateNotified } from './team-db.mjs'
import { ticketNotifKey } from './autonomy-notify.mjs'

let dir

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'team-db-'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

function seedMessage(db, room, sender, text, ts = 1000) {
  db.prepare('INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, ?, ?, ?)')
    .run(room, sender, 'worker', 'text', JSON.stringify({ text }), ts)
}

describe('resolveDbPath — env ORCA_APP_DATA override > platform app data', () => {
  it('env set → team-chat/team-chat.db con của env', () => {
    expect(resolveDbPath('/tmp/appdata-orca', 'darwin', '/h')).toBe(join('/tmp/appdata-orca', 'team-chat', 'team-chat.db'))
    expect(resolveDbPath('', 'darwin', '/h')).toBe(join('/h', 'Library', 'Application Support', 'orca', 'team-chat', 'team-chat.db')) // rỗng = không override
  })

  it('platform mặc định — mac Application Support/orca · win %APPDATA%/orca · linux ~/.config/orca, không chatDir', () => {
    expect(resolveDbPath(undefined, 'darwin', '/Users/u')).toBe(join('/Users/u', 'Library', 'Application Support', 'orca', 'team-chat', 'team-chat.db'))
    expect(resolveDbPath(undefined, 'win32', '/Users/u')).toBe(join(process.env.APPDATA ?? '/Users/u/AppData/Roaming', 'orca', 'team-chat', 'team-chat.db'))
    expect(resolveDbPath(undefined, 'linux', '/Users/u')).toBe(join('/Users/u', '.config', 'orca', 'team-chat', 'team-chat.db'))
  })

  it('linux tôn trọng XDG_CONFIG_HOME · win tôn trọng APPDATA khi có', () => {
    const oldXdg = process.env.XDG_CONFIG_HOME
    const oldAppData = process.env.APPDATA
    process.env.XDG_CONFIG_HOME = '/xdg'
    process.env.APPDATA = '/appdata-roaming'
    try {
      expect(resolveDbPath(undefined, 'linux', '/Users/u')).toBe(join('/xdg', 'orca', 'team-chat', 'team-chat.db'))
      expect(resolveDbPath(undefined, 'win32', '/Users/u')).toBe(join('/appdata-roaming', 'orca', 'team-chat', 'team-chat.db'))
    } finally {
      process.env.XDG_CONFIG_HOME = oldXdg
      process.env.APPDATA = oldAppData
    }
  })
})

describe('initTeamDb', () => {
  it('idempotent — gọi ×2: đủ 9 bảng (8 + schema_migrations, v7 tickets+notified+cancel_reason), version giữ nguyên', () => {
    const path = join(dir, 'idempotent.db')
    initTeamDb(path)
    initTeamDb(path) // lần 2 không lỗi, không nhân đôi
    const db = new DatabaseSync(path) // connection thứ 3 chỉ đọc kiểm chứng
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()
      .map((r) => r.name)
    expect(tables).toEqual(['commands', 'events', 'kv', 'ledger', 'messages', 'rooms', 'schema_migrations', 'sqlite_sequence', 'tickets', 'workers']) // sqlite_sequence = internal của AUTOINCREMENT
    expect(db.prepare('SELECT COUNT(*) c FROM schema_migrations').get().c).toBe(10) // v1..v4 (rooms require worktree) + v5 tickets + v6 notified + v7 depends_on (HOI-41) + v8 issue_url (HOI-43) + v9 canceled rebuild (HOI-45) + v10 priority (HOI-53 mục 2)
    db.close()
  })

  it('pragmas — journal_mode=wal sống qua connection mới, đủ index chốt', () => {
    const path = join(dir, 'pragma.db')
    initTeamDb(path)
    const db = new DatabaseSync(path)
    expect(db.prepare('PRAGMA journal_mode').get().journal_mode).toBe('wal')
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map((r) => r.name)
    expect(indexes).toContain('idx_msg_room_ts')
    expect(indexes).toContain('idx_rooms_wt')
    expect(indexes).toContain('idx_workers_room')
    expect(indexes).toContain('idx_events_room_ts')
    expect(indexes).toContain('idx_ledger_session')
    db.close()
  })
})

describe('tailMessages', () => {
  it('đúng thứ tự insert dù ts trùng ms — id là thứ tự thật', () => {
    const db = initTeamDb(join(dir, 'tail.db'))
    db.prepare("INSERT INTO rooms (id, created_at) VALUES ('r1', 1)").run()
    for (let i = 0; i < 5; i++) seedMessage(db, 'r1', 'w', 'tin ' + i, 1000) // cùng ms
    const tail = tailMessages(db, 'r1', 3)
    expect(tail.map((m) => JSON.parse(m.payload).text)).toEqual(['tin 2', 'tin 3', 'tin 4']) // cũ→mới
    db.close()
  })
})

describe('upsertWorker', () => {
  it('cùng pane ×2 — update hàng cũ, không nhân đôi (hết wipe REG)', () => {
    const db = initTeamDb(join(dir, 'workers.db'))
    upsertWorker(db, { pane: 'term_a', name: 'mason', room: 'dev-cli-test', task: 't1' })
    upsertWorker(db, { pane: 'term_a', name: 'mason', room: 'dev-cli-test', task: 't2' })
    const rows = db.prepare('SELECT * FROM workers').all()
    expect(rows).toHaveLength(1)
    expect(rows[0].task).toBe('t2')
    db.close()
  })
})

describe('takeCommands — at-least-once', () => {
  it('không trả lại hàng taken; FIFO theo id; hết hàng trả rỗng', () => {
    const db = initTeamDb(join(dir, 'commands.db'))
    const enqueue = (action) =>
      db.prepare('INSERT INTO commands (action, payload) VALUES (?, ?)').run(action, '{}')
    enqueue('create-room-a')
    enqueue('create-room-b')
    enqueue('create-room-c')
    const first = takeCommands(db, 2)
    expect(first.map((c) => c.action)).toEqual(['create-room-a', 'create-room-b'])
    const second = takeCommands(db, 2)
    expect(second.map((c) => c.action)).toEqual(['create-room-c']) // hàng taken không quay lại
    expect(takeCommands(db, 2)).toEqual([])
    db.close()
  })
})

describe('2 connection ghi đồng thời', () => {
  it('ghi chéo 2 connection qua WAL — cả 2 hàng vào; lock conflict trả lỗi sau busy_timeout, không treo vô hạn', () => {
    const path = join(dir, 'concurrent.db')
    const db1 = initTeamDb(path)
    const db2 = initTeamDb(path) // connection process "thứ 2" trên cùng file
    expect(db1.prepare('PRAGMA busy_timeout').get().timeout).toBe(5000)
    expect(db2.prepare('PRAGMA busy_timeout').get().timeout).toBe(5000)
    db1.prepare("INSERT INTO rooms (id, created_at) VALUES ('r2', 1)").run()
    // node:sqlite sync — true contention 2 thread không mô phỏng được trong 1
    // thread; kiểm 2 phía: (1) lock conflict Surface là lỗi có hạn (busy_timeout
    // hạ ngắn), không deadlock; (2) ghi chéo connection luân phiên vào được.
    db1.exec('BEGIN IMMEDIATE')
    seedMessage(db1, 'r2', 'w1', 'giữ lock', 2000)
    db2.exec('PRAGMA busy_timeout=100')
    expect(() => seedMessage(db2, 'r2', 'w2', 'đụng lock', 2000)).toThrow() // SQLITE_BUSY có hạn
    db1.exec('COMMIT')
    db2.exec('PRAGMA busy_timeout=5000')
    seedMessage(db2, 'r2', 'w2', 'sau commit', 2000)
    const senders = tailMessages(db2, 'r2', 10).map((m) => m.sender)
    expect(senders).toEqual(['w1', 'w2']) // cả 2 hàng vào đúng thứ tự
    db1.close()
    db2.close()
  })
})

// ── Dual-write CRUD (task_d1f593d88eb0) — mirror helpers trên db tường minh ──

describe('dual-write CRUD', () => {
  it('insertMessage object API — payload JSON {text}, chuẩn hoá from/role/text như JSONL', () => {
    const db = initTeamDb(join(dir, 'crud-msg.db'))
    db.prepare("INSERT INTO rooms (id, created_at) VALUES ('r', 1)").run()
    insertMessage(db, { room: 'r', from: 'mason', role: 'worker', text: 'xin chào', at: 1234 })
    const row = tailMessages(db, 'r')[0]
    expect(row.sender).toBe('mason')
    expect(row.role).toBe('worker')
    expect(JSON.parse(row.payload).text).toBe('xin chào')
    expect(row.ts).toBe(1234)
    db.close()
  })

  it('upsertRoom ×2 — update hàng cũ không nhân đôi; status/feature/repo sống sót', () => {
    const db = initTeamDb(join(dir, 'crud-room.db'))
    upsertRoom(db, { id: 'dev', worktree: '/wt-a', status: 'open', feature: 'dev', repo: 'wakii' })
    upsertRoom(db, { id: 'dev', worktree: '/wt-b', status: 'closed', feature: 'dev', repo: 'wakii' })
    const rows = db.prepare('SELECT * FROM rooms').all()
    expect(rows).toHaveLength(1)
    expect(rows[0].worktree).toBe('/wt-b')
    expect(rows[0].status).toBe('closed')
    db.close()
  })

  it('syncRoomsFromJson — upsert hết + room biến mất khỏi JSON bị mark deleted', () => {
    const db = initTeamDb(join(dir, 'sync-rooms.db'))
    upsertRoom(db, { id: 'stay', status: 'open' })
    upsertRoom(db, { id: 'gone', status: 'open' })
    syncRoomsFromJson(db, { stay: { status: 'open', worktree: '/w' }, neu: { status: 'open', createdAt: 9 } })
    const byId = Object.fromEntries(db.prepare('SELECT id, status FROM rooms').all().map((r) => [r.id, r.status]))
    expect(byId).toEqual({ stay: 'open', gone: 'deleted', neu: 'open' })
    db.close()
  })

  it('syncWorkersFromJson — upsert theo REG + xoá pane biến mất; entry thiếu name/room bỏ qua', () => {
    const db = initTeamDb(join(dir, 'sync-workers.db'))
    upsertWorker(db, { pane: 'term_old', name: 'old', room: 'r' })
    syncWorkersFromJson(db, {
      term_a: { name: 'mason', room: 'r', worktree: '/w', at: 55 },
      term_bad: { worktree: '/w' } // thiếu name → skip
    })
    const rows = db.prepare('SELECT pane, name, hired_at FROM workers').all()
    expect(rows).toHaveLength(1) // old bị xoá (mất khỏi REG), a vào, bad skip (thiếu name/room)
    expect(rows[0].pane).toBe('term_a')
    expect(rows[0].hired_at).toBe(55)
    db.close()
  })

  it('syncWorkersFromJson vòng 2 — pane mất hẳn khỏi REG bị xoá', () => {
    const db = initTeamDb(join(dir, 'sync-workers2.db'))
    syncWorkersFromJson(db, { term_a: { name: 'mason', room: 'r' }, term_b: { name: 'weaver', room: 'r' } })
    syncWorkersFromJson(db, { term_a: { name: 'mason', room: 'r' } })
    expect(db.prepare('SELECT pane FROM workers').all().map((r) => r.pane)).toEqual(['term_a'])
    db.close()
  })

  it('deleteRoomMessages — xoá đúng room, room khác giữ nguyên', () => {
    const db = initTeamDb(join(dir, 'purge.db'))
    for (const r of ['a', 'b']) db.prepare('INSERT INTO rooms (id, created_at) VALUES (?, 1)').run(r)
    insertMessage(db, { room: 'a', from: 'x', role: 'w', text: '1' })
    insertMessage(db, { room: 'b', from: 'x', role: 'w', text: '2' })
    deleteRoomMessages(db, 'a')
    expect(tailMessages(db, 'a')).toEqual([])
    expect(tailMessages(db, 'b')).toHaveLength(1)
    db.close()
  })

  it('deleteWorker — xoá đúng pane', () => {
    const db = initTeamDb(join(dir, 'del-worker.db'))
    upsertWorker(db, { pane: 't1', name: 'a', room: 'r' })
    upsertWorker(db, { pane: 't2', name: 'b', room: 'r' })
    deleteWorker(db, 't1')
    expect(db.prepare('SELECT pane FROM workers').all().map((r) => r.pane)).toEqual(['t2'])
    db.close()
  })

  it('insertEvent + appendLedger (dedup theo session) + enqueueCommand', () => {
    const db = initTeamDb(join(dir, 'misc.db'))
    insertEvent(db, { kind: 'worker.cleaned', room: 'r', pane: 't1', payload: { x: 1 } })
    expect(db.prepare('SELECT COUNT(*) c FROM events').get().c).toBe(1)
    appendLedger(db, { room: 'r', pane: 't1', session: 's1', kind: 'dispatch' })
    appendLedger(db, { room: 'r', pane: 't1', session: 's1', kind: 'dispatch' }) // dedup
    expect(db.prepare('SELECT COUNT(*) c FROM ledger').get().c).toBe(1)
    enqueueCommand(db, 'create-room', { name: 'x' })
    expect(takeCommands(db)[0].action).toBe('create-room')
    db.close()
  })
})

// ── Cutover DB-only seams (CEO 10/11) ──

describe('DB-only seams', () => {
  it('appendMessageDb + readTailDb — shape dòng JSONL cũ, đúng thứ tự at', () => {
    const db = initTeamDb(join(dir, 'seam-tail.db'))
    appendMessageDb(db, { channel: 'r1', worktree: '/wt/r1', from: 'a', role: 'worker', text: 'một', at: 100 })
    appendMessageDb(db, { channel: 'r2', worktree: '/wt/r2', from: 'b', role: 'owner', text: 'hai', at: 200 })
    const lines = readTailDb(db)
    expect(lines.map((l) => JSON.parse(l).text)).toEqual(['một', 'hai'])
    expect(JSON.parse(lines[0])).toEqual({ at: 100, from: 'a', role: 'worker', channel: 'r1', text: 'một' })
    db.close()
  })

  it('readTailDb cap byte — cắt cũ nhất trước, giữ tin mới', () => {
    const db = initTeamDb(join(dir, 'seam-cap.db'))
    for (let i = 0; i < 300; i++) appendMessageDb(db, { channel: 'cap', worktree: '/wt/cap', from: 'u', role: 'w', text: 'x'.repeat(1000), at: 1000 + i })
    const lines = readTailDb(db, 50 * 1024)
    expect(Buffer.byteLength(lines.join('\n'))).toBeLessThanOrEqual(50 * 1024)
    expect(lines.length).toBeLessThan(300)
    expect(JSON.parse(lines[lines.length - 1]).at).toBe(1299) // tin mới nhất còn
    db.close()
  })

  it('readOlderDb — tin cũ hơn beforeAt của đúng room, limit, tăng at', () => {
    const db = initTeamDb(join(dir, 'seam-older.db'))
    for (let i = 0; i < 30; i++) appendMessageDb(db, { channel: 'p', worktree: '/wt/p', from: 'u', role: 'w', text: 'p' + i, at: 1000 + i })
    const older = readOlderDb(db, 'p', 1010, 5).map((l) => JSON.parse(l))
    expect(older.map((m) => m.text)).toEqual(['p5', 'p6', 'p7', 'p8', 'p9'])
    expect(readOlderDb(db, 'p', 1000, 5)).toEqual([])
    expect(readOlderDb(db, 'room-khác', 2000, 5)).toEqual([])
    db.close()
  })

  it('rooms roundtrip — saveRoomsDb/loadRoomsDb giữ meta + cột chuẩn hoá', () => {
    const db = initTeamDb(join(dir, 'seam-rooms.db'))
    saveRoomsDb(db, {
      dev: { feature: 'dev', repo: 'wakii', worktree: '/wt', status: 'open', createdAt: 5, linearIssue: 'HOI-18', mindmap: 'docs/m.wakii' }
    })
    const rooms = loadRoomsDb(db)
    expect(rooms.dev).toEqual({ feature: 'dev', repo: 'wakii', worktree: '/wt', status: 'open', createdAt: 5, linearIssue: 'HOI-18', mindmap: 'docs/m.wakii' })
    // sửa qua upsertRoomFull — meta đè, không nhân đôi
    upsertRoomFull(db, { id: 'dev', status: 'closed', linearIssue: 'HOI-99' })
    const after = loadRoomsDb(db)
    expect(after.dev.status).toBe('closed')
    expect(after.dev.linearIssue).toBe('HOI-99')
    db.close()
  })

  it('workers roundtrip — saveWorkersDb/loadWorkersDb + prune xoá pane mất khỏi REG', () => {
    const db = initTeamDb(join(dir, 'seam-workers.db'))
    saveWorkersDb(db, {
      term_a: { name: 'mason', room: 'r', worktree: '/w', at: 9, repo: 'team' },
      term_b: { name: 'weaver', room: 'r', at: 10 }
    })
    saveWorkersDb(db, { term_a: { name: 'mason', room: 'r', worktree: '/w', at: 9, repo: 'team', endedAt: 99 } }, true)
    const reg = loadWorkersDb(db)
    expect(Object.keys(reg)).toEqual(['term_a'])
    expect(reg.term_a).toMatchObject({ name: 'mason', room: 'r', worktree: '/w', at: 9, repo: 'team', endedAt: 99 })
    db.close()
  })

  it('ensureRoom idempotent — INSERT OR IGNORE không đè status room đã có', () => {
    const db = initTeamDb(join(dir, 'seam-ensure.db'))
    upsertRoom(db, { id: 'x', status: 'closed' })
    ensureRoom(db, 'x', '/wt/x')
    expect(db.prepare('SELECT status FROM rooms WHERE id = ?').get('x').status).toBe('closed')
    db.close()
  })

  it('withTeamDbVal — fn ném lỗi trả fallback, không chết caller', () => {
    const oldApp = process.env.ORCA_APP_DATA
    process.env.ORCA_APP_DATA = join(dir, 'appdata-withteamdbval')
    try {
      expect(withTeamDbVal(() => { throw new Error('x') }, 'fb')).toBe('fb')
      expect(withTeamDbVal((db) => db.prepare('SELECT 1 AS v').get().v)).toBe(1)
    } finally {
      process.env.ORCA_APP_DATA = oldApp
    }
  })

  it('migration v2 — workers có ended_at + meta; init ×2 idempotent', () => {
    const path = join(dir, 'seam-v2.db')
    initTeamDb(path)
    initTeamDb(path)
    const db = new DatabaseSync(path)
    const cols = db.prepare('PRAGMA table_info(workers)').all().map((c) => c.name)
    expect(cols).toContain('ended_at')
    expect(cols).toContain('meta')
    db.close()
  })
})

describe('recentPollMessages — tin 🔄 poll lọc theo ts (HOI-24)', () => {
  function seedPoll(db, text, ts, room = 'orca') {
    upsertRoom(db, { id: room, status: 'open' })
    db.prepare('INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, ?, ?, ?)')
      .run(room, 'system', 'system', 'text', JSON.stringify({ text }), ts)
  }

  it('chỉ trả tin 🔄 poll trong cửa sổ ts, mới nhất trước, decode payload', () => {
    const db = initTeamDb(join(dir, 'poll-msgs.db'))
    seedPoll(db, '🔄 poll: linear 2 ticket mới', 1000) // trước cửa sổ → loại
    seedPoll(db, '🔄 poll: linear 0 mới', 5000)
    seedPoll(db, '🔄 poll: linear 1 mới', 6000)
    seedPoll(db, 'chatter thường', 7000) // không phải poll → loại
    const out = recentPollMessages(db, 'orca', { sinceMs: 3000, limit: 5 })
    expect(out.map((m) => m.text)).toEqual(['🔄 poll: linear 1 mới', '🔄 poll: linear 0 mới'])
    expect(out[0].at).toBe(6000)
    db.close()
  })

  it('limit cap đúng số dòng + room khác không lọt', () => {
    const db = initTeamDb(join(dir, 'poll-msgs-2.db'))
    for (let i = 1; i <= 4; i++) seedPoll(db, '🔄 poll: lần ' + i, 1000 + i)
    seedPoll(db, '🔄 poll: room khác', 9000, 'beta')
    const out = recentPollMessages(db, 'orca', { sinceMs: 0, limit: 2 })
    expect(out).toHaveLength(2)
    expect(out.map((m) => m.text)).toEqual(['🔄 poll: lần 4', '🔄 poll: lần 3'])
    db.close()
  })

  it('không có tin khớp → mảng rỗng (không throw)', () => {
    const db = initTeamDb(join(dir, 'poll-msgs-3.db'))
    expect(recentPollMessages(db, 'orca', { sinceMs: 0, limit: 5 })).toEqual([])
    db.close()
  })
})

describe('pending announce kv — tin 🎟 append fail retry (HOI-24)', () => {
  it('save → list (decode JSON, ticketId từ key) → clear → list rỗng', () => {
    const db = initTeamDb(join(dir, 'pending-announce.db'))
    savePendingAnnounce(db, 'tk-1', 'orca', '🎟 ticket WAK-1 vào room')
    savePendingAnnounce(db, 'tk-2', 'beta', '🎟 ticket WAK-2 vào room')
    const out = listPendingAnnounces(db)
    expect(out).toEqual([
      { ticketId: 'tk-1', room: 'orca', text: '🎟 ticket WAK-1 vào room' },
      { ticketId: 'tk-2', room: 'beta', text: '🎟 ticket WAK-2 vào room' },
    ])
    clearPendingAnnounce(db, 'tk-1')
    expect(listPendingAnnounces(db).map((p) => p.ticketId)).toEqual(['tk-2'])
    db.close()
  })

  it('save đè pending cũ cùng ticket (INSERT OR REPLACE) — không tích đống', () => {
    const db = initTeamDb(join(dir, 'pending-announce-2.db'))
    savePendingAnnounce(db, 'tk-1', 'orca', 'text cũ')
    savePendingAnnounce(db, 'tk-1', 'orca', 'text mới')
    expect(listPendingAnnounces(db)).toHaveLength(1)
    expect(listPendingAnnounces(db)[0].text).toBe('text mới')
    db.close()
  })

  it('claimTicketStateNotified ghi kv key ĐÚNG ticketNotifKey (chống drift HOI-24)', () => {
    const db = initTeamDb(join(dir, 'notif-key.db'))
    expect(claimTicketStateNotified(db, 'tk-9', 'blocked')).toBe(true)
    expect(db.prepare('SELECT value FROM kv WHERE key = ?').get(ticketNotifKey('tk-9', 'blocked')).value).toBe('1')
    expect(claimTicketStateNotified(db, 'tk-9', 'blocked')).toBe(false) // claim lần 2 → false
    db.close()
  })
})
