#!/usr/bin/env node
// FI-96 SF-B — team-chat open-items: quét DB (messages + workers + events + rooms),
// in open items theo thứ tự xử lý (①lost ②hỏi/blocked ③unack ④undone), mỗi item có "next:".
// DB-only (CEO 10/11): seed qua team-chat.db — hết bus/rooms/.workers/events JSON.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin', 'team-chat')
const root = mkdtempSync(join(tmpdir(), 'tc-open-items-'))
const appData = join(root, 'appdata')
const dbPath = join(appData, 'team-chat', 'team-chat.db')
const { initTeamDb } = await import(join(HERE, '..', '..', 'lib', 'team-db.mjs'))

const now = Date.now()
const T = (minAgo) => now - minAgo * 60000
const stubTerms = join(root, 'terms.json')

const stubOrca = join(root, 'orca-stub.sh')
writeFileSync(stubOrca, '#!/bin/bash\nif [ "$2" = list ]; then cat "$STUB_TERMS"; else exit 3; fi\n')
chmodSync(stubOrca, 0o755)

function scenario({ rooms = {}, workers = {}, msgs = [], events = [], terms = [], rawTerms = null, channel = ['open-items', '--channel', 'alpha'] }) {
  for (const suffix of ['', '-wal', '-shm']) { try { rmSync(dbPath + suffix, { force: true }) } catch { /* chưa có */ } }
  initTeamDb(dbPath)
  const db = new DatabaseSync(dbPath)
  for (const [id, r] of Object.entries(rooms)) {
    db.prepare("INSERT INTO rooms (id, status, created_at) VALUES (?, ?, ?)").run(id, r.status || 'open', r.createdAt ?? T(60))
  }
  for (const [pane, w] of Object.entries(workers)) {
    db.prepare("INSERT INTO workers (pane, name, room, task, run, hired_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(pane, w.name, w.room || 'general', w.task ?? null, w.run ?? null, w.at ?? T(10))
  }
  for (const m of msgs) {
    db.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, 'text', ?, ?)")
      .run(m.channel || 'alpha', m.from, m.role, JSON.stringify({ text: m.text }), m.at)
  }
  for (const ev of events) {
    db.prepare("INSERT INTO events (kind, room, pane, payload, event_id, ts) VALUES (?, ?, NULL, ?, ?, ?)")
      .run(ev.kind, ev.repoId, JSON.stringify(ev), ev.id, ev.at)
  }
  db.close()
  writeFileSync(stubTerms, rawTerms ?? JSON.stringify({ result: { terminals: terms.map((h) => ({ handle: h })) } }))
  const r = spawnSync('bash', [BIN, ...channel], {
    encoding: 'utf8',
    env: {
      ...process.env, HOME: root, STUB_TERMS: stubTerms, ORCA_BIN: stubOrca,
      ORCA_APP_DATA: appData, PYTHONUTF8: '1',
    },
  })
  return r
}

const roomsBase = { alpha: { status: 'open', createdAt: T(60) }, beta: { status: 'open', createdAt: T(59) } }

