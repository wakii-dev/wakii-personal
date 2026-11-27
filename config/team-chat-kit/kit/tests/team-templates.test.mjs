#!/usr/bin/env node
// Template commands (1/11): plan/done/blocked ép đúng khuôn §0.0 + G3.5;
// done thiếu flag phải từ chối; identity pane vẫn khóa tên qua send_msg.
// DB-only (CEO 10/11): tin + registration qua team-chat.db.
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync, chmodSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin')
const root = mkdtempSync(join(tmpdir(), 'pg-tpl-'))
const appData = join(root, 'appdata')
const dbPath = join(appData, 'team-chat', 'team-chat.db')
const { initTeamDb } = await import(join(HERE, '..', '..', 'lib', 'team-db.mjs'))
initTeamDb(dbPath)
const appDb = new DatabaseSync(dbPath)
const env = {
  ...process.env,
  ORCA_APP_DATA: appData,
  TEAM_TASK_GATES_DIR: join(root, 'gates')
}
mkdirSync(join(root, 'gates'))
const run = (args, extraEnv = {}) => spawnSync('bash', [join(BIN, 'team-chat'), ...args], {
  encoding: 'utf8', env: { ...env, ...extraEnv }
})
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1) } }
const lastMsg = () => {
  const row = appDb.prepare('SELECT sender, role, payload, room FROM messages ORDER BY id DESC LIMIT 1').get()
  return row ? { from: row.sender, role: row.role, room: row.room, text: JSON.parse(row.payload).text } : null
}
const regPane = (pane, name, room = 'general') => {
  appDb.prepare("INSERT INTO workers (pane, name, room, worktree) VALUES (?, ?, ?, '')").run(pane, name, room)
}

// 1) plan → [PLAN] prefix, role worker
let r = run(['plan', 'tạo X.md 2 dòng, verify cat', '--channel', 'demo'])
ok(r.status === 0, 'plan exit 0: ' + r.stderr)
let m = lastMsg()
ok(m.text.startsWith('[PLAN] tạo X.md'), 'plan tiền tố [PLAN]: ' + m.text)
ok(m.role === 'worker', 'plan role worker')

// 2) done thiếu flag → exit 2 + usage
r = run(['done', 'X.md', '--did', 'tạo file'])
ok(r.status === 2 && /3 phần/.test(r.stderr), 'done thiếu --test/--evidence phải exit 2: ' + r.status)

// 3) done đủ 3 flag → khuôn ①②③
r = run(['done', 'X.md', '--did', 'tạo file 2 dòng', '--test', 'cat X.md', '--evidence', 'wc -l = 2'])
ok(r.status === 0, 'done đủ flag exit 0: ' + r.stderr)
m = lastMsg()
ok(/^DONE X\.md — ① Đã làm: tạo file 2 dòng ② Cách test: cat X\.md ③ Bằng chứng: wc -l = 2$/.test(m.text),
  'done khuôn ①②③ đúng: ' + m.text)

// 4) blocked → prefix
r = run(['blocked', 'thiếu API key, đã thử env + .env'])
ok(r.status === 0, 'blocked exit 0')
m = lastMsg()
ok(m.text.startsWith('BLOCKED thiếu API key'), 'blocked prefix: ' + m.text)

// 5) identity: pane đã đăng ký smith → plan tự ghi tên smith, spoof bị chặn
regPane('term_s', 'smith')
r = run(['plan', 'việc của smith'], { ORCA_AGENT_PANE: 'term_s' })
ok(r.status === 0, 'plan với pane đăng ký OK')
m = lastMsg()
ok(m.from === 'smith', 'plan from=smith theo registration: ' + m.from)
r = run(['plan', 'giả danh', '--from', 'weaver'], { ORCA_AGENT_PANE: 'term_s' })
ok(r.status === 1, 'plan spoof qua --from phải bị chặn')

// 4b) ask → [HỎI] prefix
r = run(['ask', '1. Chọn? (a) x (b) y', '--from', 'captain', '--role', 'captain'])
ok(r.status === 0 && lastMsg().text.startsWith('[HỎI] 1. Chọn?'), 'ask prefix [HỎI]: ' + lastMsg().text.slice(0, 20))
r = run(['ask', '--help'])
ok(r.status === 2, 'ask --help bị chặn')

