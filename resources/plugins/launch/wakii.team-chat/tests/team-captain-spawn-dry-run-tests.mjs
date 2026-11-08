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
  if (workers) writeFileSync(join(chat, '.workers.json'), workers)
  if (roster) writeFileSync(join(chat, 'roster.json'), roster)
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
    assert.match(out, /DRY-RUN: .*--agent captain-rai/)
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
