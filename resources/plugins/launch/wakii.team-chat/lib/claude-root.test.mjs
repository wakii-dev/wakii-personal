// Resolver claude-root (card IMPACT — kiến trúc b): 3 tier WAKII_CLAUDE_HOME →
// room-bind <repo>/.claude → ~/.claude + overlay project>home per-path.
import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let home
let mod

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'claude-root-'))
  process.env.HOME = home
  process.env.USERPROFILE = home
  delete process.env.WAKII_CLAUDE_HOME
  mod = await import('./claude-root.mjs')
})

afterAll(() => {
  try { rmSync(home, { recursive: true, force: true }) } catch { /* tmp */ }
})

describe('resolveClaudeRoot — 3 tier', () => {
  it('mặc định — home khi không env, không rooms', () => {
    expect(mod.resolveClaudeRoot({ env: '', home })).toBe(join(home, '.claude'))
  })

  it('WAKII_CLAUDE_HOME override — thắng cả rooms', () => {
    const wt = mkdtempSync(join(tmpdir(), 'claude-root-wt-'))
    mkdirSync(join(wt, '.claude'))
    expect(mod.resolveClaudeRoot({ env: '/custom/claude', home, rooms: { r: { worktree: wt } } })).toBe('/custom/claude')
  })

  it('room-bind — ĐÚNG 1 room worktree có .claude → ưu tiên <repo>/.claude', () => {
    const wt = mkdtempSync(join(tmpdir(), 'claude-root-bind-'))
    mkdirSync(join(wt, '.claude'))
    expect(mod.resolveClaudeRoot({ env: '', home, rooms: { dev: { worktree: wt } } })).toBe(join(wt, '.claude'))
  })

  it('room-bind — worktree thiếu .claude → rớt home', () => {
    const wt = mkdtempSync(join(tmpdir(), 'claude-root-empty-'))
    expect(mod.resolveClaudeRoot({ env: '', home, rooms: { dev: { worktree: wt } } })).toBe(join(home, '.claude'))
  })

  it('room-bind — 2 room worktree-bound là mơ hồ → home', () => {
    const a = mkdtempSync(join(tmpdir(), 'claude-root-a-'))
    const b = mkdtempSync(join(tmpdir(), 'claude-root-b-'))
    mkdirSync(join(a, '.claude'))
    mkdirSync(join(b, '.claude'))
    expect(mod.resolveClaudeRoot({ env: '', home, rooms: { x: { worktree: a }, y: { worktree: b } } })).toBe(join(home, '.claude'))
  })

  it('discovery file — đọc rooms.json từ baseClaudeHome chat', () => {
    const wt = mkdtempSync(join(tmpdir(), 'claude-root-disc-'))
    mkdirSync(join(wt, '.claude'))
    mkdirSync(join(home, '.claude', 'chat'), { recursive: true })
    writeFileSync(join(home, '.claude', 'chat', 'rooms.json'), JSON.stringify({ solo: { worktree: wt } }))
    expect(mod.resolveClaudeRoot({ env: '', home })).toBe(join(wt, '.claude'))
  })
})

describe('baseClaudeHome + singleton + overlay', () => {
  it('baseClaudeHome — env thắng, không env → <home>/.claude', () => {
    expect(mod.baseClaudeHome('/env/claude', home)).toBe('/env/claude')
    expect(mod.baseClaudeHome('', home)).toBe(join(home, '.claude'))
  })

  it('resolveClaudePath — có ở project → project, thiếu → rớt home', () => {
    const wt = mkdtempSync(join(tmpdir(), 'claude-root-ov-'))
    const proj = join(wt, '.claude')
    mkdirSync(join(proj, 'bin'), { recursive: true })
    writeFileSync(join(proj, 'bin', 'team-orch'), '#!/bin/bash\n')
    expect(mod.resolveClaudePath('bin/team-orch', proj)).toBe(join(proj, 'bin', 'team-orch'))
    expect(mod.resolveClaudePath('bin/missing', proj)).toBe(join(home, '.claude', 'bin', 'missing'))
  })

  it('singleton claudeRoot — cache lần resolve đầu, env đổi sau không hiệu lực', () => {
    delete process.env.WAKII_CLAUDE_HOME
    rmSync(join(home, '.claude', 'chat', 'rooms.json'), { force: true }) // discovery test để lại rooms.json
    const first = mod.claudeRoot()
    expect(first).toBe(join(home, '.claude'))
    process.env.WAKII_CLAUDE_HOME = '/env/claude'
    expect(mod.claudeRoot()).toBe(first)
    delete process.env.WAKII_CLAUDE_HOME
  })
})
