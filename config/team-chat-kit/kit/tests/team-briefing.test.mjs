#!/usr/bin/env node
// HOI-43 — team-briefing: redact secret · render ≤10 dòng có đủ mục · trigger
// worker-mới/lệnh "briefing" · bin e2e in stdout từ DB thật.
// Chạy: node kit/tests/team-briefing.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const BIN = join(KIT, 'bin', 'team-briefing.mjs')
const LIB = join(KIT, '..', 'lib')
const { initTeamDb, insertTicket } = await import(join(LIB, 'team-db.mjs'))
const { redact, renderBriefing, briefingDue, collectBriefing } = await import(join(LIB, 'briefing.mjs'))

let fails = 0
const eq = (got, want, label) => {
  if (got !== want) { console.error(`FAIL ${label}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); fails++ }
  else console.log(`ok ${label}`)
}
const ok = (cond, label) => eq(Boolean(cond), true, label)

// 1) redact
ok(redact('token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234 xong') === 'token [REDACTED] xong', 'redact ghp_')
ok(redact('Authorization: Bearer abc.def và AKIAIOSFODNN7EXAMPLE') === 'Authorization: [REDACTED] và [REDACTED]', 'redact Bearer + AKIA')
ok(redact('tin thường, HOI-43 queued') === 'tin thường, HOI-43 queued', 'redact giữ tin thường')

// 2) render ≤10 dòng
const card = renderBriefing({
  room: 'orca', feature: 'orca',
  tickets: [{ identifier: 'HOI-43', status: 'building', url: 'https://linear.app/hoivu123/issue/HOI-43/x' },
            { identifier: 'HOI-44', status: 'queued', url: '' }],
  extraTickets: 1,
  workers: [{ name: 'weaver', lane: 'HOI-44' }], extraWorkers: 0,
  recentDone: [{ identifier: 'HOI-40', pr: '#150' }],
  openAsks: 2,
})
const lines = card.split('\n')
ok(lines.length <= 10, 'card ≤10 dòng (' + lines.length + ')')
ok(lines[0].includes('🧭 Briefing #orca'), 'header room')
ok(card.includes('HOI-43 🔨'), 'ticket active + icon')
ok(card.includes('(+1 nữa)'), 'đếm ticket dư')
ok(card.includes('weaver (HOI-44)'), 'worker + lane')
ok(card.includes('HOI-40 PR #150'), 'quả vừa chốt')
ok(card.includes('2 câu [HỎI]'), 'chờ quyết')
ok(card.includes('Linear: https://linear.app/'), 'link Linear')
ok(renderBriefing({ room: 'r', feature: '', tickets: [], extraTickets: 0, workers: [], extraWorkers: 0, recentDone: [], openAsks: 0 }).includes('không có ticket active'), 'room rỗng vẫn render')

// 3) DB scenario — trigger + collect + bin e2e
const root = mkdtempSync(join(tmpdir(), 'tc-brief-'))
const appData = join(root, 'appdata')
const dbPath = join(appData, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const now = Date.now()
{
  const db = new DatabaseSync(dbPath)
  db.prepare("INSERT INTO rooms (id, worktree, status, feature, created_at) VALUES ('alpha', '/tmp/wt', 'open', 'orca', ?)").run(now)
  insertTicket(db, { room: 'alpha', provider: 'linear', issueId: 'i1', identifier: 'HOI-43', title: 'briefing', issueUrl: 'https://linear.app/hoivu123/issue/HOI-43/x' })
  db.prepare("UPDATE tickets SET status = 'building' WHERE identifier = 'HOI-43'").run()
  db.prepare("INSERT INTO workers (pane, name, room, hired_at) VALUES ('p1', 'weaver', 'alpha', ?)").run(now - 1000)
  const ins = db.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES ('alpha', ?, ?, 'text', ?, ?)")
  ins.run('ceo', 'owner', JSON.stringify({ text: 'token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234 trong tin' }), now - 2000)
  ins.run('weaver', 'worker', JSON.stringify({ text: '[HỎI] chọn hướng nào?' }), now - 1500)
  ins.run('system', 'system', JSON.stringify({ text: '🧭 Briefing card cũ' }), now - 900)
  db.close()
}

{
  const db = new DatabaseSync(dbPath)
  ok(briefingDue(db, 'alpha', 0) === true, 'due lần đầu (worker mới)')
  ok(briefingDue(db, 'alpha', now - 500) === false, 'không due khi worker cũ hơn mốc')
  const afterWorker = now - 1000
  db.prepare("INSERT INTO workers (pane, name, room, hired_at) VALUES ('p2', 'mason', 'alpha', ?)").run(now - 100)
  ok(briefingDue(db, 'alpha', afterWorker) === true, 'due khi worker mới hired sau mốc')
  db.prepare("DELETE FROM workers WHERE pane = 'p2'").run()
  db.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES ('alpha', 'ceo', 'owner', 'text', ?, ?)")
    .run(JSON.stringify({ text: '  Briefing  ' }), now - 50)
  ok(briefingDue(db, 'alpha', now - 100) === true, 'due khi tin lệnh briefing (trim/case)')
  ok(briefingDue(db, 'alpha', now - 10) === false, 'card hệ thống không tự re-trigger')
  const d = collectBriefing(db, 'alpha', now)
  eq(d.tickets.length, 1, 'collect tickets')
  eq(d.tickets[0].url, 'https://linear.app/hoivu123/issue/HOI-43/x', 'collect issue_url')
  eq(d.workers[0].name, 'weaver', 'collect workers')
  eq(d.openAsks, 1, 'collect [HỎI]')
  const rendered = renderBriefing(d)
  ok(!rendered.includes('ghp_'), 'card final KHÔNG lộ secret')
  db.close()
}

// 4) bin e2e
const run = spawnSync(process.execPath, [BIN, '--room', 'alpha'], { encoding: 'utf8', env: { ...process.env, ORCA_APP_DATA: appData } })
eq(run.status, 0, 'bin exit 0')
ok(run.stdout.includes('🧭 Briefing #alpha'), 'bin stdout header')
ok(!run.stdout.includes('ghp_'), 'bin stdout không lộ secret')

// 5) bin thiếu --room → exit 2
const bad = spawnSync(process.execPath, [BIN], { encoding: 'utf8', env: { ...process.env, ORCA_APP_DATA: appData } })
eq(bad.status, 2, 'bin thiếu --room exit 2')

if (fails) { console.error(`FAIL team-briefing — ${fails} case đỏ`); process.exit(1) }
console.log('PASS team-briefing — redact · render · trigger · bin e2e xanh')
