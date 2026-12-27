// team-captain-spawn --dry-run guard (review P1 8/11): dry-run phải exit TRƯỚC
// mọi mutation — KHÔNG xoá registration captain sống trong .workers.json, KHÔNG
// đụng ~/.claude/chat. Chạy: node --test tests/team-captain-spawn-dry-run-tests.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const SPAWN = join(import.meta.dirname, '..', 'kit', 'bin', 'team-captain-spawn')

function fakeHome(workers, roster) {
  const home = mkdtempSync(join(tmpdir(), 'tc-spawn-home-'))
  const chat = join(home, '.claude', 'chat')
  mkdirSync(chat, { recursive: true })
  if (workers) {writeFileSync(join(chat, '.workers.json'), workers)}
  if (roster) {writeFileSync(join(chat, 'roster.json'), roster)}
  return home
}

const LIVE_REG = JSON.stringify({
  term_livewt01: { name: 'captain', room: 'orca-rai', worktree: '/x/y' },
})

test('dry-run --force KHÔNG xoá registration captain sống (.workers.json nguyên vẹn)', () => {
  const home = fakeHome(LIVE_REG)
  try {
    const out = execFileSync('bash', [SPAWN, '--dry-run', '--force', '--room', 'orca-rai'], {
      env: { ...process.env, HOME: home },
      encoding: 'utf8',
    })
    assert.match(out, /DRY-RUN: .*agent launch --agent claude/)
    assert.equal(readFileSync(join(home, '.claude', 'chat', '.workers.json'), 'utf8'), LIVE_REG)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('dry-run không --force: captain sống vẫn nguyên + in agent từ wakii.yaml teamChat', () => {
  const roster = JSON.stringify({
    teamChat: {
      agents: { 'captain-rai': { brief: '/wt/.claude/agents/captain-rai.md', role: 'captain' } },
      rooms: { 'orca-rai': { captain: 'captain-rai' } },
    },
  })
  const home = fakeHome(LIVE_REG, roster)
  try {
    const out = execFileSync('bash', [SPAWN, '--dry-run', '--room', 'orca-rai'], {
      env: { ...process.env, HOME: home },
      encoding: 'utf8',
    })
    // entry name không phải TUI id — --agent = provider id (mặc định claude)
    assert.match(out, /DRY-RUN: .*--agent claude/)
    assert.match(out, /DRY-RUN brief: .*captain-rai\.md/)
    assert.equal(readFileSync(join(home, '.claude', 'chat', '.workers.json'), 'utf8'), LIVE_REG)
    // dry-run không gọi orca terminal list (exit trước alive-check) — env ORCA
    // hỏng vẫn thành công chứng minh không đụng hệ thống.
    const out2 = execFileSync('bash', [SPAWN, '--dry-run', '--room', 'orca-rai'], {
      env: { ...process.env, HOME: home, ORCA_BIN: '/nonexistent-orca' },
      encoding: 'utf8',
    })
    assert.match(out2, /DRY-RUN: \/nonexistent-orca agent launch/)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('captain provider config → --agent = provider TUI id, KHÔNG tên entry (bug Unknown TUI agent zcaptain)', () => {
  const roster = JSON.stringify({
    teamChat: {
      providers: {
        zcode: { cli: 'zcode', cmd: 'zcode --mode yolo', tui: 'zcode|⏺|╭', 'install-hint': 'npm i -g zcode' },
      },
      agents: { zcaptain: { brief: '/wt/.claude/agents/captain.md', role: 'captain', provider: 'zcode' } },
      rooms: { 'dev-cli-test': { captain: 'zcaptain' } },
    },
  })
  const home = fakeHome(LIVE_REG, roster)
  try {
    const out = execFileSync('bash', [SPAWN, '--dry-run', '--force', '--room', 'dev-cli-test'], {
      env: { ...process.env, HOME: home },
      encoding: 'utf8',
    })
    assert.match(out, /DRY-RUN: .*--agent zcode/)
    assert.doesNotMatch(out, /--agent zcaptain/)
    assert.match(out, /DRY-RUN brief: .*captain\.md/)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('captain entry không provider → --agent claude (flag --provider builtin vẫn ăn)', () => {
  const roster = JSON.stringify({
    teamChat: {
      agents: { 'captain-rai': { brief: '/wt/.claude/agents/captain-rai.md', role: 'captain' } },
      rooms: { 'orca-rai': { captain: 'captain-rai' } },
    },
  })
  const home = fakeHome(LIVE_REG, roster)
  try {
    const out = execFileSync('bash', [SPAWN, '--dry-run', '--force', '--room', 'orca-rai', '--provider', 'codex'], {
      env: { ...process.env, HOME: home },
      encoding: 'utf8',
    })
    assert.match(out, /DRY-RUN: .*--agent codex/)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('dry-run không tạo .workers.json khi chưa có', () => {
  const home = fakeHome(null, null)
  try {
    const out = execFileSync('bash', [SPAWN, '--dry-run', '--force', '--room', 'x'], {
      env: { ...process.env, HOME: home },
      encoding: 'utf8',
    })
    assert.match(out, /DRY-RUN brief: .*captain\.md/)
    assert.equal(existsSync(join(home, '.claude', 'chat', '.workers.json')), false)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

// ── Captain provider 2 tầng (CEO 9/11): flag --provider > agents.<captain>.provider > claude ──
function capSpawn(home, args) {
  return execFileSync('bash', [SPAWN, '--dry-run', '--room', 'orca-rai', ...args], {
    env: { ...process.env, HOME: home, ORCA_BIN: '/nonexistent-orca' },
    encoding: 'utf8',
  })
}

test('dry-run: agents.<captain>.provider (builtin) được dùng khi không truyền flag', () => {
  const roster = JSON.stringify({
    teamChat: {
      agents: { 'captain-rai': { brief: '/wt/.claude/agents/captain-rai.md', role: 'captain', provider: 'codex' } },
      rooms: { 'orca-rai': { captain: 'captain-rai' } },
    },
  })
  const home = fakeHome(null, roster)
  try {
    const out = capSpawn(home, [])
    assert.match(out, /DRY-RUN provider: codex/)
    assert.match(out, /--agent codex/)
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('dry-run: provider config qua captain entry chỉ hợp lệ khi entry có brief (agent-def)', () => {
  const roster = JSON.stringify({
    teamChat: {
      agents: { 'captain-rai': { brief: 'cap.md', role: 'captain', provider: 'kiro' } },
      rooms: { 'orca-rai': { captain: 'captain-rai' } },
      providers: { kiro: { cli: 'kiro', cmd: 'kiro --yolo', tui: 'Kiro|╭', 'install-hint': 'x' } },
    },
  })
  const home = fakeHome(null, roster)
  try { assert.match(capSpawn(home, []), /DRY-RUN provider: kiro/) }
  finally { rmSync(home, { recursive: true, force: true }) }
  // entry cùng provider config NHƯNG thiếu brief → TỪ CHỐI (captain cần agent-def)
  const roster2 = JSON.stringify({
    teamChat: {
      agents: { 'captain-rai': { role: 'captain', provider: 'kiro' } },
      rooms: { 'orca-rai': { captain: 'captain-rai' } },
      providers: { kiro: { cli: 'kiro', cmd: 'kiro --yolo', tui: 'Kiro|╭', 'install-hint': 'x' } },
    },
  })
  const home2 = fakeHome(null, roster2)
  try {
    let failed = false
    try { execFileSync('bash', [SPAWN, '--dry-run', '--room', 'orca-rai'], { env: { ...process.env, HOME: home2 }, encoding: 'utf8' }) }
    catch (e) { failed = true; assert.match(String(e.stderr), /agent-def/) }
    assert.ok(failed, 'phải TỪ CHỐI entry provider config thiếu brief')
  } finally { rmSync(home2, { recursive: true, force: true }) }
})

test('dry-run: flag --provider vẫn builtin-only — provider config qua flag → TỪ CHỐI', () => {
  const roster = JSON.stringify({
    teamChat: { providers: { kiro: { cli: 'kiro', cmd: 'kiro --yolo', tui: 'Kiro|╭', 'install-hint': 'x' } } },
  })
  const home = fakeHome(null, roster)
  try {
    let failed = false
    try { execFileSync('bash', [SPAWN, '--dry-run', '--room', 'orca-rai', '--provider', 'kiro'], { env: { ...process.env, HOME: home }, encoding: 'utf8' }) }
    catch (e) { failed = true; assert.match(String(e.stderr), /builtin/) }
    assert.ok(failed, 'phải TỪ CHỐI flag provider config')
    // flag builtin vẫn qua
    assert.match(capSpawn(home, ['--provider', 'gemini']), /DRY-RUN provider: gemini/)
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('dry-run: không entry không flag → provider claude; flag thắng entry provider', () => {
  const roster = JSON.stringify({
    teamChat: {
      agents: { 'captain-rai': { brief: 'cap.md', role: 'captain', provider: 'codex' } },
      rooms: { 'orca-rai': { captain: 'captain-rai' } },
    },
  })
  const home = fakeHome(null, null)
  try { assert.match(capSpawn(home, []), /DRY-RUN provider: claude/) }
  finally { rmSync(home, { recursive: true, force: true }) }
  const home2 = fakeHome(null, roster)
  try { assert.match(capSpawn(home2, ['--provider', 'gemini']), /DRY-RUN provider: gemini/) }
  finally { rmSync(home2, { recursive: true, force: true }) }
})
