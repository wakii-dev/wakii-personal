#!/usr/bin/env node
// GH#236 — worker memory 2 chiều: brief nạp SEAT memory (homes/<seat>/<room>/
// MEMORY.md + memory/*.md, fallback legacy cấp ghế) ngoài bot memory. Pattern
// team-session-brief-bot-memory.test.mjs — fake HOME/ORCA_APP_DATA, load module
// python trực tiếp. RED trước khi có seat_memory_brief.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin', 'team-session-brief')
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1) } }

const callFn = (home, envAppData, name, room) => execFileSync('python3', ['-I', '-c', `
import importlib.util, importlib.machinery
loader = importlib.machinery.SourceFileLoader('tsb', ${JSON.stringify(BIN)})
spec = importlib.util.spec_from_loader('tsb', loader)
m = importlib.util.module_from_spec(spec)
loader.exec_module(m)
m.seat_memory_brief(${JSON.stringify(name)}, ${JSON.stringify(room)})
`], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, ORCA_APP_DATA: envAppData || '' } })

// 1) seat home có MEMORY.md theo room → in khối Seat memory + nội dung
const home1 = mkdtempSync(join(tmpdir(), 'tsb-sm-'))
mkdirSync(join(home1, 'Library', 'Application Support', 'orca', 'team-chat', 'homes', 'weaver', 'orca'), { recursive: true })
writeFileSync(join(home1, 'Library', 'Application Support', 'orca', 'team-chat', 'homes', 'weaver', 'orca', 'MEMORY.md'),
  '- 2026-11-22 kit verbatim-sync phải ignore lint globs · from: orca\n')
let out = callFn(home1, '', 'weaver', 'orca')
ok(out.includes('Seat memory'), 'in header khối Seat memory')
ok(out.includes('kit verbatim-sync phải ignore lint globs'), 'nội dung MEMORY.md room nguyên văn')

// 2) room chưa có file → fallback legacy MEMORY.md cấp ghế
mkdirSync(join(home1, 'Library', 'Application Support', 'orca', 'team-chat', 'homes', 'weaver'), { recursive: true })
writeFileSync(join(home1, 'Library', 'Application Support', 'orca', 'team-chat', 'homes', 'weaver', 'MEMORY.md'),
  '- fact legacy cấp ghế\n')
out = callFn(home1, '', 'weaver', 'wakii')
ok(out.includes('fact legacy cấp ghế'), 'room thiếu file → fallback legacy cấp ghế')

// 3) room có file → thắng legacy (không in dòng legacy thay thế)
out = callFn(home1, '', 'weaver', 'orca')
ok(!out.includes('fact legacy cấp ghế'), 'room có file → không rơi legacy')

// 4) memory/*.md topic files trong scope room → nạp theo
mkdirSync(join(home1, 'Library', 'Application Support', 'orca', 'team-chat', 'homes', 'weaver', 'orca', 'memory'), { recursive: true })
writeFileSync(join(home1, 'Library', 'Application Support', 'orca', 'team-chat', 'homes', 'weaver', 'orca', 'memory', 'kit-drift.md'),
  '- topic kit-drift: sync bin sau khi đổi resources\n')
out = callFn(home1, '', 'weaver', 'orca')
ok(out.includes('topic kit-drift: sync bin sau khi đổi resources'), 'memory/<topic>.md được nạp')

// 5) seat thiếu → skip sạch
out = callFn(home1, '', 'ghost', 'orca')
ok(out.trim() === '', 'seat thiếu → output rỗng')

// 6) seat id cần chuẩn hoá (Weaver có hoa) → vẫn khớp folder weaver
out = callFn(home1, '', 'Weaver', 'orca')
ok(out.includes('Seat memory') && out.includes('kit verbatim-sync'), 'seat id hoa → normalize khớp folder')

// 7) ORCA_APP_DATA lệch → root <env>/team-chat/homes (dev/isolated)
const appDev = mkdtempSync(join(tmpdir(), 'tsb-sm-dev-'))
mkdirSync(join(appDev, 'team-chat', 'homes', 'mason', 'orca'), { recursive: true })
writeFileSync(join(appDev, 'team-chat', 'homes', 'mason', 'orca', 'MEMORY.md'), '- fact mason dev\n')
out = callFn(mkdtempSync(join(tmpdir(), 'tsb-sm-h2-')), appDev, 'mason', 'orca')
ok(out.includes('fact mason dev'), 'dev appdata → <env>/team-chat/homes')

// 8) flag --bot-memory --room — team-orch spawn brief dùng chung: in CẢ bot + seat
// (HOME=home1: bot tại <HOME>/.orca/bots, seat tại <HOME>/Library/.../team-chat/homes)
mkdirSync(join(home1, '.orca', 'bots', 'weaver'), { recursive: true })
writeFileSync(join(home1, '.orca', 'bots', 'weaver', 'MEMORY.md'), '- bot fact weaver\n')
const r = spawnSync('python3', ['-I', BIN, '--bot-memory', 'weaver', '--room', 'orca'],
  { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home1, ORCA_APP_DATA: '' } })
ok(r.status === 0, '--bot-memory --room exit 0')
ok((r.stdout || '').includes('## Bot memory (weaver)'), 'flag in khối bot memory')
ok((r.stdout || '').includes('kit verbatim-sync'), 'flag in khối seat memory (room)')

console.log('PASS team-session-brief seat-memory 10/10')
