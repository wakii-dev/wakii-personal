// P2 migration importer JSON/JSONL → team-chat.db — import 1 lần theo plan
// docs/superpowers/reports/sqlite-team-chat-migration-plan.md. Idempotent qua
// offset số-dòng-đã-import per file lưu kv; JSON giữ nguyên (P3 mới xoá ghi).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { appendLedger, insertEvent, insertMessage, syncRoomsFromJson, syncWorkersFromJson, upsertRoom } from './team-db.mjs'

const IMPORT_KEY = (file) => `import:${file}`

function getImportOffset(db, file) {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(IMPORT_KEY(file))
  return row ? Number(row.value) : 0
}

function setImportOffset(db, file, n) {
  db.prepare(`INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .run(IMPORT_KEY(file), String(n), Date.now())
}

// Trả các dòng HOÀN CHỈNH (kết thúc \n) từ offset — element cuối của split là
// '' (newline cuối) hoặc dòng cắt dở giữa lần ghi: cả hai đều bỏ, không đếm.
function readCompleteLines(path, offset) {
  if (!existsSync(path)) {return { lines: [], endOffset: offset }}
  const all = readFileSync(path, 'utf8').split('\n')
  const complete = all.slice(0, -1)
  // file bị truncate/rotate (ngắn hơn offset đã lưu) — đọc lại từ đầu
  const from = complete.length < offset ? 0 : offset
  return { lines: complete.slice(from), endOffset: complete.length }
}

// backup = copy các file input sang thư mục con (cross-platform, không spawn tar).
export function backupChatInputs(chatDir, now = Date.now()) {
  const dest = join(chatDir, `backup-pre-import-${now}`)
  mkdirSync(join(dest, 'ledger'), { recursive: true })
  for (const name of ['rooms.json', 'roster.json', '.workers.json', 'team-chat.jsonl', 'team-events.jsonl']) {
    const src = join(chatDir, name)
    if (existsSync(src)) {copyFileSync(src, join(dest, name))}
  }
  const ledgerDir = join(chatDir, 'ledger')
  if (existsSync(ledgerDir)) {
    for (const f of readdirSync(ledgerDir)) {copyFileSync(join(ledgerDir, f), join(dest, 'ledger', f))}
  }
  return dest
}

export function importChatJsonl(db, path) {
  const file = 'team-chat.jsonl'
  const { lines, endOffset } = readCompleteLines(path, getImportOffset(db, file))
  let imported = 0
  db.exec('BEGIN')
  try {
    for (const line of lines) {
      if (!line.trim()) {continue}
      let m
      try { m = JSON.parse(line) } catch { continue }
      if (!m || !m.channel || !m.text) {continue}
      upsertRoom(db, { id: m.channel, created_at: m.at })
      insertMessage(db, { room: m.channel, from: m.from, role: m.role, kind: m.kind, text: m.text, at: m.at })
      imported++
    }
    setImportOffset(db, file, endOffset)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return imported
}

export function importEventsJsonl(db, path) {
  const file = 'team-events.jsonl'
  const { lines, endOffset } = readCompleteLines(path, getImportOffset(db, file))
  let imported = 0
  db.exec('BEGIN')
  try {
    for (const line of lines) {
      if (!line.trim()) {continue}
      let e
      try { e = JSON.parse(line) } catch { continue }
      if (!e || !e.kind) {continue}
      insertEvent(db, { kind: e.kind, room: e.room ?? e.repoId ?? null, pane: e.pane ?? null, payload: e, ts: e.at })
      imported++
    }
    setImportOffset(db, file, endOffset)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return imported
}

export function importLedgerDir(db, ledgerDir) {
  if (!existsSync(ledgerDir)) {return 0}
  let imported = 0
  for (const f of readdirSync(ledgerDir).filter((n) => n.endsWith('.jsonl'))) {
    const file = `ledger/${f}`
    const room = f.slice(0, -'.jsonl'.length)
    const { lines, endOffset } = readCompleteLines(join(ledgerDir, f), getImportOffset(db, file))
    db.exec('BEGIN')
    try {
      for (const line of lines) {
        if (!line.trim()) {continue}
        let l
        try { l = JSON.parse(line) } catch { continue }
        if (!l) {continue}
        const { kind, pane, session, startedAt, ...rest } = l
        appendLedger(db, { room, pane, session, kind, payload: rest, ts: startedAt })
        imported++
      }
      setImportOffset(db, file, endOffset)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  return imported
}

export function runMigrationImport(db, chatDir, { backup = true } = {}) {
  const summary = { backup: backup ? backupChatInputs(chatDir) : null, rooms: 0, messages: 0, events: 0, ledger: 0 }
  const roomsJson = join(chatDir, 'rooms.json')
  if (existsSync(roomsJson)) {
    syncRoomsFromJson(db, JSON.parse(readFileSync(roomsJson, 'utf8')))
    summary.rooms = Object.keys(JSON.parse(readFileSync(roomsJson, 'utf8'))).length
  }
  const workersJson = join(chatDir, '.workers.json')
  if (existsSync(workersJson)) {
    syncWorkersFromJson(db, JSON.parse(readFileSync(workersJson, 'utf8')))
    summary.workers = Object.keys(JSON.parse(readFileSync(workersJson, 'utf8'))).length
  }
  summary.messages = importChatJsonl(db, join(chatDir, 'team-chat.jsonl'))
  summary.events = importEventsJsonl(db, join(chatDir, 'team-events.jsonl'))
  summary.ledger = importLedgerDir(db, join(chatDir, 'ledger'))
  return summary
}
