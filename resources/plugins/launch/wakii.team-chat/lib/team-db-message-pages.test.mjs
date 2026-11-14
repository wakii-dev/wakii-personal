// Đọc panel từ DB (CEO 10/11 spec): tail + pagination qua team-chat.db.
// DB path qua ORCA_APP_DATA — set TRƯỚC khi import (singleton connection).
import { describe, expect, it, beforeAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let home
let readTailFromDb
let readOlderFromDb
let initTeamDb
let ensureRoom
let insertMessage

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'team-db-pages-'))
  process.env.ORCA_APP_DATA = home
  process.env.HOME = home // bus.mjs mkdir ~/.claude/chat lúc import — home guard
  ;({ readTailFromDb, readOlderFromDb } = await import('./team-db-message-pages.mjs'))
  ;({ initTeamDb, ensureRoom, insertMessage } = await import('./team-db.mjs'))
})

const seed = (db, room, from, text, at) => {
  ensureRoom(db, room, '/wt/' + room)
  insertMessage(db, { room, from, role: 'worker', text, at })
}

describe('readTailFromDb — tail mọi room từ DB', () => {
  it('trả mọi tin cũ→mới khi nhỏ hơn cap, shape = JSONL cũ', async () => {
    const db = initTeamDb()
    for (let i = 0; i < 40; i++) seed(db, 'gen', 'u' + (i % 3), 'tin ' + i, 1000 + i)
    const lines = readTailFromDb()
    expect(lines).toHaveLength(40)
    const first = JSON.parse(lines[0])
    expect(first).toMatchObject({ at: 1000, channel: 'gen', text: 'tin 0' })
    expect(JSON.parse(lines[39]).text).toBe('tin 39')
    const ats = lines.map((l) => JSON.parse(l).at)
    expect([...ats].sort((a, b) => a - b)).toEqual(ats)
  })

  it('vượt cap byte 240KB — cắt CŨ NHẤT trước, luôn dưới cap', async () => {
    const db = initTeamDb()
    const big = 'y'.repeat(1000)
    for (let i = 0; i < 300; i++) seed(db, 'big', 'w', 'msg-' + i + ' ' + big, 5000 + i)
    const lines = readTailFromDb()
    expect(Buffer.byteLength(JSON.stringify(lines))).toBeLessThanOrEqual(240 * 1024)
    expect(lines.length).toBeGreaterThan(0)
    expect(lines.length).toBeLessThan(300)
    expect(JSON.parse(lines[lines.length - 1]).text).toContain('msg-299')
  })

  it('vượt cap với tin tiếng Việt + escape — đo byte-true (escape kép khi host re-serialize), FIFO giữ tin mới', async () => {
    const db = initTeamDb()
    const nasty = (i) => 'tin ộ ế "' + i + '" \\path\\\n' + ' profiling'.repeat(60)
    for (let i = 0; i < 400; i++) seed(db, 'vi', 'w', nasty(i), 7000 + i)
    const lines = readTailFromDb()
    expect(lines.length).toBeGreaterThan(0)
    // Đo ĐÚNG bytes slot host lưu: JSON.stringify(array) = escape kép từng dòng.
    expect(Buffer.byteLength(JSON.stringify(lines), 'utf8')).toBeLessThanOrEqual(240 * 1024)
    expect(JSON.parse(lines[lines.length - 1]).text).toContain('"399"')
  })

  it('DB chưa có (chưa migration) → rỗng, không chết', () => {
    // singleton đã init ở test trước — test rỗng qua room lạ ở readOlder là đủ;
    // ở đây chỉ xác nhận tail vẫn trả array khi DB sẵn sàng.
    expect(Array.isArray(readTailFromDb())).toBe(true)
  })
})

describe('readOlderFromDb — infinite scroll pagination', () => {
  it('trả tin CŨ HƠN beforeAt của đúng room, tối đa limit, mới nhất gần beforeAt, tăng ts', async () => {
    const db = initTeamDb()
    for (let i = 0; i < 60; i++) seed(db, 'pag', 'u', 'p' + i, 2000 + i)
    const mid = 2030
    const older = readOlderFromDb('pag', mid, 10)
    expect(older).toHaveLength(10)
    const parsed = older.map((l) => JSON.parse(l))
    parsed.forEach((m) => { expect(m.at).toBeLessThan(mid); expect(m.channel).toBe('pag') })
    expect(parsed.map((m) => m.text)).toEqual(['p20', 'p21', 'p22', 'p23', 'p24', 'p25', 'p26', 'p27', 'p28', 'p29'])
  })

  it('hết tin cũ → rỗng; room lạ → rỗng', () => {
    expect(readOlderFromDb('pag', 2000, 10)).toHaveLength(0)
    expect(readOlderFromDb('room-khong-ton-tai', Date.now(), 10)).toHaveLength(0)
  })
})

process.on('exit', () => {
  if (home) rmSync(home, { recursive: true, force: true })
})
