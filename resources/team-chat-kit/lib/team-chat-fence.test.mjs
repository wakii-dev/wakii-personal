// HOI-58 follow-up — fence team-chat resolve room theo PANE (không theo
// "captain mới nhất"): 2 captain 2 room (#orca + #wakii-site) → fence phải
// trả room của PANE env (ORCA_TERMINAL_HANDLE term_ handle / ORCA_AGENT_PANE
// tab:leaf), không ⚠ oan; không env → fallback theo name (hành vi cũ).
// Behavioral — chạy bin thật trên fixture HOME/ORCA_APP_DATA (pattern
// workers-reg.test.mjs).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const BIN = join(here, '..', 'kit', 'bin', 'team-chat')

let dir, appData, oldDb
const { initTeamDb, defaultDbPath, withTeamDbVal, upsertWorkerFull } = await import('./team-db.mjs')

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'team-chat-fence-'))
  appData = join(dir, 'appdata')
  mkdirSync(join(appData, 'team-chat'), { recursive: true })
  process.env.HOME = dir
  process.env.ORCA_APP_DATA = appData
  process.env.ORCA_BIN = '/nonexistent-orca'
  oldDb = process.env.ORCA_USER_DATA_PATH
  delete process.env.ORCA_USER_DATA_PATH
  initTeamDb(defaultDbPath())
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
  delete process.env.HOME
  delete process.env.ORCA_APP_DATA
  delete process.env.ORCA_BIN
  if (oldDb !== undefined) process.env.ORCA_USER_DATA_PATH = oldDb
})

const seedCaptain = (pane, room, hiredAgoMs) => {
  withTeamDbVal((db) => upsertWorkerFull(db, pane, {
    name: 'captain', room, worktree: '/wt', task: '', run: '', dispatch: '', provider: '', at: Date.now() - hiredAgoMs,
  }))
}

const send = (text, channel, extraEnv = {}) => spawnSync('bash', [BIN, 'send', text, '--from', 'captain', '--channel', channel], {
  encoding: 'utf8',
  timeout: 30000,
  // pane env của process test (chạy trong pane Orca thật) PHẢI bị strip —
  // nếu không, fence nhầm pane của worker đang chạy test.
  env: { ...process.env, ORCA_TERMINAL_HANDLE: '', ORCA_AGENT_PANE: '', ...extraEnv },
})

describe('HOI-58 follow-up — fence resolve room theo PANE', () => {
  it('2 captain (orca cũ + wakii-site mới hire) + env pane=orca → send #orca KHÔNG ⚠', () => {
    seedCaptain('term_cap_orca', 'orca', 3 * 60 * 60_000) // hire CŨ hơn
    seedCaptain('term_cap_site', 'wakii-site', 60_000) // hire MỚI hơn — fence cũ sẽ oan row này
    const r = send('tin captain orca', 'orca', { ORCA_TERMINAL_HANDLE: 'term_cap_orca' })
    expect(r.stderr).not.toContain('CẢNH BÁO fence')
  })

  it('env pane=orca → send #wakii-site → ⚠ đúng room pane (#orca)', () => {
    const r = send('tin lạc room', 'wakii-site', { ORCA_TERMINAL_HANDLE: 'term_cap_orca' })
    expect(r.stderr).toContain('CẢNH BÁO fence')
    expect(r.stderr).toContain('#orca')
    expect(r.stderr).toContain('#wakii-site')
  })

  it('env pane=wakii-site → send #wakii-site KHÔNG ⚠ (fence cũ oan row này)', () => {
    const r = send('tin captain site', 'wakii-site', { ORCA_TERMINAL_HANDLE: 'term_cap_site' })
    expect(r.stderr).not.toContain('CẢNH BÁO fence')
  })

  it('ORCA_AGENT_PANE dạng term_ handle cũng resolve được (không có ":" → dùng nguyên giá trị)', () => {
    const r = send('tin captain orca 2', 'orca', { ORCA_AGENT_PANE: 'term_cap_orca' })
    expect(r.stderr).not.toContain('CẢNH BÁO fence')
  })

  it('không env pane → fence TẮT (hành vi cũ: guard chỉ chạy khi có env pane)', () => {
    const r2 = send('tin không env', 'orca')
    expect(r2.stderr).not.toContain('CẢNH BÁO fence')
  })

  it('env pane không khớp row nào → fallback theo name (hành vi cũ)', () => {
    const r = send('tin pane lạ', 'orca', { ORCA_TERMINAL_HANDLE: 'term_không-tồn-tại' })
    expect(r.stderr).toContain('CẢNH BÁO fence')
    expect(r.stderr).toContain('#wakii-site')
  })
})
