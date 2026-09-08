#!/usr/bin/env node
// Zero-dep test cho registerStoryMcpServer + registerStoryMcpKiro
// (wakii-dev/wakii#5) — merge không overwrite ~/.claude.json và
// ~/.kiro/settings/mcp.json. Mock orca (capture log) + injectable path trong
// tmpdir(); KHÔNG BAO GIỜ chạm file thật: cuối run so raw bytes HOME trước/sau
// — lệch = FAIL cứng.
// Chạy: node tests/register-story-mcp-tests.mjs  (exit 0 = pass)
// KIT_MAIN=<path main.mjs> — override target.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const testsDir = dirname(fileURLToPath(import.meta.url))
const mainPath = resolve(testsDir, process.env.KIT_MAIN || '../main.mjs')
const { registerStoryMcpServer, registerStoryMcpKiro } = await import(mainPath)

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// ---- mock orca: capture log -------------------------------------------------
function mockOrca() {
  const calls = { logs: [] }
  return {
    calls,
    log: (...a) => { calls.logs.push(a.join(' ')) },
    host: { call: async () => ({ ok: true }) }
  }
}

const tempDirs = []
function tempDir(tag) {
  const dir = mkdtempSync(join(tmpdir(), `wakii-mcp-reg-${tag}-`))
  if (!dir.startsWith(tmpdir())) throw new Error('temp root ngoài tmpdir — dừng')
  tempDirs.push(dir)
  return dir
}

// Command mong đợi: binDir pass vào hàm + tên bin kit
const BIN_DIR = join(tempDir('bin'), 'bin') // không cần tồn tại trên đĩa
const EXPECTED_COMMAND = join(BIN_DIR, 'wakii-mcp-server')
const ENTRY = { type: 'stdio', command: EXPECTED_COMMAND, args: [] }

function writeCfg(dir, obj, { indent = 2 } = {}) {
  const p = join(dir, '.claude.json')
  writeFileSync(p, JSON.stringify(obj, null, indent))
  return p
}
const readCfg = (dir) => JSON.parse(readFileSync(join(dir, '.claude.json'), 'utf8'))
const readRaw = (dir) => readFileSync(join(dir, '.claude.json'), 'utf8')
const noTmpLeftover = (dir) =>
  readdirSync(dir).every((f) => !f.includes('.wakii-story-') || !f.endsWith('.tmp'))