// ── 1) ①②④ trong 1 room + nhiễu không đếm nhầm (③UNACK test riêng ở 2 — heuristic
//      theo timestamp: tin owner sau chip "chạm" chip, nên chip + UNACK không cùng hiện) ──
const r1 = scenario({
  rooms: roomsBase,
  msgs: [
    { at: T(50), from: 'smith', role: 'worker', text: 'DONE t1 — ① xong ② test ③ evidence' }, // worker đã DONE — nhiễu
    { at: T(40), from: 'ceo', role: 'owner', text: 'bắt đầu gói A' }, // ACKed bởi worker T(35) — nhiễu
    { at: T(35), from: 'smith', role: 'worker', text: 'ok nhận gói A' },
    { at: T(28), from: 'vic', role: 'worker', text: '[HỎI] chip đã được captain trả lời' }, // captain T(26) trả lời — nhiễu
    { at: T(26), from: 'captain', role: 'captain', text: 'chip đó chọn (a)' },
    { at: T(20), from: 'vic', role: 'worker', text: 'BLOCKED gate không mở được' }, // ② BLOCKED chưa trả lời
    { at: T(15), from: 'kate', role: 'worker', text: '[HỎI] chọn (a) hay (b)?' }, // ② HỎI chưa trả lời
    { at: T(14), from: 'x', role: 'worker', text: '{dòng payload hỏng không chết lệnh' },
  ],
  workers: {
    term_alive: { name: 'smith', room: 'alpha', at: T(55), task: 't1', run: 'r1' },
    term_dead: { name: 'kate', room: 'alpha', at: T(16), task: 't2', run: 'r1' }, // ① LOST (subsume UNDONE)
    term_live2: { name: 'dave', room: 'alpha', at: T(8), task: 't3', run: 'r1' }, // ④ UNDONE
    term_beta: { name: 'other', room: 'beta', at: T(7), task: 't4' }, // room khác — phải loại
    term_event: { name: 'eve', room: 'alpha', at: T(9), task: 't9', run: 'r1' }, // event worker.done — không flag
    'pane-không-term': { name: 'p0', room: 'alpha', at: T(6), task: 't5' }, // không term_ — parity watchdog
  },
  events: [{ v: 1, id: 'e1', at: T(5), kind: 'worker.done', repoId: 'r1', runId: 'r1', taskId: 't9', actor: 'eve', data: {} }],
  terms: ['term_alive', 'term_live2', 'term_event'],
})
if (r1.status !== 0) { console.error('1) exit ≠ 0: ' + r1.stderr); process.exit(1) }
const lines1 = r1.stdout.trim().split('\n')
if (lines1.length !== 4) { console.error('1) kỳ 4 item, thấy ' + lines1.length + ':\n' + r1.stdout); process.exit(1) }
const order1 = ['LOST', 'BLOCKED', 'HỎI', 'UNDONE']
for (let i = 0; i < 4; i++) {
  if (!lines1[i].startsWith(`${i + 1} ${order1[i]}`)) {
    console.error(`1) vị trí ${i + 1} kỳ ${order1[i]}, thấy: ${lines1[i]}`); process.exit(1)
  }
  if (!lines1[i].includes(' — next: ')) { console.error('1) thiếu next: — ' + lines1[i]); process.exit(1) }
}
for (const noise of ['smith', 'eve', 'p0', 'other']) {
  if (r1.stdout.includes(`'${noise}'`)) { console.error('1) đếm nhầm nhiễu: ' + noise); process.exit(1) }
}

// ── 2) ③UNACK + ④UNDONE (room beta): tin owner cuối chưa ACK, owner đầu đã ACK ──
const r2 = scenario({
  rooms: roomsBase,
  msgs: [
    { at: T(30), from: 'ceo', role: 'owner', text: 'bắt đầu gói B', channel: 'beta' }, // ACKed bởi worker T(25) — nhiễu
    { at: T(25), from: 'bee', role: 'worker', text: 'ok nhận gói B', channel: 'beta' },
    { at: T(20), from: 'ceo', role: 'owner', text: 'xong gói B chưa?', channel: 'beta' }, // ③ UNACK
  ],
  workers: { term_beta1: { name: 'bee', room: 'beta', at: T(10), task: 'b1', run: 'r1' } }, // ④ UNDONE
  terms: ['term_beta1'],
  channel: ['open-items', '--channel', 'beta'],
})
if (r2.status !== 0) { console.error('2) exit ≠ 0: ' + r2.stderr); process.exit(1) }
const lines2 = r2.stdout.trim().split('\n')
if (lines2.length !== 2 || !lines2[0].startsWith('1 UNACK') || !lines2[1].startsWith('2 UNDONE')) {
  console.error('2) kỳ [UNACK, UNDONE]:\n' + r2.stdout); process.exit(1)
}

// ── 3) DB rỗng → room sạch ──
const r3 = scenario({ rooms: { alpha: { status: 'open', createdAt: T(60) } }, msgs: [], workers: {}, terms: [] })
if (r3.status !== 0 || !r3.stdout.includes('sạch')) { console.error('3) kỳ room sạch: ' + r3.stdout + r3.stderr); process.exit(1) }

// ── 4) default channel = room open mới nhất (không --channel) ──
const r4 = scenario({
  rooms: { newer: { status: 'open', createdAt: T(10) }, older: { status: 'open', createdAt: T(50) } },
  msgs: [{ at: T(10), from: 'ceo', role: 'owner', channel: 'newer', text: 'lệnh mới nhất' }],
  workers: {}, terms: [], channel: ['open-items'],
})
if (r4.status !== 0 || !r4.stdout.includes('UNACK') || !r4.stdout.includes('lệnh mới nhất')) {
  console.error('4) default channel sai: ' + r4.stdout + r4.stderr); process.exit(1)
}