// 5b) passthrough: --from/--channel không bị vòng parse template nuốt
r = run(['done', 'P', '--did', 'a', '--test', 'b', '--evidence', 'c', '--from', 'smith', '--channel', 'demo'])
ok(r.status === 0 && lastMsg().from === 'smith' && lastMsg().room === 'demo',
  'done passthrough --from/--channel: ' + JSON.stringify(lastMsg()))

// 5c) rooms registry (DB): feature-open mở room, cleanup đóng room
import { spawnSync as _sp } from 'node:child_process'
const T2 = mkdtempSync(join(tmpdir(), 'pg-rooms-'))
const stubOrca = join(T2, 'orca')
writeFileSync(stubOrca, '#!/bin/bash\nif [ "$1" = worktree ] || [ "$1" = terminal ]; then echo OK; else echo \'{"result":{"run":{"id":"run_r"}}}\'; fi\n')
chmodSync(stubOrca, 0o755)
const appData2 = join(T2, 'appdata')
const dbPath2 = join(appData2, 'team-chat', 'team-chat.db')
initTeamDb(dbPath2)
const appDb2 = new DatabaseSync(dbPath2)
const envRooms = {
  ...process.env,
  ORCA_BIN: stubOrca,
  ORCA_APP_DATA: appData2,
  TEAM_TASK_GATES_DIR: join(T2, 'g'),
  HOME: T2
}
mkdirSync(join(T2, 'g')); mkdirSync(join(T2, 'wt'))
let rr = spawnSync('bash', [join(BIN, 'team-orch'), 'feature-open', '--name', 'pay', '--repo', 'shop'], { encoding: 'utf8', env: envRooms })
ok(rr.status === 0, 'feature-open room: ' + rr.stderr)
const roomRow = appDb2.prepare("SELECT status, meta FROM rooms WHERE id = 'shop-pay'").get()
ok(roomRow && roomRow.status === 'open' && JSON.parse(roomRow.meta || '{}').run === 'run_r', 'registry mở room shop-pay (DB)')
appDb2.prepare("INSERT INTO workers (pane, name, room, worktree) VALUES ('term_a', 'w', 'shop-pay', ?)").run(join(T2, 'wt'))
rr = spawnSync('bash', [join(BIN, 'team-orch'), 'cleanup', '--worktree', join(T2, 'wt')], { encoding: 'utf8', env: envRooms })
ok(rr.status === 0, 'cleanup room: ' + rr.stderr)
ok(appDb2.prepare("SELECT status FROM rooms WHERE id = 'shop-pay'").get().status === 'closed', 'cleanup đóng room shop-pay (DB)')

// 6) TEMPLATES.md tồn tại trong skill + chứa đủ markers
const tpl = readFileSync(join(HERE, '..', 'skills', 'team-workflow', 'TEMPLATES.md'), 'utf8')
for (const marker of ['[PLAN]', 'DONE', 'BLOCKED', '📡', '[Wakii→captain]', '🏁', '👷', '✅', 'run.created', 'lesson.proposed']) {
  ok(tpl.includes(marker), 'TEMPLATES.md thiếu marker: ' + marker)
}

// 7) hand-back 6 mục (FI-95 SF-A): --deviations/--open/--next optional,
//    thiếu thì output dừng ở ③ — không ép ④⑥
r = run(['done', 'Y.md', '--did', 'làm', '--test', 'cat', '--evidence', 'ok',
  '--deviations', 'đổi chỗ file', '--open', 'chưa test dark', '--next', 'test dark trước khi ship'])
ok(r.status === 0, 'done 6 mục exit 0: ' + r.stderr)
m = lastMsg()
ok(/④ Deviations: đổi chỗ file ⑤ Still open: chưa test dark ⑥ For-next-crew: test dark trước khi ship$/.test(m.text),
  'done đủ ⑥ mục: ' + m.text)
r = run(['done', 'Z.md', '--did', 'làm', '--test', 'cat', '--evidence', 'ok'])
ok(r.status === 0, 'done 3 mục vẫn chấp nhận: ' + r.stderr)
m = lastMsg()
ok(!/[④⑤⑥]/.test(m.text), 'done thiếu ④⑤⑥ thì output không có mục rỗng: ' + m.text)

appDb.close(); appDb2.close()
rmSync(root, { recursive: true, force: true })
console.log('team-templates: 7 nhóm PASS (plan · done-enforce · done-format · blocked · identity · TEMPLATES.md · hand-back-6-mục)')