// ---- runner -----------------------------------------------------------------
let pass = 0
let fail = 0
const failures = []
function check(caseId, name, cond, detail = '') {
  const ok = cond === true
  if (ok) pass++
  else { fail++; failures.push(`${caseId} ${name}${detail ? ' — ' + detail : ''}`) }
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${caseId} ${name}${ok ? '' : ' — ' + (detail || 'assert sai')}`)
}
async function runCase(caseId, fn) {
  console.log(`\n== ${caseId} ==`)
  try { await fn() } catch (err) {
    fail++
    failures.push(`${caseId} CRASHED: ${err.message}`)
    console.log(`  [FAIL] ${caseId} crashed: ${err.message}`)
  }
}

// HOME guard: file thật không được đụng trong toàn bộ run
const homeCfg = join(process.env.HOME || '', '.claude.json')
const homeBefore = existsSync(homeCfg) ? readFileSync(homeCfg) : null
const kiroCfg = join(process.env.HOME || '', '.kiro', 'settings', 'mcp.json')
const kiroBefore = existsSync(kiroCfg) ? readFileSync(kiroCfg) : null

// [1] file chưa tồn tại → tạo minimal, KHÔNG field lạ
await runCase('[1] fresh-create', async () => {
  const dir = tempDir('1')
  const orca = mockOrca()
  const r = registerStoryMcpServer(orca, BIN_DIR, { configPath: join(dir, '.claude.json') })
  check('[1]', 'return true', r === true, `got ${r}`)
  check('[1]', 'file được tạo', existsSync(join(dir, '.claude.json')))
  const cfg = readCfg(dir)
  check('[1]', 'đúng duy nhất mcpServers.wakii-story', sameJson(cfg, { mcpServers: { 'wakii-story': ENTRY } }), JSON.stringify(cfg))
  check('[1]', 'log đúng 1 dòng "registered"', orca.calls.logs.length === 1 && orca.calls.logs[0].includes('registered'), JSON.stringify(orca.calls.logs))
  check('[1]', 'không sót tmp', noTmpLeftover(dir))
})

// [2] đã có mcpServers với server khác → foo giữ nguyên + wakii-story thêm đúng
await runCase('[2] merge-preserve', async () => {
  const dir = tempDir('2')
  const before = {
    hasCompletedOnboarding: true,
    projects: { '/tmp/x': { allowedTools: ['Bash'] } },
    mcpServers: { foo: { type: 'stdio', command: '/bin/foo', args: ['--x'] } }
  }
  const p = writeCfg(dir, before)
  const orca = mockOrca()
  const r = registerStoryMcpServer(orca, BIN_DIR, { configPath: p })
  check('[2]', 'return true', r === true, `got ${r}`)
  const cfg = readCfg(dir)
  check('[2]', 'foo giữ nguyên', sameJson(cfg.mcpServers.foo, before.mcpServers.foo), JSON.stringify(cfg.mcpServers.foo))
  check('[2]', 'wakii-story thêm đúng entry', sameJson(cfg.mcpServers['wakii-story'], ENTRY), JSON.stringify(cfg.mcpServers['wakii-story']))
  check('[2]', 'field ngoài mcpServers giữ nguyên', cfg.hasCompletedOnboarding === true && sameJson(cfg.projects, before.projects), JSON.stringify(cfg))
  check('[2]', 'log đúng 1 dòng "registered"', orca.calls.logs.length === 1 && orca.calls.logs[0].includes('registered'), JSON.stringify(orca.calls.logs))
  check('[2]', 'không sót tmp', noTmpLeftover(dir))
})

// [3] wakii-story đã đúng command → không ghi gì (raw bytes nguyên vẹn)
await runCase('[3] idempotent-skip', async () => {
  const dir = tempDir('3')
  const before = {
    theme: 'dark',
    mcpServers: { 'wakii-story': { type: 'stdio', command: EXPECTED_COMMAND, args: [] } }
  }
  const p = writeCfg(dir, before)
  const rawBefore = readRaw(dir)
  const orca = mockOrca()
  const r = registerStoryMcpServer(orca, BIN_DIR, { configPath: p })
  check('[3]', 'return true (đã đúng)', r === true, `got ${r}`)
  check('[3]', 'raw file KHÔNG đổi (không ghi)', readRaw(dir) === rawBefore)
  check('[3]', 'KHÔNG log (không ghi)', orca.calls.logs.length === 0, JSON.stringify(orca.calls.logs))
})

// [4] file JSON hỏng → KHÔNG ghi + log cảnh báo
await runCase('[4] corrupt-json', async () => {
  const dir = tempDir('4')
  const p = join(dir, '.claude.json')
  writeFileSync(p, '{oops not json')
  const rawBefore = readRaw(dir)
  const orca = mockOrca()
  const r = registerStoryMcpServer(orca, BIN_DIR, { configPath: p })
  check('[4]', 'return false (skip)', r === false, `got ${r}`)
  check('[4]', 'raw file KHÔNG đổi (không ghi đè config hỏng)', readRaw(dir) === rawBefore)
  check('[4]', 'log cảnh báo đúng 1 dòng', orca.calls.logs.length === 1 && /skip/i.test(orca.calls.logs[0]), JSON.stringify(orca.calls.logs))
})

// [5] entry cũ trỏ path sai → cập nhật command, entry khác giữ nguyên
await runCase('[5] stale-command-update', async () => {
  const dir = tempDir('5')
  const before = {
    mcpServers: {
      foo: { type: 'stdio', command: '/bin/foo', args: [] },
      'wakii-story': { type: 'stdio', command: '/old/path/wakii-mcp-server', args: [] }
    }
  }
  const p = writeCfg(dir, before)
  const orca = mockOrca()
  const r = registerStoryMcpServer(orca, BIN_DIR, { configPath: p })
  check('[5]', 'return true', r === true, `got ${r}`)
  const cfg = readCfg(dir)
  check('[5]', 'command cập nhật đúng path mới', cfg.mcpServers['wakii-story'].command === EXPECTED_COMMAND)
  check('[5]', 'foo giữ nguyên', sameJson(cfg.mcpServers.foo, before.mcpServers.foo), JSON.stringify(cfg.mcpServers.foo))
  check('[5]', 'log đúng 1 dòng "updated"', orca.calls.logs.length === 1 && orca.calls.logs[0].includes('updated'), JSON.stringify(orca.calls.logs))
})

// [6] mcpServers không phải object → skip, không đụng file
await runCase('[6] mcpServers-not-object', async () => {
  const dir = tempDir('6')
  const p = writeCfg(dir, { mcpServers: true })
  const rawBefore = readRaw(dir)
  const orca = mockOrca()
  const r = registerStoryMcpServer(orca, BIN_DIR, { configPath: p })
  check('[6]', 'return false (skip)', r === false, `got ${r}`)
  check('[6]', 'raw file KHÔNG đổi', readRaw(dir) === rawBefore)
  check('[6]', 'log cảnh báo', orca.calls.logs.length === 1 && /mcpServers/.test(orca.calls.logs[0]), JSON.stringify(orca.calls.logs))
})

// ---- Kiro (~/.kiro/settings/mcp.json) ---------------------------------------
const KIRO_ENTRY = { command: EXPECTED_COMMAND, args: [], disabled: false }

// [k1] ~/.kiro có sẵn + chưa có mcp.json → tạo đúng format Kiro
await runCase('[k1] kiro-fresh-create', async () => {
  const kiroHome = tempDir('k1') // chính nó là ~/.kiro giả
  const orca = mockOrca()
  const r = registerStoryMcpKiro(orca, BIN_DIR, { kiroHome })
  check('[k1]', 'return true', r === true, `got ${r}`)
  const p = join(kiroHome, 'settings', 'mcp.json')
  check('[k1]', 'settings/mcp.json được tạo', existsSync(p))
  const cfg = JSON.parse(readFileSync(p, 'utf8'))
  check('[k1]', 'đúng format Kiro (command/args/disabled, không type)', sameJson(cfg, { mcpServers: { 'wakii-story': KIRO_ENTRY } }), JSON.stringify(cfg))
  check('[k1]', 'log đúng 1 dòng "registered"', orca.calls.logs.length === 1 && orca.calls.logs[0].includes('registered'), JSON.stringify(orca.calls.logs))
  check('[k1]', 'không sót tmp', noTmpLeftover(join(kiroHome, 'settings')))
})

// [k2] ~/.kiro không có → skip hoàn toàn + log 1 dòng
await runCase('[k2] kiro-absent-skip', async () => {
  const kiroHome = join(tempDir('k2'), 'khong-ton-tai')
  const orca = mockOrca()
  const r = registerStoryMcpKiro(orca, BIN_DIR, { kiroHome })
  check('[k2]', 'return false (skip)', r === false, `got ${r}`)
  check('[k2]', 'log đúng 1 dòng skip', orca.calls.logs.length === 1 && /skip/i.test(orca.calls.logs[0]), JSON.stringify(orca.calls.logs))
  check('[k2]', 'KHÔNG tạo file/thư mục nào', !existsSync(kiroHome))
})

// [k3] merge giữ entry khác + field khác; idempotent lần 2
await runCase('[k3] kiro-merge-idempotent', async () => {
  const kiroHome = tempDir('k3')
  const p = join(kiroHome, 'settings', 'mcp.json')
  mkdirSync(join(kiroHome, 'settings'), { recursive: true })
  const before = {
    autoUpdaterConfig: { channel: 'stable' },
    mcpServers: { foo: { command: '/bin/foo', args: [], disabled: false } }
  }
  writeFileSync(p, JSON.stringify(before, null, 2))
  const orca = mockOrca()
  const r1 = registerStoryMcpKiro(orca, BIN_DIR, { kiroHome })
  const cfg = JSON.parse(readFileSync(p, 'utf8'))
  check('[k3]', 'return true (lần 1)', r1 === true, `got ${r1}`)
  check('[k3]', 'foo + field ngoài giữ nguyên', sameJson(cfg.mcpServers.foo, before.mcpServers.foo) && sameJson(cfg.autoUpdaterConfig, before.autoUpdaterConfig), JSON.stringify(cfg))
  check('[k3]', 'wakii-story đúng entry Kiro', sameJson(cfg.mcpServers['wakii-story'], KIRO_ENTRY), JSON.stringify(cfg.mcpServers['wakii-story']))
  const rawAfterFirst = readFileSync(p, 'utf8')
  const r2 = registerStoryMcpKiro(mockOrca(), BIN_DIR, { kiroHome })
  check('[k3]', 'lần 2 idempotent: return true + raw KHÔNG đổi', r2 === true && readFileSync(p, 'utf8') === rawAfterFirst)
})

// [k4] mcp.json hỏng → KHÔNG ghi + log cảnh báo
await runCase('[k4] kiro-corrupt-json', async () => {
  const kiroHome = tempDir('k4')
  const p = join(kiroHome, 'settings', 'mcp.json')
  mkdirSync(join(kiroHome, 'settings'), { recursive: true })
  writeFileSync(p, '{oops not json')
  const rawBefore = readFileSync(p, 'utf8')
  const orca = mockOrca()
  const r = registerStoryMcpKiro(orca, BIN_DIR, { kiroHome })
  check('[k4]', 'return false (skip)', r === false, `got ${r}`)
  check('[k4]', 'raw file KHÔNG đổi', readFileSync(p, 'utf8') === rawBefore)
  check('[k4]', 'log cảnh báo đúng 1 dòng', orca.calls.logs.length === 1 && /skip/i.test(orca.calls.logs[0]), JSON.stringify(orca.calls.logs))
})

// ---- HOME guard (exit criterion cứng) ---------------------------------------
console.log('\n== HOME guard ==')
const homeAfter = existsSync(homeCfg) ? readFileSync(homeCfg) : null
check('guard', '~/.claude.json thật không đổi', homeBefore === null
  ? homeAfter === null
  : (homeAfter !== null && homeBefore.equals(homeAfter)))
const kiroAfter = existsSync(kiroCfg) ? readFileSync(kiroCfg) : null
check('guard', '~/.kiro/settings/mcp.json thật không đổi', kiroBefore === null
  ? kiroAfter === null
  : (kiroAfter !== null && kiroBefore.equals(kiroAfter)))

// dọn temp dirs
for (const d of tempDirs) rmSync(d, { recursive: true, force: true })

console.log(`\n== TOTAL: ${pass} PASS / ${fail} FAIL — target: ${mainPath} ==`)
if (failures.length) {
  console.log('FAILURES:\n- ' + failures.join('\n- '))
  process.exit(1)
}
console.log('HARNESS GREEN (6 claude cases + 4 kiro cases + HOME guard)')
