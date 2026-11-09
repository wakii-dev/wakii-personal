// worker-start --dry-run provider/agent resolution (CEO 9/11): plan JSON phải
// mang cli/cmd từ config provider + agent theo chuỗi flag > default-agent room
// > builtin provider > claude. HOME fixture, ORCA hỏng — dry-run không spawn.
// Chạy: node --test tests/worker-start-provider-dryrun-tests.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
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
