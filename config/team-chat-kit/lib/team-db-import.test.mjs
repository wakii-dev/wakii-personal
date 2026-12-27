// importer JSON→DB — gates của task migration importer (plan đã duyệt):
// idempotent 2-lần không duplicate · partial line cuối không crash ·
// room biến mất khỏi rooms.json → status deleted · backup copy tồn tại.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runMigrationImport } from './team-db-import.mjs'
import { initTeamDb } from './team-db.mjs'

// db fresh mỗi test — offset kv trong kv không chẽ giữa các test
let dir
let db

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'team-db-import-'))
  db = initTeamDb(join(dir, 'team-chat.db'))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

function seedChat() {
  writeFileSync(join(dir, 'team-chat.jsonl'), [
    JSON.stringify({ at: 1000, from: 'captain', role: 'captain', channel: 'room-a', text: 'xin chào' }),
    JSON.stringify({ at: 2000, from: 'forge', role: 'worker', channel: 'room-a', text: 'tiếng việt unicode ✓' }),
    '',
  ].join('\n'))
}

describe('importChatJsonl', () => {
  it('import đủ dòng + room tự tạo', () => {
    seedChat()
    const n = runMigrationImport(db, dir, { backup: false }).messages
    expect(n).toBe(2)
    expect(db.prepare('SELECT COUNT(*) c FROM messages WHERE room = ?').get('room-a').c).toBe(2)
    expect(db.prepare('SELECT status FROM rooms WHERE id = ?').get('room-a').status).toBe('open')
  })

  it('chạy lại — không duplicate (offset kv)', () => {
    seedChat()
    runMigrationImport(db, dir, { backup: false })
    const again = runMigrationImport(db, dir, { backup: false }).messages
    expect(again).toBe(0)
    expect(db.prepare('SELECT COUNT(*) c FROM messages WHERE room = ?').get('room-a').c).toBe(2)
  })

  it('append dòng mới sau import cũ — chỉ dòng mới vào DB', () => {
    seedChat()
    runMigrationImport(db, dir, { backup: false })
    appendFileSync(join(dir, 'team-chat.jsonl'),
      `${JSON.stringify({ at: 3000, from: 'forge', role: 'worker', channel: 'room-a', text: 'tin kế' })  }\n`)
    expect(runMigrationImport(db, dir, { backup: false }).messages).toBe(1)
    expect(db.prepare("SELECT payload FROM messages WHERE payload LIKE '%tin kế%'").all()).toHaveLength(1)
  })

  it('file bị truncate (rotate) ngắn hơn offset — đọc lại từ đầu không crash', () => {
    seedChat()
    runMigrationImport(db, dir, { backup: false })
    writeFileSync(join(dir, 'team-chat.jsonl'), `${JSON.stringify({ at: 1000, from: 'captain', role: 'captain', channel: 'room-b', text: 'mới' })  }\n`)
    expect(runMigrationImport(db, dir, { backup: false }).messages).toBe(1)
    expect(db.prepare('SELECT COUNT(*) c FROM messages WHERE room = ?').get('room-b').c).toBe(1)
  })

  it('partial line cuối (ghi cắt dở giữa unicode) — bỏ qua, lần sau hoàn chỉnh thì lấy', () => {
    seedChat()
    runMigrationImport(db, dir, { backup: false })
    // append dở — chưa có \n cuối, thiếu cả closing `"}` của JSON
    appendFileSync(join(dir, 'team-chat.jsonl'),
      JSON.stringify({ at: 4000, from: 'forge', role: 'worker', channel: 'room-a', text: 'dòng cắt dở tiếng v' }).slice(0, -2))
    expect(runMigrationImport(db, dir, { backup: false }).messages).toBe(0)
    // lần ghi sau hoàn thiện dòng
    appendFileSync(join(dir, 'team-chat.jsonl'), '"}\n')
    expect(runMigrationImport(db, dir, { backup: false }).messages).toBe(1)
    expect(db.prepare('SELECT COUNT(*) c FROM messages WHERE room = ?').get('room-a').c).toBe(3)
  })
})

describe('importEventsJsonl + importLedgerDir', () => {
  it('events + ledger import đúng, chạy lại không tăng', () => {
    writeFileSync(join(dir, 'team-events.jsonl'),
      `${JSON.stringify({ v: 1, id: 'abc', at: 1000, kind: 'worker.hired', repoId: 'orca-fork', actor: 'weaver', data: { x: 1 } })  }\n`)
    mkdirSync(join(dir, 'ledger'), { recursive: true })
    writeFileSync(join(dir, 'ledger', 'room-a.jsonl'),
      `${JSON.stringify({ v: 1, kind: 'dispatch', pane: 'term_1', name: 'forge', room: 'room-a', session: 'sess-1', startedAt: 2000, task: '' })  }\n${ 
      JSON.stringify({ v: 1, kind: 'dispatch', pane: 'term_2', name: 'mason', room: 'room-a', session: '', startedAt: 3000, task: '' })  }\n`)
    const s1 = runMigrationImport(db, dir, { backup: false })
    expect(s1.events).toBe(1)
    expect(s1.ledger).toBe(2)
    const s2 = runMigrationImport(db, dir, { backup: false })
    expect(s2.events).toBe(0)
    expect(s2.ledger).toBe(0)
    expect(db.prepare('SELECT COUNT(*) c FROM events').get().c).toBe(1)
    expect(db.prepare('SELECT COUNT(*) c FROM ledger WHERE room = ?').get('room-a').c).toBe(2)
  })
})

describe('rooms reconcile + backup', () => {
  it('room biến mất khỏi rooms.json → status deleted', () => {
    writeFileSync(join(dir, 'rooms.json'), JSON.stringify({ 'room-a': { createdAt: 1000 } }))
    runMigrationImport(db, dir, { backup: false })
    expect(db.prepare('SELECT status FROM rooms WHERE id = ?').get('room-a').status).toBe('open')
    writeFileSync(join(dir, 'rooms.json'), JSON.stringify({}))
    runMigrationImport(db, dir, { backup: false })
    expect(db.prepare('SELECT status FROM rooms WHERE id = ?').get('room-a').status).toBe('deleted')
  })

  it('backup copy các input sang thư mục backup-pre-import-*', () => {
    seedChat()
    writeFileSync(join(dir, '.workers.json'), JSON.stringify({}))
    mkdirSync(join(dir, 'ledger'), { recursive: true })
    writeFileSync(join(dir, 'ledger', 'room-a.jsonl'), '')
    const dest = runMigrationImport(db, dir).backup
    expect(existsSync(join(dest, 'team-chat.jsonl'))).toBe(true)
    expect(existsSync(join(dest, '.workers.json'))).toBe(true)
    expect(existsSync(join(dest, 'ledger', 'room-a.jsonl'))).toBe(true)
  })
})
