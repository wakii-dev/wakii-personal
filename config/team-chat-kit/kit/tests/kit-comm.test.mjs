#!/usr/bin/env node
// kit-comm (22/11) — 3 behavior sink/sender + watchdog REG:
//   1) dedupe tin kép bot: kv marker sender+sha1(text), cửa sổ ~2' — tin trùng
//      thứ 2 bị chặn (skip captain/owner); hết cửa sổ gửi lại được.
//   2) NO_REPLY / kết 'KHÔNG_TRẢ_LỜI' → events kind=no_reply, KHÔNG vào messages
//      (room feed read/tail không thấy).
//   3) team-reg-watchdog: pane chết → nhịp ân 1 pass (kv marker), pass sau vẫn
//      chết mới đánh dấu ended_at; KHÔNG xoá worktree; pane sống lại nhả marker.
// Chạy: node kit/tests/kit-comm.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CHAT = join(KIT, 'bin', 'team-chat')
const WATCHDOG = join(KIT, 'bin', 'team-reg-watchdog')
const fail = (msg) => { console.error('FAIL: ' + msg); process.exit(1) }

function scenario(name) {
  const root = mkdtempSync(join(tmpdir(), 'kit-comm-' + name + '-'))
  const appData = join(root, 'appdata')
  return {
    root, appData,
    dbPath: join(appData, 'team-chat', 'team-chat.db'),
    run(args, extraEnv = {}) {
      return spawnSync('bash', [CHAT, ...args], {
        encoding: 'utf8',
        env: { ...process.env, HOME: root, PYTHONUTF8: '1', TEAM_CHAT_MACHINE: '1', ORCA_APP_DATA: appData, ...extraEnv },
      })
    },
    send(text, extraEnv = {}, from = 'tester', role = 'worker') {
      return this.run(['send', text, '--from', from, '--role', role, '--channel', 'alpha'], extraEnv)
    },
  }
}

async function initDb(dbPath) {
  const { initTeamDb } = await import(join(KIT, '..', 'lib', 'team-db.mjs'))
  initTeamDb(dbPath)
  // room pre-create (task-1: send không tự tạo room nữa)
  new DatabaseSync(dbPath).prepare("INSERT OR IGNORE INTO rooms (id, status, created_at) VALUES ('alpha', 'open', ?)").run(Date.now())
}

// ── 1) dedupe tin kép bot ────────────────────────────────────────────────────
{
  const s = scenario('dedupe')
  await initDb(s.dbPath)
  const r1 = s.send('báo cáo xong')
  if (r1.status !== 0) fail('1) send đầu exit ≠ 0: ' + r1.stderr)
  const r2 = s.send('báo cáo xong')
  if (r2.status !== 0 || !r2.stdout.includes('[dedupe]')) fail('1) tin trùng không bị chặn: ' + r2.stdout + r2.stderr)
  const db = new DatabaseSync(s.dbPath)
  const n = db.prepare("SELECT COUNT(*) c FROM messages WHERE room='alpha'").get().c
  if (n !== 1) fail(`1) tin trùng vẫn vào DB (${n} rows, mong 1)`)
  const kv = db.prepare("SELECT updated_at FROM kv WHERE key LIKE 'dedupe.tester.%'").get()
  if (!kv) fail('1) kv marker dedupe không được ghi')
  // text khác → qua
  const r3 = s.send('báo cáo khác')
  if (r3.status !== 0) fail('1) text khác bị chặn oan: ' + r3.stderr)
  // hết cửa sổ (~2') → gửi lại được: tua marker về trước cửa sổ
  db.prepare('UPDATE kv SET updated_at = updated_at - 121000 WHERE key LIKE ?').run('dedupe.tester.%')
  db.close()
  const r4 = s.send('báo cáo xong')
  if (r4.status !== 0 || r4.stdout.includes('[dedupe]')) fail('1) hết cửa sổ mà vẫn chặn: ' + r4.stdout)
  // captain/owner không bị dedupe — người thật có quyền nhắc lại
  const s2 = scenario('dedupe-captain')
  await initDb(s2.dbPath)
  s2.send('nhắc lại nhé', {}, 'captain', 'captain')
  const rc = s2.send('nhắc lại nhé', {}, 'captain', 'captain')
  const db2 = new DatabaseSync(s2.dbPath)
  const n2 = db2.prepare("SELECT COUNT(*) c FROM messages WHERE sender='captain'").get().c
  db2.close()
  if (rc.status !== 0 || n2 !== 2) fail(`1) captain bị dedupe (${n2} rows, mong 2)`)
}

