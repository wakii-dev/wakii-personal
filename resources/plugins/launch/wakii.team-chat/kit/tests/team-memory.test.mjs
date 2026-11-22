#!/usr/bin/env node
// Worker memory 2 chiều S2+S3 — bin team-memory: append fact vào
// bots/<bot>/memory/<topic>.md kèm provenance BOT_MEMORY_SOURCE_SEPARATOR,
// dedupe trùng, redact pattern story-guard-secrets, cap spam theo worker+topic+ngày,
// --remind in lời nhắc (SessionEnd hook KHÔNG tự ghi).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync as rf } from 'node:fs'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin', 'team-memory')
const ORCH = join(HERE, '..', 'bin', 'team-orch')
const KIT_JSON = join(HERE, '..', 'kit.json')
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1) } }
const today = new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD theo local (không UTC)

// Root theo rule botsRootFolder: ORCA_APP_DATA lệch profile chuẩn → <env>/bots.
const app = mkdtempSync(join(tmpdir(), 'tm-app-'))
const envOf = (home) => ({ PATH: process.env.PATH, HOME: home, ORCA_APP_DATA: app })
const seedBot = (name, home) => {
  mkdirSync(join(app, 'bots', name, 'memory'), { recursive: true })
  writeFileSync(join(app, 'bots', name, 'SOUL.md'), 'SOUL CỦA ' + name + '\n')
  if (home) return join(app, 'bots', name)
  return join(app, 'bots', name)
}
const run = (args, env) => spawnSync('python3', ['-I', BIN, ...args], { encoding: 'utf8', env })

// 1) append 1 fact → dòng "- <fact> · from: worker <bot> <YYYY-MM-DD>"
seedBot('smith')
let r = run(['--bot', 'smith', '--topic', 'dispatch-quirks', '--fact', 'kv captain.alive vuốt mỗi tick'], envOf(app))
ok(r.status === 0, 'append fact đầu exit 0, stderr: ' + r.stderr)
const topicPath = join(app, 'bots', 'smith', 'memory', 'dispatch-quirks.md')
ok(existsSync(topicPath), 'file memory/<topic>.md được tạo')
const line1 = readFileSync(topicPath, 'utf8').trimEnd().split('\n')[0]
ok(line1 === `- kv captain.alive vuốt mỗi tick · from: worker smith ${today}`,
  'dòng fact + provenance khớp BOT_MEMORY_SOURCE_SEPARATOR, thấy: ' + line1)

// 2) dedupe — fact trùng → skip, file không thêm dòng
r = run(['--bot', 'smith', '--topic', 'dispatch-quirks', '--fact', 'kv captain.alive vuốt mỗi tick'], envOf(app))
ok(r.status === 0, 'dedupe exit 0 (không lỗi)')
ok(readFileSync(topicPath, 'utf8').trimEnd().split('\n').length === 1, 'dedupe: file vẫn 1 dòng')

// 3) bot không tồn tại → exit lỗi rõ, KHÔNG tạo folder bot ma
const ghostHome = mkdtempSync(join(tmpdir(), 'tm-ghost-'))
r = run(['--bot', 'ghost', '--topic', 't', '--fact', 'x'], envOf(ghostHome))
ok(r.status !== 0, 'bot thiếu → exit khác 0')
ok((r.stderr || '').includes('ghost'), 'stderr nêu rõ bot thiếu')
ok(!existsSync(join(app, 'bots', 'ghost')), 'KHÔNG tạo folder bot ma')

// 4) redact — fact khớp pattern story-guard-secrets → chặn ghi
r = run(['--bot', 'smith', '--topic', 'dispatch-quirks', '--fact', 'key la AKIAIOSFODNN7EXAMPLE nhúng'], envOf(app))
ok(r.status !== 0, 'secret pattern → chặn exit khác 0')
ok(!readFileSync(topicPath, 'utf8').includes('AKIA'), 'secret KHÔNG rò vào file')

// 5) cap spam — cùng worker+topic quá 5 dòng/ngày → chặn dòng thứ 6
for (let i = 1; i <= 5; i++) {
  r = run(['--bot', 'smith', '--topic', 'cap-topic', '--fact', 'fact riêng ' + i], envOf(app))
  ok(r.status === 0, 'fact ' + i + '/5 trong cap exit 0')
}
r = run(['--bot', 'smith', '--topic', 'cap-topic', '--fact', 'fact riêng 6 vượt cap'], envOf(app))
ok(r.status !== 0, 'dòng thứ 6 cùng ngày → chặn')
ok(readFileSync(join(app, 'bots', 'smith', 'memory', 'cap-topic.md'), 'utf8').split('\n').filter(l => l.trim()).length === 5,
  'file giữ đúng 5 dòng')

// 6) --remind — lời nhắc tự chốt, KHÔNG ghi gì
r = run(['--remind'], envOf(app))
ok(r.status === 0, '--remind exit 0')
ok((r.stdout || '').includes('team-memory'), '--remind in cách gọi team-memory')

