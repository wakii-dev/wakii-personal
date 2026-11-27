#!/usr/bin/env node
// HOI-28 — team-digest: render mốc đúng · kv last cập nhật (idempotent) · window rỗng → "không có mốc".
// Chạy: node kit/tests/team-digest.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const BIN = join(KIT, 'bin', 'team-digest.mjs')
const { initTeamDb } = await import(join(KIT, '..', 'lib', 'team-db.mjs'))

const now = Date.now()
const T = (minAgo) => now - minAgo * 60000

function scenario(messages = []) {
  const root = mkdtempSync(join(tmpdir(), 'tc-digest-'))
  const appData = join(root, 'appdata')
  const dbPath = join(appData, 'team-chat', 'team-chat.db')
  initTeamDb(dbPath)
  const db = new DatabaseSync(dbPath)
  db.prepare("INSERT OR IGNORE INTO rooms (id, status, created_at) VALUES ('alpha', 'open', ?)").run(T(120))
  for (const m of messages) {
    db.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES ('alpha', ?, ?, 'text', ?, ?)")
      .run(m.from, m.role, JSON.stringify({ text: m.text }), m.at)
  }
  db.close()
  return {
    root,
    run(args) {
      return spawnSync(process.execPath, [BIN, ...args], {
        encoding: 'utf8',
        env: { ...process.env, ORCA_APP_DATA: appData },
      })
    },
    kvLast() {
      const db = new DatabaseSync(dbPath)
      const row = db.prepare("SELECT value FROM kv WHERE key = 'digest:alpha:last'").get()
      db.close()
      return row ? Number(row.value) : null
    },
  }
}

const msg = (minAgo, from, text) => ({ at: T(minAgo), from, role: 'worker', text })

function fail(name, detail) { console.error(`${name}: ${detail}`); process.exit(1) }

// ── 1) render mốc đúng: 4 mốc được nhận, chat thường bị bỏ, không trích nguyên văn ──
const s1 = scenario([
  msg(50, 'weaver', 'DONE HOI-25 — ① bin ② test ③ PR #147'),
  msg(45, 'captain', 'Merge pull request #147 from wakii-dev/autonomy/hoi-25'),
  msg(40, 'weaver-2', '🎟 HOI-26 chuyển building → done, chờ verify'),
  msg(38, 'warden', '⚠️ watchdog: worker smith STALLED >45 phút'),
  msg(35, 'smith', 'đang làm, chờ tí nhé'), // chat thường — phải bị bỏ
  msg(20, 'vic', 'DONE không PR — không đủ điều kiện mốc'), // DONE mà không #PR — bỏ
])
const r1 = s1.run(['--room', 'alpha', '--since', '60'])
if (r1.status !== 0) fail('1) exit ≠ 0', r1.stderr)
const out1 = r1.stdout.trim()
const lines1 = out1.split('\n')
if (!lines1[0].includes('Digest #alpha') || !lines1[0].includes('4 mốc')) fail('1) header sai', out1)
for (const needle of ['HOI-25 PR #147', 'merge PR #147', 'HOI-26', 'watchdog/spawn fail']) {
  if (!out1.includes(needle)) fail('1) thiếu mốc', `${needle} — out:\n${out1}`)
}
if (out1.includes('đang làm') || out1.includes('chờ tí')) fail('1) lộ nguyên văn tin gốc (HOI-29)', out1)
if (out1.includes('không PR')) fail('1) DONE không PR vẫn được tính mốc', out1)
if (lines1.length > 12) fail('1) quá 12 dòng', out1)

// ── 2) kv last cập nhật + idempotent: chạy lại ngay → "không có mốc" ──
const last = s1.kvLast()
if (!last || Math.abs(last - now) > 2 * 60000) fail('2) kv digest:alpha:last không cập nhật', String(last))
const r2 = s1.run(['--room', 'alpha']) // không --since → đọc kv → cửa sổ rỗng
if (r2.status !== 0) fail('2) exit ≠ 0 (run 2)', r2.stderr)
if (!r2.stdout.includes('không có mốc')) fail('2) chạy lại lặp mốc (không idempotent)', r2.stdout)

// ── 3) window rỗng (room mới chưa có gì) → tin "không có mốc" ──
const s3 = scenario([])
const r3 = s3.run(['--room', 'alpha', '--since', '30'])
if (r3.status !== 0) fail('3) exit ≠ 0', r3.stderr)
if (!r3.stdout.includes('không có mốc')) fail('3) window rỗng không in "không có mốc"', r3.stdout)
if (s3.kvLast() === null) fail('3) kv không ghi khi window rỗng', 'digest:alpha:last missing')

// ── 4) unit parseSince: phút số + ISO + sai cú pháp ──
const { parseSince, categorize } = await import(pathToFileURL(BIN).href)
const p1 = parseSince('40', now)
if (!Number.isFinite(p1) || Math.abs(now - p1 - 40 * 60000) > 5000) fail('4) parseSince phút sai', String(p1))
const p2 = parseSince('2026-11-15T00:00:00.000Z', now)
if (p2 !== new Date('2026-11-15T00:00:00.000Z').getTime()) fail('4) parseSince ISO sai', String(p2))
if (parseSince('hỏng', now) !== null) fail('4) parseSince sai cú pháp phải null', 'not null')
for (const [text, want] of [
  ['DONE HOI-25 — PR #147', 'done-pr'],
  ['PR #153 merged vào wakii-dev', 'merge'],
  ['🎟 HOI-26 building → done', 'transition'],
  ['⚠️ spawn fail pane ghế3', 'fail'],
  ['chào cả nhà', null],
]) {
  if (categorize(text) !== want) { fail('4) categorize sai', `${text} → ${categorize(text)}, muốn ${want}`) }
}

console.log('PASS team-digest — 4/4 nhóm case xanh')