// ── 2) NO_REPLY / KHÔNG_TRẢ_LỜI → events, không vào room feed ───────────────
{
  const s = scenario('noreply')
  await initDb(s.dbPath)
  const r1 = s.send('DONE slice A NO_REPLY')
  if (r1.status !== 0) fail('2) send NO_REPLY exit ≠ 0: ' + r1.stderr)
  const r2 = s.send('xong rồi KHÔNG_TRẢ_LỜI')
  if (r2.status !== 0) fail('2) send KHÔNG_TRẢ_LỜI exit ≠ 0: ' + r2.stderr)
  const db = new DatabaseSync(s.dbPath)
  const nm = db.prepare("SELECT COUNT(*) c FROM messages WHERE room='alpha'").get().c
  const ev = db.prepare("SELECT COUNT(*) c FROM events WHERE kind='no_reply' AND room='alpha'").get().c
  db.close()
  if (nm !== 0) fail(`2) NO_REPLY vẫn vào messages (${nm} rows, mong 0)`)
  if (ev !== 2) fail(`2) events no_reply sai (${ev}, mong 2)`)
  // tin thường vẫn vào feed như cũ
  const r3 = s.send('tin bình thường')
  if (r3.status !== 0) fail('2) tin thường lỗi: ' + r3.stderr)
  // marker GIỮA nội dung (bàn bạc/phân tích) — KHÔNG được ẩn tin (bug forge+smith)
  const r4 = s.send('sửa sink: dedupe + NO_REPLY→events là 2 gate riêng')
  if (r4.status !== 0) fail('2) marker giữa nội dung bị chặn: ' + r4.stderr)
  const db2 = new DatabaseSync(s.dbPath)
  const mid = db2.prepare("SELECT COUNT(*) c FROM messages WHERE room='alpha' AND payload LIKE '%NO_REPLY%'").get().c
  db2.close()
  if (mid !== 1) fail(`2) marker giữa nội dung vẫn bị ẩn (${mid} rows, mong 1)`)
  // marker + suffix provenance '(từ …)' gắn sau — vẫn ẩn (hotfix 18:28)
  const r5 = s.send('DONE slice B NO_REPLY (từ #orca · chờ @captain)')
  if (r5.status !== 0) fail('2) marker + provenance lỗi: ' + r5.stderr)
  const db3 = new DatabaseSync(s.dbPath)
  const ev2 = db3.prepare("SELECT COUNT(*) c FROM events WHERE kind='no_reply' AND room='alpha'").get().c
  db3.close()
  if (ev2 !== 3) fail(`2) marker + provenance không vào events (${ev2}, mong 3)`)
  const rd = s.run(['read', '--last', '5', '--channel', 'alpha'])
  if (!rd.stdout.includes('tin bình thường') || rd.stdout.includes('DONE slice B')) {
    fail('2) feed sai — thiếu tin thường hoặc lộ NO_REPLY: ' + rd.stdout)
  }
}

// ── 2b) marker CUỐI tin kèm đuôi provenance "(từ …)" vẫn no_reply; marker GIỮA
// tin thì hiện feed bình thường (semantic end-only — tin nhắc đến marker bị
// nuốt oan là sự cố 18:4x thật của Captain)
{
  const s = scenario('noreply-suffix')
  await initDb(s.dbPath)
  const r1 = s.send('DONE mason task_1 KHÔNG_TRẢ_LỜI\n(từ #orca · chờ @mason để gọi lại)')
  if (r1.status !== 0) fail('2b) send đuôi provenance exit ≠ 0: ' + r1.stderr)
  const r2 = s.send('giữa tin NO_REPLY vẫn phải hiện feed bình thường')
  if (r2.status !== 0) fail('2b) send marker giữa tin exit ≠ 0: ' + r2.stderr)
  const db = new DatabaseSync(s.dbPath)
  const nm = db.prepare("SELECT COUNT(*) c FROM messages WHERE room='alpha'").get().c
  const ev = db.prepare("SELECT COUNT(*) c FROM events WHERE kind='no_reply' AND room='alpha'").get().c
  db.close()
  if (nm !== 1) fail(`2b) marker giữa tin phải vào messages (${nm} rows, mong 1)`)
  if (ev !== 1) fail(`2b) events no_reply sai (${ev}, mong 1)`)
}

