// provider_lookup (team-orch provider-get) — hybrid builtin-4 + roster.json
// teamChat.providers override (CEO 9/11). HOME fixture, không đụng ~/.claude thật.
// Chạy: node --test tests/provider-lookup-tests.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const ORCH = join(import.meta.dirname, '..', 'kit', 'bin', 'team-orch')

function fakeHome(roster) {
  const home = mkdtempSync(join(tmpdir(), 'provider-lookup-home-'))
  const chat = join(home, '.claude', 'chat')
  mkdirSync(chat, { recursive: true })
  if (roster) {writeFileSync(join(chat, 'roster.json'), roster)}
  return home
}

function providerGet(home, name, permMode) {
  // BO-001C — điều khiển ORCA_CHAT_PERMISSION_MODE tường minh (default: xóa
  // hẳn như shell người dùng không export) để assert fail-closed vs full-access.
  const env = { ...process.env, HOME: home }
  if (permMode === undefined) {delete env.ORCA_CHAT_PERMISSION_MODE}
  else {env.ORCA_CHAT_PERMISSION_MODE = permMode}
  return execFileSync('bash', [ORCH, 'provider-get', name], {
    env,
    encoding: 'utf8',
  })
}

function providerGetFails(home, name) {
  try {
    providerGet(home, name)
    return null
  } catch (e) {
    return e
  }
}

test('provider-get: builtin hit claude — cli/tui giữ, cmd theo seam permission (BO-001C)', () => {
  const home = fakeHome(null)
  try {
    const lines = providerGet(home, 'claude').trim().split('\n')
    assert.equal(lines[0], 'claude')
    assert.equal(lines[1], 'claude') // env absent → KHÔNG bypass flag (fail-closed)
    assert.match(lines[2], /Claude Code/)
    assert.equal(lines[3], 'đã có sẵn (claude-code)')

    const full = providerGet(home, 'claude', 'full-access').trim().split('\n')
    assert.equal(full[1], 'claude --dangerously-skip-permissions') // full-access → có flag

    const edits = providerGet(home, 'claude', 'accept-edits').trim().split('\n')
    assert.equal(edits[1], 'claude') // mode khác → KHÔNG flag (fail-closed)
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('provider-get: config hit kiro từ roster.json teamChat.providers', () => {
  const roster = JSON.stringify({
    teamChat: { providers: { kiro: { cli: 'kiro', cmd: 'kiro --yolo', tui: 'Kiro|╭', 'install-hint': 'brew install kiro' } } },
  })
  const home = fakeHome(roster)
  try {
    const lines = providerGet(home, 'kiro').trim().split('\n')
    assert.deepEqual(lines, ['kiro', 'kiro --yolo', 'Kiro|╭', 'brew install kiro'])
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('provider-get: config override ĐÈ builtin cùng tên', () => {
  const roster = JSON.stringify({
    teamChat: { providers: { claude: { cli: 'claude-override', cmd: 'claude-override --yolo', tui: 'Override' } } },
  })
  const home = fakeHome(roster)
  try {
    const lines = providerGet(home, 'claude').trim().split('\n')
    assert.equal(lines[0], 'claude-override')
    assert.equal(lines[2], 'Override')
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('provider-get: config thiếu trường bắt buộc → rớt về builtin (không nửa vời)', () => {
  const roster = JSON.stringify({
    teamChat: { providers: { codex: { cli: 'codex-x', cmd: 'x' } } }, // thiếu tui
  })
  const home = fakeHome(roster)
  try {
    const lines = providerGet(home, 'codex').trim().split('\n')
    assert.equal(lines[0], 'codex') // builtin thắng khi entry config không đủ
    assert.match(lines[2], /Codex/)
  } finally { rmSync(home, { recursive: true, force: true }) }
})

test('provider-get: miss builtin + config → exit 2 + TỪ CHỐI kèm hướng dẫn wakii.yaml', () => {
  const home = fakeHome(null)
  try {
    const e = providerGetFails(home, 'kiro')
    assert.ok(e, 'miss phải exit != 0')
    assert.match(String(e.stderr), /TỪ CHỐI: provider 'kiro'/)
    assert.match(String(e.stderr), /team-chat\.providers\.kiro/)
  } finally { rmSync(home, { recursive: true, force: true }) }
})
