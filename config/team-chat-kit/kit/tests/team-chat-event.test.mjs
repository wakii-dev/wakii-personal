#!/usr/bin/env node
// T1 — team-chat event: phát machine event đúng schema §1 (id theo sourceEntityId — vòng 5).
// DB-only (CEO 10/11): event vào bảng events (dedup qua event_id unique) — hết events.jsonl.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const BIN = join(KIT, 'bin', 'team-chat')
const home = mkdtempSync(join(tmpdir(), 'tc-event-'))
const appData = join(home, 'appdata')
const dbPath = join(appData, 'team-chat', 'team-chat.db')
const env = { ...process.env, HOME: home, ORCA_APP_DATA: appData }

// schema do plugin init — mô phỏng plugin start
const { initTeamDb } = await import(join(KIT, '..', 'lib', 'team-db.mjs'))
initTeamDb(dbPath)

const run = (args) => execFileSync(BIN, args, { env, encoding: 'utf8' })

// 1) shape đủ + id theo entity (taskId là source)
const out = run(['event', 'worker.done', '--repo', 'r1', '--run-id', 'run_1', '--task-id', 'task_9',
  '--actor', 'smith', '--data', '{"diff":"+1/-0"}'])
if (!out.includes('→ event')) { console.error('không in xác nhận'); process.exit(1) }
const db = new DatabaseSync(dbPath)
const row = db.prepare("SELECT kind, event_id, payload, room FROM events WHERE kind = 'worker.done'").get()
if (!row) { console.error('event không vào bảng events'); process.exit(1) }
const line = { ...JSON.parse(row.payload), kind: row.kind, at: JSON.parse(row.payload).at || 0 }
for (const k of ['v', 'id', 'at', 'kind', 'repoId', 'runId', 'taskId', 'actor', 'data']) {
  if (!(k in JSON.parse(row.payload))) { console.error('thiếu field ' + k); process.exit(1) }
}
if (line.kind !== 'worker.done' || line.v !== 1 || line.repoId !== 'r1' || row.event_id.length !== 12) process.exit(1)
const expectId = createHash('sha1').update('worker.done|task_9').digest('hex').slice(0, 12)
if (row.event_id !== expectId) { console.error(`id sai công thức entity: ${row.event_id} ≠ ${expectId}`); process.exit(1) }

// 2) dedup: phát lại cùng entity → cùng id → chỉ 1 hàng
run(['event', 'worker.done', '--repo', 'r1', '--run-id', 'run_1', '--task-id', 'task_9',
  '--actor', 'smith', '--data', '{}'])
if (db.prepare("SELECT COUNT(*) c FROM events WHERE kind = 'worker.done'").get().c !== 1) {
  console.error('dedup fail — >1 hàng events'); process.exit(1)
}

// 3) --repo bắt buộc
let rc = 0
try { execFileSync(BIN, ['event', 'worker.done', '--actor', 'x'], { env, encoding: 'utf8', stdio: 'pipe' }) } catch { rc = 1 }
if (rc === 0) { console.error('thiếu --repo phải exit ≠ 0'); process.exit(1) }

// 4) event khác taskId → hàng riêng (không dính dedup)
const who = execFileSync(BIN, ['event', 'worker.done', '--repo', 'r1', '--task-id', 'task_z', '--actor', 'a'],
  { env, encoding: 'utf8' })
if (!who.includes('→ event')) process.exit(1)
if (db.prepare("SELECT COUNT(*) c FROM events").get().c !== 2) process.exit(1)
db.close()
console.log('PASS team-chat event (T1 — DB events + dedup event_id)')