// ── 3) team-reg-watchdog: grace 1 nhịp → ended_at, không xoá worktree ───────
{
  const s = scenario('watchdog')
  await initDb(s.dbPath)
  // fake orca: chỉ term_live còn sống
  const shim = join(s.root, 'bin', 'orca')
  mkdirSync(join(s.root, 'bin'), { recursive: true })
  writeFileSync(shim, '#!/bin/sh\nprintf \'{"result":{"terminals":[{"handle":"term_live"}]}}\'\n')
  chmodSync(shim, 0o755)
  const now = Date.now()
  const db = new DatabaseSync(s.dbPath)
  db.prepare("INSERT INTO workers (pane, name, room, worktree, hired_at) VALUES ('term_dead','deadw','alpha','/wt/keep',?)").run(now)
  db.prepare("INSERT INTO workers (pane, name, room, worktree, hired_at) VALUES ('term_live','livew','alpha','/wt/live',?)").run(now)
  db.close()
  const run = () => spawnSync('bash', [WATCHDOG], {
    encoding: 'utf8',
    env: { ...process.env, HOME: s.root, ORCA_APP_DATA: s.appData, ORCA_BIN: shim, PYTHONUTF8: '1' },
  })
  // pass 1: nhịp ân — chưa đánh dấu
  const w1 = run()
  if (w1.status !== 0 || !w1.stdout.includes('nhịp ân')) fail('3) pass 1 không ghi nhịp ân: ' + w1.stdout + w1.stderr)
  const db1 = new DatabaseSync(s.dbPath)
  const ended1 = db1.prepare('SELECT COUNT(*) c FROM workers WHERE ended_at IS NOT NULL').get().c
  const marker1 = db1.prepare("SELECT COUNT(*) c FROM kv WHERE key = 'regwatch.dead.term_dead'").get().c
  db1.close()
  if (ended1 !== 0) fail(`3) pass 1 đã đánh dấu sớm (${ended1} ended)`)
  if (marker1 !== 1) fail('3) pass 1 không ghi kv grace marker')
  // pass 2: vẫn chết → đánh dấu ended_at, worktree GIỮ nguyên
  const w2 = run()
  if (w2.status !== 0 || !w2.stdout.includes('term_dead')) fail('3) pass 2 không đánh dấu: ' + w2.stdout + w2.stderr)
  const db2 = new DatabaseSync(s.dbPath)
  const dead = db2.prepare("SELECT ended_at, worktree FROM workers WHERE pane='term_dead'").get()
  const alive = db2.prepare("SELECT ended_at FROM workers WHERE pane='term_live'").get()
  const marker2 = db2.prepare("SELECT COUNT(*) c FROM kv WHERE key = 'regwatch.dead.term_dead'").get().c
  const ev = db2.prepare("SELECT COUNT(*) c FROM events WHERE kind='reg.pruned'").get().c
  db2.close()
  if (dead.ended_at == null) fail('3) pass 2 không set ended_at')
  if (dead.worktree !== '/wt/keep') fail(`3) worktree bị đụng: ${dead.worktree}`)
  if (alive.ended_at != null) fail('3) pane sống bị đánh dấu oan')
  if (marker2 !== 0) fail('3) kv grace marker không được nhả sau khi đánh dấu')
  if (ev !== 1) fail(`3) event reg.pruned sai (${ev}, mong 1)`)
  // recovery: pane sống lại → marker nhả
  const db3 = new DatabaseSync(s.dbPath)
  db3.prepare("INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES ('regwatch.dead.term_live','{}',?)").run(Date.now())
  db3.close()
  const w3 = run()
  if (w3.status !== 0) fail('3) pass recovery exit ≠ 0: ' + w3.stderr)
  const db4 = new DatabaseSync(s.dbPath)
  const marker4 = db4.prepare("SELECT COUNT(*) c FROM kv WHERE key = 'regwatch.dead.term_live'").get().c
  db4.close()
  if (marker4 !== 0) fail('3) pane sống lại mà grace marker không được nhả')
}

console.log('kit-comm: 3/3 behavior PASS')
