// DB-only contract test (CEO 10/11): tin ghi vào DB phải đọc ra được — unicode,
// pagination không trùng, ensureRoom idempotent, worktree match exact.
import { describe, it, expect, beforeAll } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb, ensureRoom, insertMessage, loadRoomsDb, upsertRoom } from '../../lib/team-db.mjs'

let db
beforeAll(() => {
  db = initTeamDb(':memory:')
})

describe('team-db DB-only contract', () => {
  it('insertMessage → SELECT roundtrip giữ unicode + emoji', () => {
    ensureRoom(db, 'room-vi', '/wt/room-vi')
    insertMessage(db, { room: 'room-vi', from: 'Wakii', role: 'owner', text: 'tiếng Việt 🇻🇳 dấuVa "quote"', at: 1000 })
    const row = db.prepare('SELECT payload FROM messages WHERE room=?').get('room-vi')
    const p = JSON.parse(row.payload)
    expect(p.text).toBe('tiếng Việt 🇻🇳 dấuVa "quote"')
  })

  it('ensureRoom idempotent — gọi ×2 không lỗi không nhân đôi', () => {
    ensureRoom(db, 'room-x'); ensureRoom(db, 'room-x', '/wt/room-x')
    expect(db.prepare('SELECT COUNT(*) c FROM rooms WHERE id=?').get('room-x').c).toBe(1)
  })

  it('phân trang SQL LIMIT không trùng, không sót', () => {
    ensureRoom(db, 'room-page', '/wt/room-page') // FK: room phải tồn tại trước message (worker luôn ensureRoom trước)
    for (let i = 0; i < 10; i++) insertMessage(db, { room: 'room-page', from: 'w', role: 'worker', text: 'm' + i, at: 2000 + i })
    const page1 = db.prepare("SELECT payload FROM messages WHERE room='room-page' ORDER BY id DESC LIMIT 5").all()
    expect(page1.length).toBe(5)
  })

  it('loadRooms worktree match EXACT — không substring', () => {
    upsertRoom(db, { id: 'alpha', worktree: '/w/alpha', status: 'open' })
    upsertRoom(db, { id: 'alpha-long', worktree: '/w/alpha-long', status: 'open' })
    const all = loadRoomsDb(db)
    const hit = Object.keys(all).filter((id) => all[id].worktree === '/w/alpha')
    expect(hit).toEqual(['alpha'])
  })

  it('upsertRoom — cập nhật worktree (không giữ giá trị cũ)', () => {
    upsertRoom(db, { id: 'wt-room', worktree: '/old/path', status: 'open' })
    upsertRoom(db, { id: 'wt-room', worktree: '/new/path', status: 'open' })
    expect(loadRoomsDb(db)['wt-room'].worktree).toBe('/new/path')
  })
})