// ── 5) fail-soft: terminal list hỏng → bỏ qua LOST, không false-positive respawn ──
const r5 = scenario({
  rooms: roomsBase,
  msgs: [{ at: T(10), from: 'ceo', role: 'owner', text: 'còn việc không?' }],
  workers: { term_dead: { name: 'ghost', room: 'alpha', at: T(12), task: 't2' } },
  rawTerms: '{not json', // stub trả JSON sai → parse fail → fail-soft
})
if (r5.status !== 0) { console.error('5) exit ≠ 0: ' + r5.stderr); process.exit(1) }
if (r5.stdout.includes('LOST')) { console.error('5) terminal list hỏng mà vẫn flag LOST'); process.exit(1) }
if (!r5.stdout.includes('UNACK')) { console.error('5) mất UNACK khi terminal list hỏng: ' + r5.stdout); process.exit(1) }

// ── 6) item treo >24h → flag [STALE >24h] đầu dòng; item tươi không flag (CEO 12/11 mục 9) ──
const r6 = scenario({
  rooms: roomsBase,
  msgs: [
    { at: T(25 * 60), from: 'old', role: 'worker', text: '[HỎI] chip treo từ hôm qua (25h)' }, // ② stale
    { at: T(10), from: 'new', role: 'worker', text: '[HỎI] chip tươi' }, // ② tươi
  ],
  workers: {}, terms: [],
})
if (r6.status !== 0) { console.error('6) exit ≠ 0: ' + r6.stderr); process.exit(1) }
const lines6 = r6.stdout.trim().split('\n')
if (lines6.length !== 2) { console.error('6) kỳ 2 item, thấy ' + lines6.length + ':\n' + r6.stdout); process.exit(1) }
// stale (25h) cũ hơn → xếp trước (sort theo at trong cùng cat)
if (!lines6[0].startsWith('1 [STALE >24h] HỎI')) { console.error('6) item stale thiếu flag đầu dòng: ' + lines6[0]); process.exit(1) }
if (!lines6[1].startsWith('2 HỎI') || lines6[1].includes('[STALE')) { console.error('6) item tươi bị gắn flag stale: ' + lines6[1]); process.exit(1) }

// ── 7) sender 'portal' (machine seat) role owner KHÔNG bị flag UNACK; sender khác vẫn flag ──
const r7 = scenario({
  rooms: roomsBase,
  msgs: [
    { at: T(10), from: 'portal', role: 'owner', text: 'deploy xong rồi nhé' }, // machine — phải bỏ qua
    { at: T(9), from: 'wakii', role: 'owner', text: 'chạy lại test đi' }, // ③ UNACK thật
  ],
  workers: {}, terms: [],
})
if (r7.status !== 0) { console.error(`7) exit ≠ 0: ${r7.stderr}`); process.exit(1) }
if (r7.stdout.includes('UNACK tin Wakii portal')) {
  console.error(`7) portal bị đếm UNACK (machine sender phải bỏ qua):\n${r7.stdout}`); process.exit(1)
}
if (!r7.stdout.includes('UNACK tin Wakii wakii')) {
  console.error(`7) mất UNACK tin owner sender=wakii — skip quá rộng:\n${r7.stdout}`); process.exit(1)
}

// ── 8) cat-2: chip HỎI worker-role của portal KHÔNG thành item; sender khác vẫn chip ──
const r8 = scenario({
  rooms: roomsBase,
  msgs: [
    { at: T(10), from: 'portal', role: 'worker', text: '[HỎI] chip portal cần trả lời' }, // machine drift — chip phải bỏ qua
    { at: T(9), from: 'bee', role: 'worker', text: '[HỎI] chip bee chưa trả lời' }, // chip thật — vẫn flag
  ],
  workers: {}, terms: [],
})
if (r8.status !== 0) { console.error(`8) exit ≠ 0: ${r8.stderr}`); process.exit(1) }
if (r8.stdout.includes('HỎI từ portal')) {
  console.error(`8) chip portal bị đếm HỎI (machine sender phải bỏ qua):\n${r8.stdout}`); process.exit(1)
}
if (!r8.stdout.includes('HỎI từ bee')) {
  console.error(`8) mất chip HỎI sender=bee — skip quá rộng:\n${r8.stdout}`); process.exit(1)
}

console.log('PASS team-chat open-items (FI-96 SF-B — DB): thứ tự ①②③④ + next: + room sạch + default channel + fail-soft LOST + flag STALE >24h + portal khỏi UNACK + khỏi chip HỎI')
