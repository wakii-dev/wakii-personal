#!/usr/bin/env node
// team-ritual — idempotency + 3 output (KB / memory / room). CEO duyệt 14/11.
// Fixture: repo git tạm + docs/knowledge/ + team-chat.db tạm + memory dir tạm.
// Chạy 2 lần cùng --feature: marker KB không nhân đôi, memory không tạo thêm,
// room không post thêm tin ritual.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const RITUAL = join(KIT, 'bin', 'team-ritual')
const { initTeamDb, ensureRoom, insertMessage } = await import(join(KIT, '..', 'lib', 'team-db.mjs'))

const MARKER = (slug) => `<!-- team-ritual:${slug} -->`

function scenario({ bus = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tc-ritual-'))
  const repo = join(root, 'proj')
  mkdirSync(join(repo, 'docs', 'knowledge'), { recursive: true })
  writeFileSync(join(repo, 'docs', 'knowledge', 'proj.md'), '# KB proj\n')
  const g = (args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  g(['init', '-q'])
  g(['config', 'user.email', 't@t.t'])
  g(['config', 'user.name', 't'])
  writeFileSync(join(repo, 'a.txt'), 'x')
  g(['add', 'a.txt'])
  g(['commit', '-q', '--no-gpg-sign', '-m', 'feat(kit): batch C — bins batch C'])
  const appData = join(root, 'appdata')
  mkdirSync(join(appData, 'team-chat'), { recursive: true })
  const db = initTeamDb(join(appData, 'team-chat', 'team-chat.db'))
  ensureRoom(db, 't1', repo)
  for (const m of bus) insertMessage(db, { room: 't1', at: Date.now() - 60_000, ...m })
  db.close()
  const mem = join(root, 'memory')
  mkdirSync(mem, { recursive: true })
  const env = { ...process.env, ORCA_APP_DATA: appData, CAPTAIN_MEMORY_DIR: mem, TEAM_CHAT_MACHINE: '1' }
  const run = (args) => spawnSync(RITUAL, args, { cwd: repo, env, encoding: 'utf8' })
  return { run, repo, mem, dbPath: join(appData, 'team-chat', 'team-chat.db') }
}

const ritualMsgs = (dbPath) => {
  const db = new DatabaseSync(dbPath)
  const rows = db.prepare("SELECT sender, payload FROM messages WHERE room = 't1' AND sender = 'scribe' ORDER BY id").all()
  db.close()
  return rows
}

// ── 1) lần 1: exit 0 + 3 output ──
const s1 = scenario({
  bus: [
    { from: 'captain', role: 'captain', text: 'DONE batch C — verify suite kit xanh + rehash GREEN ① rehash SAU edit cuối ② grep PASS để bắt exit giả ③ fence warn room sai phải loud' },
    { from: 'weaver', role: 'worker', text: 'panel dedupe xong, chờ review' },
  ],
})
const r1 = s1.run(['--feature', 'batch-c', '--since', '24h', '--room', 't1', '--from', 'scribe'])
if (r1.status !== 0) { console.error('1) lần 1 exit ≠ 0: ' + (r1.stderr || r1.stdout)); process.exit(1) }
const kb1 = readFileSync(join(s1.repo, 'docs', 'knowledge', 'proj.md'), 'utf8')
if (!kb1.includes(MARKER('batch-c'))) { console.error('1) KB thiếu marker'); process.exit(1) }
if (!kb1.includes('batch C')) { console.error('1) KB thiếu commit'); process.exit(1) }
if (!/bài học/i.test(kb1)) { console.error('1) KB thiếu mục bài học'); process.exit(1) }
if (!kb1.includes('rehash SAU edit cuối') || !kb1.includes('grep PASS để bắt exit giả')) {
  console.error('1) KB không extract được ①②③ từ tin DONE'); process.exit(1)
}
const memFiles1 = readdirSync(s1.mem)
if (!memFiles1.includes('batch-c.md')) { console.error('1) thiếu memory file batch-c.md: ' + memFiles1); process.exit(1) }
const mem1 = readFileSync(join(s1.mem, 'batch-c.md'), 'utf8')
if (!mem1.includes('name: batch-c') || !mem1.includes('description:')) { console.error('1) memory thiếu frontmatter'); process.exit(1) }
const room1 = ritualMsgs(s1.dbPath)
if (room1.length !== 1) { console.error('1) room phải đúng 1 tin ritual, thấy ' + room1.length); process.exit(1) }
const roomText1 = JSON.parse(room1[0].payload).text
if (!roomText1.includes('rehash SAU edit cuối')) {
  console.error('1) tin room không mang bài học: ' + roomText1); process.exit(1)
}
if (!/batch-c/.test(room1[0].payload)) { console.error('1) tin room không nhắc feature'); process.exit(1) }

// ── 2) lần 2 cùng --feature: không nhân đôi gì ──
const r2 = s1.run(['--feature', 'batch-c', '--since', '24h', '--room', 't1', '--from', 'scribe'])
if (r2.status !== 0) { console.error('2) lần 2 exit ≠ 0: ' + (r2.stderr || r2.stdout)); process.exit(1) }
const kb2 = readFileSync(join(s1.repo, 'docs', 'knowledge', 'proj.md'), 'utf8')
if (kb2.split(MARKER('batch-c')).length - 1 !== 1) { console.error('2) marker KB bị nhân đôi'); process.exit(1) }
if (kb2 !== kb1) { console.error('2) KB bị sửa lần 2'); process.exit(1) }
const memFiles2 = readdirSync(s1.mem)
if (memFiles2.length !== memFiles1.length) { console.error('2) memory bị nhân đôi file'); process.exit(1) }
const room2 = ritualMsgs(s1.dbPath)
if (room2.length !== 1) { console.error('2) room bị post thêm lần 2: ' + room2.length); process.exit(1) }

// ── 3) feature khác → ghi section mới, không đụng section cũ ──
const r3 = s1.run(['--feature', 'batch-d', '--since', '24h', '--room', 't1', '--from', 'scribe'])
if (r3.status !== 0) { console.error('3) feature khác exit ≠ 0: ' + (r3.stderr || r3.stdout)); process.exit(1) }
const kb3 = readFileSync(join(s1.repo, 'docs', 'knowledge', 'proj.md'), 'utf8')
if (kb3.split(MARKER('batch-c')).length - 1 !== 1 || kb3.split(MARKER('batch-d')).length - 1 !== 1) {
  console.error('3) 2 feature phải có 2 marker riêng, mỗi cái đúng 1'); process.exit(1)
}
const memFiles3 = readdirSync(s1.mem)
if (!memFiles3.includes('batch-d.md')) { console.error('3) thiếu memory batch-d.md'); process.exit(1) }

// ── 4) slug bẩn → kebab hoá, không path traversal ──
const r4 = s1.run(['--feature', '../Evil Slug!', '--since', '24h', '--room', 't1', '--from', 'scribe'])
if (r4.status !== 0) { console.error('4) slug bẩn exit ≠ 0: ' + (r4.stderr || r4.stdout)); process.exit(1) }
if (readFileSync(join(s1.repo, 'docs', 'knowledge', 'proj.md'), 'utf8').includes('../')) {
  console.error('4) slug bẩn lọt nguyên văn vào KB'); process.exit(1)
}
const memFiles4 = readdirSync(s1.mem)
if (memFiles4.some((f) => f.includes('..') || f.includes('/'))) { console.error('4) slug bẩn thành tên file memory nguy hiểm'); process.exit(1) }

// ── 5) repo không có docs/knowledge/ → skip + log, exit 0 ──
const s5root = mkdtempSync(join(tmpdir(), 'tc-ritual-nokb-'))
const repo5 = join(s5root, 'proj')
spawnSync('git', ['init', '-q'], { cwd: s5root })
spawnSync('git', ['-C', s5root, 'config', 'user.email', 't@t.t'])
spawnSync('git', ['-C', s5root, 'config', 'user.name', 't'])
writeFileSync(join(s5root, 'a.txt'), 'x')
spawnSync('git', ['-C', s5root, 'add', 'a.txt'])
spawnSync('git', ['-C', s5root, 'commit', '-q', '--no-gpg-sign', '-m', 'x'])
const appData5 = join(s5root, 'appdata')
mkdirSync(join(appData5, 'team-chat'), { recursive: true })
const db5 = initTeamDb(join(appData5, 'team-chat', 'team-chat.db'))
ensureRoom(db5, 't1', repo5); db5.close()
const mem5 = join(s5root, 'memory'); mkdirSync(mem5, { recursive: true })
const r5 = spawnSync(RITUAL, ['--feature', 'f5', '--since', '24h', '--room', 't1', '--from', 'scribe'], {
  cwd: s5root, encoding: 'utf8',
  env: { TEAM_CHAT_DEFAULT_ROOM: 'general', ...process.env, TEAM_CHAT_DEFAULT_ROOM: 'general', ORCA_APP_DATA: appData5, CAPTAIN_MEMORY_DIR: mem5, TEAM_CHAT_MACHINE: '1' },
})
if (r5.status !== 0) { console.error('5) không có docs/knowledge → exit phải 0: ' + (r5.stderr || r5.stdout)); process.exit(1) }
if (!/skip|knowledge/i.test(r5.stdout + r5.stderr)) { console.error('5) phải log skip rõ ràng'); process.exit(1) }
const db5r = new DatabaseSync(join(appData5, 'team-chat', 'team-chat.db'))
const room5 = db5r.prepare("SELECT COUNT(*) c FROM messages WHERE room = 't1'").get().c
db5r.close()
if (room5 !== 1) { console.error('5) KB skip vẫn phải post room đúng 1 tin, thấy ' + room5); process.exit(1) }

console.log('PASS team-ritual (CEO duyệt 14/11): 3 output KB/memory/room + idempotent 2 lần chạy + feature khác ghi riêng + slug bẩn kebab hoá + không có docs/knowledge skip loud')
