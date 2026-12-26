// HOI-54 — room search full-text (LIKE escape trên json_extract '$.text').
// DB path qua ORCA_APP_DATA — set TRƯỚC khi import (singleton connection).
import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let home
let searchMessages
let initTeamDb
let ensureRoom
let insertMessage

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'team-db-search-'))
  process.env.ORCA_APP_DATA = home
  process.env.HOME = home
  ;({ searchMessages } = await import('./team-db.mjs'))
  ;({ initTeamDb, ensureRoom, insertMessage } = await import('./team-db.mjs'))
})

afterAll(() => { try { rmSync(home, { recursive: true, force: true }) } catch { /* best-effort */ } })

const db = () => {
  const d = initTeamDb()
  const seed = (room, from, text, at) => {
    ensureRoom(d, room, `/wt/${  room}`)
    insertMessage(d, { room, from, role: 'worker', text, at })
  }
  return { d, seed }
}

describe('searchMessages — room search full-text (HOI-54)', () => {
  it('khớp substring trong text tin, mới nhất trước', () => {
    const { d, seed } = db()
    seed('r1', 'weaver', 'fix bug render', 1000)
    seed('r1', 'captain', 'Render đẹp rồi', 2000)
    seed('r1', 'owner', 'việc khác hoàn toàn', 3000)
    const rows = searchMessages(d, 'r1', 'render')
    expect(rows.map((r) => r.text)).toEqual(['Render đẹp rồi', 'fix bug render'])
    expect(rows[0].sender).toBe('captain')
    expect(rows[0].ts).toBe(2000)
  })

  it('query rỗng / toàn whitespace → [] (không quét DB)', () => {
    const { d, seed } = db()
    seed('r2', 'a', 'có chữ render', 1)
    expect(searchMessages(d, 'r2', '')).toEqual([])
    expect(searchMessages(d, 'r2', '   ')).toEqual([])
    expect(searchMessages(d, 'r2', null)).toEqual([])
  })

  it('% và _ trong query KHÔNG khớp wildcard (escape đúng)', () => {
    const { d, seed } = db()
    seed('r3', 'a', 'hoàn thành 100 phần trăm', 1)
    seed('r3', 'b', 'mọi thứ', 2)
    // '%' không được khớp mọi chuỗi
    expect(searchMessages(d, 'r3', '%')).toEqual([])
    expect(searchMessages(d, 'r3', '_')).toEqual([])
    // nhưng khớp literal khi có thật
    seed('r3', 'c', 'tiến độ 95%', 3)
    expect(searchMessages(d, 'r3', '95%').map((r) => r.text)).toEqual(['tiến độ 95%'])
  })

  it('room khác không lộ kết quả', () => {
    const { d, seed } = db()
    seed('r4', 'a', 'bí mật room 4', 1)
    expect(searchMessages(d, 'other', 'bí mật')).toEqual([])
    expect(searchMessages(d, 'r4', 'bí mật').length).toBe(1)
  })

  it('limit cắt kết quả đúng', () => {
    const { d, seed } = db()
    for (let i = 0; i < 5; i++) {seed('r5', 'a', `tick số ${i}`, i + 1)}
    const rows = searchMessages(d, 'r5', 'tick', { limit: 3 })
    expect(rows.length).toBe(3)
    expect(rows[0].text).toBe('tick số 4') // mới nhất trước
  })

  it('shape khớp tail (id/sender/role/kind/text/ts) — panel reuse renderer', () => {
    const { d, seed } = db()
    seed('r6', 'weaver', 'DONE slice', 9)
    const [row] = searchMessages(d, 'r6', 'DONE')
    expect(Object.keys(row).sort()).toEqual(['id', 'kind', 'role', 'sender', 'text', 'ts'])
    expect(row.role).toBe('worker')
    expect(row.kind).toBe('text')
    expect(typeof row.id).toBe('number')
  })

  it('payload không phải JSON (writer tương lai) → bỏ qua row, không giết query (json_valid guard)', () => {
    const { d, seed } = db()
    seed('r7', 'a', 'tin lành JSON', 1)
    d.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES ('r7', 'legacy', 'system', 'text', 'raw text không JSON', 2)").run()
    const rows = searchMessages(d, 'r7', 'tin lành')
    expect(rows.length).toBe(1)
    expect(searchMessages(d, 'r7', 'raw text')).toEqual([])
  })
})
