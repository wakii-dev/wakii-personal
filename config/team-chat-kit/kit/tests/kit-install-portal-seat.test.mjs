#!/usr/bin/env node
// Task-3: seed seat `portal` idempotent trong kit-install — DB tạm + seedPortalSeat.
// (a) DB mới chưa có row → seed → đúng 1 row seat_portal, ended_at NULL
// (b) seed lần 2 → vẫn đúng 1 row (upsert, hired_at refresh, meta giữ)
// (c) row cũ đã ended → seed hồi sinh (ended_at=NULL)
// Chạy: node kit/tests/kit-install-portal-seat.test.mjs
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const LIB = join(KIT, '..', 'lib')
const { initTeamDb } = await import(join(LIB, 'team-db.mjs'))
const { seedPortalSeat } = await import(join(LIB, 'kit-install.mjs'))

const fail = (msg) => { console.error('FAIL kit-install-portal-seat: ' + msg); process.exit(1) }
if (typeof seedPortalSeat !== 'function') fail('seedPortalSeat chưa export từ kit-install.mjs')
const seatRows = (dbPath) => {
  const db = new DatabaseSync(dbPath)
  const rows = db.prepare("SELECT pane, name, room, provider, hired_at, ended_at, meta FROM workers WHERE pane = 'seat_portal'").all()
  db.close()
  return rows
}

// ── (a) fresh DB → seed → đúng 1 row, ended_at NULL, meta máy ──
const dbA = join(mkdtempSync(join(tmpdir(), 'tc-portal-')), 'team-chat', 'team-chat.db')
initTeamDb(dbA)
seedPortalSeat(dbA)
const rowsA = seatRows(dbA)
if (rowsA.length !== 1) fail(`(a) phải đúng 1 row seat_portal, thấy ${rowsA.length}`)
const rA = rowsA[0]
if (rA.name !== 'portal') fail(`(a) name sai: ${rA.name}`)
if (rA.ended_at !== null) fail(`(a) ended_at phải NULL, thấy ${rA.ended_at}`)
const metaA = JSON.parse(rA.meta || '{}')
if (metaA.seat !== 'portal' || metaA.machine !== true) fail(`(a) meta sai: ${rA.meta}`)
if (rA.provider !== 'claude') fail(`(a) provider sai: ${rA.provider}`)

// ── (b) seed lần 2 → vẫn 1 row (idempotent), hired_at refresh, meta không mất ──
const hiredBefore = rA.hired_at
seedPortalSeat(dbA)
const rowsB = seatRows(dbA)
if (rowsB.length !== 1) fail(`(b) seed 2 lần phải vẫn 1 row, thấy ${rowsB.length}`)
if (rowsB[0].ended_at !== null) fail(`(b) ended_at phải NULL sau seed 2: ${rowsB[0].ended_at}`)
if (rowsB[0].hired_at < hiredBefore) fail('(b) hired_at phải được refresh (excluded.hired_at)')
const metaB = JSON.parse(rowsB[0].meta || '{}')
if (metaB.seat !== 'portal' || metaB.machine !== true) fail(`(b) meta phải giữ sau upsert: ${rowsB[0].meta}`)

// ── (c) row cũ đã ended → seed hồi sinh ──
{
  const db = new DatabaseSync(dbA)
  db.prepare("UPDATE workers SET ended_at = 123 WHERE pane = 'seat_portal'").run()
  db.close()
}
seedPortalSeat(dbA)
const rowsC = seatRows(dbA)
if (rowsC.length !== 1 || rowsC[0].ended_at !== null) {
  fail(`(c) seed phải hồi sinh row ended: ${JSON.stringify(rowsC)}`)
}

console.log('PASS kit-install-portal-seat: seed seat_portal fresh (1 row, ended_at NULL, meta machine) + idempotent upsert + hồi sinh row ended')
