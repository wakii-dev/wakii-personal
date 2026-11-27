// worker-start --dry-run provider/agent resolution (CEO 9/11): plan JSON phải
// mang cli/cmd từ config provider + agent theo chuỗi flag > default-agent room
// > builtin provider > claude. HOME fixture, ORCA hỏng — dry-run không spawn.
// Chạy: node --test tests/worker-start-provider-dryrun-tests.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, chmodSync, readdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const ORCH = join(import.meta.dirname, '..', 'kit', 'bin', 'team-orch')

function fakeHome(roster) {
  const home = mkdtempSync(join(tmpdir(), 'ws-dryrun-home-'))
  const chat = join(home, '.claude', 'chat')
  mkdirSync(chat, { recursive: true })
  if (roster) writeFileSync(join(chat, 'roster.json'), roster)
  return home
}

function dryRun(home, args) {
  const out = execFileSync('bash', [ORCH, 'worker-start', '--dry-run', ...args], {
    env: { ...process.env, HOME: home, ORCA_BIN: '/nonexistent-orca' },
    encoding: 'utf8',
  })
  return JSON.parse(out.trim().split('\n').filter((l) => l.startsWith('{'))[0])
}

test('dry-run --provider kiro: plan JSON lấy cli/cmd từ config team-chat.providers', () => {
  const roster = JSON.stringify({
    teamChat: { providers: { kiro: { cli: 'kiro', cmd: 'kiro --yolo', tui: 'Kiro|╭', 'install-hint': 'x' } } },
  })
  const home = fakeHome(roster)
  try {
    const plan = dryRun(home, ['--provider', 'kiro', '--room', 'dev-cli-test', '--name', 'probe-1'])
    assert.equal(plan.provider, 'kiro')
    assert.equal(plan.cli, 'kiro')
    assert.equal(plan.command, 'kiro --yolo')
    assert.equal(plan.agent, 'claude') // không flag/default-agent → builtin? kiro config → claude fallback
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('dry-run: room default-agent trong wakii.yaml thắng khi không truyền --agent', () => {
  const roster = JSON.stringify({
    teamChat: { rooms: { 'dev-cli-test': { 'default-agent': 'mason' } } },
  })
  const home = fakeHome(roster)
  try {
    const plan = dryRun(home, ['--room', 'dev-cli-test', '--name', 'probe-1'])
    assert.equal(plan.agent, 'mason')
    assert.equal(plan.provider, 'claude')
    // room khác không khai → claude
    const plan2 = dryRun(home, ['--room', 'other-room', '--name', 'probe-2'])
    assert.equal(plan2.agent, 'claude')
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('dry-run: --agent flag thắng default-agent room', () => {
  const roster = JSON.stringify({
    teamChat: { rooms: { r1: { 'default-agent': 'mason' } } },
  })
  const home = fakeHome(roster)
  try {
    const plan = dryRun(home, ['--room', 'r1', '--agent', 'weaver', '--name', 'probe-1'])
    assert.equal(plan.agent, 'weaver')
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('dry-run: --provider rỗng → defaultProvider panel lưu (roster.json)', () => {
  const roster = JSON.stringify({ defaultProvider: 'codex' })
  const home = fakeHome(roster)
  try {
    const plan = dryRun(home, ['--room', 'r1', '--name', 'probe-1'])
    assert.equal(plan.provider, 'codex')
    assert.equal(plan.cli, 'codex')
    assert.equal(plan.agent, 'codex') // builtin provider làm agent fallback
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('worker-start --dry-run: provider lạ không config → TỪ CHỐI rõ tên + hint wakii.yaml', () => {
  const home = fakeHome(null)
  try {
    try {
      execFileSync('bash', [ORCH, 'worker-start', '--dry-run', '--provider', 'kiro', '--name', 'probe-1'], {
        env: { ...process.env, HOME: home, ORCA_BIN: '/nonexistent-orca' },
        encoding: 'utf8',
      })
      assert.fail('provider lạ phải exit != 0')
    } catch (e) {
      assert.match(String(e.stderr), /TỪ CHỐI: provider 'kiro'/)
      assert.match(String(e.stderr), /team-chat\.providers\.kiro/)
    }
  } finally { rmSync(home, { recursive: true, force: true }) }
})

// ── Resolve provider 5 tầng (CEO 9/11): flag > agents.<member>.provider >
// rooms.<room>.default-provider > defaultProvider panel > claude ──
const TIER_ROSTER = JSON.stringify({
  defaultProvider: 'gemini',
  teamChat: {
    agents: { mason: { brief: 'b.md', role: 'qa', provider: 'codex' }, scout: { brief: 's.md', role: 'research' } },
    rooms: { 'dev-cli-test': { captain: 'cap', 'default-agent': 'mason', 'default-provider': 'cursor' } },
  },
})

const TIER_AGENTS_ONLY = { mason: { brief: 'b.md', role: 'qa', provider: 'codex' } }

test('tier 1: flag --provider thắng mọi tầng config', () => {
  const home = fakeHome(TIER_ROSTER)
  try {
    const plan = dryRun(home, ['--provider', 'gemini', '--room', 'dev-cli-test', '--agent', 'mason', '--name', 'p-1'])
    assert.equal(plan.provider, 'gemini')
    assert.equal(plan.agent, 'mason')
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('tier 2: agents.<member>.provider qua --agent flag', () => {
  const home = fakeHome(TIER_ROSTER)
  try {
    const plan = dryRun(home, ['--room', 'other', '--agent', 'mason', '--name', 'p-2'])
    assert.equal(plan.provider, 'codex')
    assert.equal(plan.agent, 'mason')
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('tier 2 qua default-agent room: member room resolve → agents.provider của member', () => {
  const home = fakeHome(TIER_ROSTER)
  try {
    const plan = dryRun(home, ['--room', 'dev-cli-test', '--name', 'p-3'])
    assert.equal(plan.agent, 'mason') // default-agent room
    assert.equal(plan.provider, 'codex') // agents.mason.provider thắng default-provider room
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('tier 3: rooms.<room>.default-provider khi member không khai provider', () => {
  const roster = JSON.stringify({
    defaultProvider: 'gemini',
    teamChat: { rooms: { 'dev-cli-test': { captain: 'cap', 'default-provider': 'cursor' } } },
  })
  const home = fakeHome(roster)
  try {
    const plan = dryRun(home, ['--room', 'dev-cli-test', '--name', 'p-4'])
    assert.equal(plan.provider, 'cursor')
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('tier 4: defaultProvider panel (roster.json) khi config không khai', () => {
  const home = fakeHome(JSON.stringify({ defaultProvider: 'gemini' }))
  try {
    const plan = dryRun(home, ['--room', 'other', '--name', 'p-5'])
    assert.equal(plan.provider, 'gemini')
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('tier 5: không gì khai → claude; agent không trong agents map bỏ qua provider', () => {
  const home = fakeHome(JSON.stringify({ teamChat: { agents: TIER_AGENTS_ONLY } }))
  try {
    const plan = dryRun(home, ['--room', 'other', '--name', 'p-6'])
    assert.equal(plan.provider, 'claude')
  } finally { rmSync(home, { recursive: true, force: true }) }
  // --agent trỏ tên không có trong agents map → không lấy provider, rơi tier 4
  const home2 = fakeHome(TIER_ROSTER)
  try {
    const plan2 = dryRun(home2, ['--room', 'other', '--agent', 'ghost', '--name', 'p-7'])
    assert.equal(plan2.provider, 'gemini')
  } finally { rmSync(home2, { recursive: true, force: true }) }
})

// --room phải sống sót qua re-invoke spawn nền (bug 10/11): case --room không
// thêm vào PASS → BG_PASS thiếu → shell nền mất room → register/brief SAI room
// captain. Bằng chứng: registry fixture khai captain room dev-cli-test — shell
// nền CÓ room thì vào nhánh grid split theo captain đó (chết sớm TỪ CHỐI grid
// vì ORCA hỏng); KHÔNG room thì nhánh grid không bao giờ mở. Provider không
// dùng làm dấu hiệu — BG block gắn --provider (đã resolve ở shell ngoài) vào
// re-invoke nên provider của shell nền không phụ thuộc room.
const MARK = 'grid đầy 6 ghế hoặc không tính được ghế'

async function bgSpawnLog(home, args) {
  // sentinel: BG subshell gọi team-chat sau khi inner exit — stub ghi dấu để poll thoát sớm
  const sentinel = join(home, '.claude', 'chat', '.bg-inner-exited')
  const bin = join(home, '.claude', 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'team-chat'), `#!/bin/sh\ntouch '${sentinel}'\n`)
  chmodSync(join(bin, 'team-chat'), 0o755)
  execFileSync('bash', [ORCH, 'worker-start', ...args], {
    env: { ...process.env, HOME: home, ORCA_BIN: '/nonexistent-orca' },
    encoding: 'utf8',
  })
  const chat = join(home, '.claude', 'chat')
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline && !existsSync(sentinel)) {
    await new Promise((r) => setTimeout(r, 300))
  }
  return readdirSync(chat).filter((f) => f.startsWith('spawn-probe-') && f.endsWith('.log'))
    .map((f) => readFileSync(join(chat, f), 'utf8')).join('\n---\n')
}

function bgHome() {
  const roster = JSON.stringify({ teamChat: {} })
  const home = fakeHome(roster)
  // captain room dev-cli-test đã đăng ký trong REG — shell nền có room mới tra ra pane này
  writeFileSync(join(home, '.claude', 'chat', '.workers.json'), JSON.stringify({
    'cap-fake-pane': { name: 'captain', room: 'dev-cli-test', worktree: join(home, 'wt-room') },
  }))
  return home
}

test('spawn nền: --room sống sót qua re-invoke — shell nền tìm ra captain room trong REG', async () => {
  const home = bgHome()
  try {
    const log = await bgSpawnLog(home, ['--room', 'dev-cli-test', '--name', 'probe-1', '--background', '--auto-close', '0'])
    assert.ok(log.includes(MARK), `spawn log phải chứa "${MARK}" (room biết tới shell nền) — log:\n${log}`)
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('spawn nền: KHÔNG --room (mô phỏng flag mất) — shell nền KHÔNG tra được room', async () => {
  const home = bgHome()
  try {
    const log = await bgSpawnLog(home, ['--name', 'probe-1', '--background', '--auto-close', '0'])
    assert.ok(!log.includes(MARK), `shell nền không được biết room — log không được chứa "${MARK}"`)
  } finally { rmSync(home, { recursive: true, force: true }) }
})