// 7) root rule profile chuẩn — ORCA_APP_DATA trỏ ~/.orca → root ~/.orca/bots
const homeStd = mkdtempSync(join(tmpdir(), 'tm-home-'))
mkdirSync(join(homeStd, '.orca', 'bots', 'weaver', 'memory'), { recursive: true })
const envStd = { PATH: process.env.PATH, HOME: homeStd, ORCA_APP_DATA: join(homeStd, '.orca') }
r = run(['--bot', 'weaver', '--topic', 'layout', '--fact', 'grid full → reviewer inline'], envStd)
ok(r.status === 0, 'profile chuẩn exit 0')
ok(existsSync(join(homeStd, '.orca', 'bots', 'weaver', 'memory', 'layout.md')),
  'ORCA_APP_DATA=~/.orca → ghi ~/.orca/bots (không phải <env>/bots)')
ok(!existsSync(join(homeStd, '.orca', 'bots', 'bots')), 'không tạo <env>/bots lồng')

// 7b) profile chuẩn darwin — ORCA_APP_DATA=~/Library/Application Support/orca → ~/.orca/bots
mkdirSync(join(homeStd, 'Library', 'Application Support', 'orca'), { recursive: true })
mkdirSync(join(homeStd, '.orca', 'bots', 'mason', 'memory'), { recursive: true })
r = run(['--bot', 'mason', '--topic', 'fixture', '--fact', 'fixture server chỉ main repo'], envStd)
ok(r.status === 0, 'appdata darwin exit 0')
ok(existsSync(join(homeStd, '.orca', 'bots', 'mason', 'memory', 'fixture.md')),
  'ORCA_APP_DATA=~/Library/Application Support/orca → ~/.orca/bots')

// 8) wire — install_worker_hooks đăng ký SessionEnd qua team-memory --remind (không tự ghi)
const orchSrc = rf(ORCH, 'utf8')
ok(orchSrc.includes('SessionEnd'), 'team-orch install_hooks có SessionEnd')
ok(orchSrc.includes('team-memory') && orchSrc.includes('--remind'),
  'SessionEnd wire qua team-memory --remind')
const hookBlock = orchSrc.slice(orchSrc.indexOf('install_worker_hooks'), orchSrc.indexOf('case "$CMD"'))
ok(hookBlock.includes('MEM_BIN') && /up\("SessionEnd",\s*"",\s*mem\)/.test(hookBlock),
  'up("SessionEnd", "", mem) trong install_worker_hooks')

// 9) kit.json provides[] có team-memory (rule bin mới ⇒ provides)
const provides = JSON.parse(rf(KIT_JSON, 'utf8')).provides.map(p => p.name)
ok(provides.includes('team-memory'), 'kit.json provides[] có team-memory')

// 10) report — HOI-75: đếm dòng worker / tổng / cửa sổ 7 ngày + --json
// root envStd: weaver có 1 worker dòng (test 7, layout) + mason 1 (test 7b) → 2/2 bot,
// MEMORY.md (ngoài memory/) không đếm, bot không có memory/ → bị bỏ qua.
writeFileSync(join(homeStd, '.orca', 'bots', 'weaver', 'MEMORY.md'), '- bot tự ghi\n')
mkdirSync(join(homeStd, '.orca', 'bots', 'no-memory-dir'), { recursive: true })
r = run(['report', '--json'], envStd)
ok(r.status === 0, 'report --json exit 0, stderr: ' + r.stderr)
const rep = JSON.parse(r.stdout)
ok(rep.bots === 2, 'report: 2 bot có memory/ (bỏ qua bot không có memory/), thấy: ' + rep.bots)
ok(rep.bots_with_worker_memory === 2, 'report: 2 bot có dòng worker')
ok(rep.writeback_rate === 1, 'report: writeback_rate 1')
ok(rep.worker_lines === 2 && rep.worker_lines_7d === 2, 'report: 2 worker dòng, hết trong 7 ngày')
const weaverRow = rep.bot_list.find(b => b.bot === 'weaver')
ok(weaverRow && weaverRow.worker_lines === 1 && weaverRow.lines === 1,
  'report: weaver 1 worker dòng (MEMORY.md ngoài memory/ không đếm)')
// provenance được trích trong NỘI DUNG fact (giữa dòng) → không đếm đôi
writeFileSync(join(homeStd, '.orca', 'bots', 'weaver', 'memory', 'tricky.md'),
  `- nhắc format provenance ' · from: worker fake 2020-01-01' giữa dòng · from: worker weaver ${today}\n`)
r = run(['report', '--json'], envStd)
ok(JSON.parse(r.stdout).bot_list.find(b => b.bot === 'weaver').worker_lines === 2,
  'report: chỉ provenance CUỐI dòng được đếm (regex anchor $)')
r = run(['report'], envStd)
ok(r.status === 0 && (r.stdout || '').includes('worker-memory report'), 'report human in summary')
// report trên root rỗng → bots 0, rate null, không crash
const emptyApp = mkdtempSync(join(tmpdir(), 'tm-empty-'))
r = run(['report', '--json'], { PATH: process.env.PATH, HOME: mkdtempSync(join(tmpdir(), 'tm-eh-')), ORCA_APP_DATA: emptyApp })
ok(r.status === 0 && JSON.parse(r.stdout).bots === 0 && JSON.parse(r.stdout).writeback_rate === null,
  'report root rỗng: bots 0, rate null, exit 0')

console.log('PASS team-memory')
