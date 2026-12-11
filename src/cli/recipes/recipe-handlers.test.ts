import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RuntimeClient } from '../runtime/client'
import type { HandlerContext } from '../dispatch/dispatch'
import { RECIPE_HANDLERS } from './recipe-handlers'

// Smoke e2e (design §10.4): chạy handler THẬT qua fake kit bins (script node thi
// hành thật, ghi team-chat.db thật cùng đường ORCA_APP_DATA) — chắn toàn chuỗi
// CLI → preflight → engine → seams → sqlite, không đụng app hay ~/.claude.

const KIT_SCHEMA = `
CREATE TABLE IF NOT EXISTS workers (
  name TEXT, room TEXT, pane TEXT, task TEXT, wt TEXT, disp TEXT,
  hired_at INTEGER, ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY, worktree TEXT, status TEXT, created_at INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT, room TEXT, pane TEXT, payload TEXT, ts INTEGER, event_id TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_eid ON events(event_id) WHERE event_id <> '';
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT, sender TEXT, role TEXT, kind TEXT, payload TEXT, ts INTEGER
);
CREATE TABLE IF NOT EXISTS gates (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'plan', worktree TEXT NOT NULL,
  pane TEXT, task TEXT, room TEXT, status TEXT NOT NULL DEFAULT 'pending',
  plan TEXT, created_by TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER
);`

const FAKE_TEAM_ORCH = `#!/usr/bin/env node
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
const argv = process.argv.slice(2)
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : '' }
const db = new DatabaseSync(join(process.env.ORCA_APP_DATA, 'team-chat', 'team-chat.db'))
db.exec('PRAGMA busy_timeout = 5000;')
if (argv[0] === 'worker-start') {
  const seat = flag('--name') || 'dev'
  const room = flag('--room') || 'orca'
  const now = Date.now()
  db.prepare('INSERT INTO events (kind, room, payload, event_id, ts) VALUES (?, ?, ?, ?, ?)')
    .run('worker.done', room, JSON.stringify({ name: seat, state: 'done' }), 'fake-done-' + now + '-' + seat, now)
  db.prepare('INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, ?, ?, ?)')
    .run(room, seat, 'worker', 'done', 'DONE --did fake-suite --test passed --evidence smoke', now)
  console.log('spawn ok pane term_fake1 dispatch ctx_fake42')
  process.exit(0)
}
if (argv[0] === 'gate-wait') {
  console.log('team-orch: plan-gate CLOSED')
  process.exit(0)
}
console.error('fake team-orch: unknown ' + argv[0])
process.exit(2)
`

const FAKE_TEAM_CHAT = `#!/usr/bin/env node
process.exit(0)
`

describe('RECIPE_HANDLERS (smoke e2e với fake kit bins)', () => {
  let dir: string
  let dbPath: string
  let db: DatabaseSync
  let stdout: string[]
  let savedEnv: Record<string, string | undefined>

  function ctx(flags: Record<string, string | boolean>): HandlerContext {
    return {
      flags: new Map(Object.entries(flags)),
      client: new RuntimeClient(join(dir, 'runtime'), 5_000, null, null),
      cwd: dir,
      json: false
    }
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'recipe-cli-smoke-'))
    const appData = join(dir, 'app-data')
    mkdirSync(join(appData, 'team-chat'), { recursive: true })
    dbPath = join(appData, 'team-chat', 'team-chat.db')
    db = new DatabaseSync(dbPath)
    db.exec('PRAGMA journal_mode = WAL;')
    db.exec(KIT_SCHEMA)
    db.prepare('INSERT INTO rooms (id, worktree, status, created_at) VALUES (?, ?, ?, ?)').run(
      'orca',
      join(dir, 'wt-orca'),
      'open',
      Date.now()
    )
    db.prepare('INSERT INTO workers (name, room, ended_at) VALUES (?, ?, NULL)').run('dev', 'orca')
    const binDir = join(dir, 'bin')
    mkdirSync(binDir, { recursive: true })
    writeFileSync(join(binDir, 'team-orch'), FAKE_TEAM_ORCH)
    writeFileSync(join(binDir, 'team-chat'), FAKE_TEAM_CHAT)
    chmodSync(join(binDir, 'team-orch'), 0o755)
    chmodSync(join(binDir, 'team-chat'), 0o755)
    savedEnv = {
      ORCA_APP_DATA: process.env.ORCA_APP_DATA,
      ORCA_RECIPE_BIN_DIR: process.env.ORCA_RECIPE_BIN_DIR,
      TEAM_TASK_GATES_DIR: process.env.TEAM_TASK_GATES_DIR
    }
    process.env.ORCA_APP_DATA = appData
    process.env.ORCA_RECIPE_BIN_DIR = binDir
    process.env.TEAM_TASK_GATES_DIR = join(dir, 'task-gates')
    process.exitCode = undefined
    stdout = []
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      stdout.push(String(chunk))
      return true
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('charter set/show rồi chạy trọn development-quick-fix: 2 step + gate, checkpoint + lifecycle + output tổng', async () => {
    await RECIPE_HANDLERS['recipe charter set']!(
      ctx({ channel: 'orca', role: 'engineering.implementer', seats: 'dev' })
    )
    expect(stdout.join('')).toContain('engineering.implementer → dev')

    await RECIPE_HANDLERS['recipe run']!(
      ctx({
        recipe: 'development-quick-fix',
        inputs: JSON.stringify({ task: 'fix login', repository: 'acme/app' }),
        channel: 'orca',
        from: 'captain',
        'run-id': 'run-smoke-1'
      })
    )
    expect(process.exitCode ?? 0).toBe(0)
    const out = stdout.join('')
    expect(out).toContain('implementation-report')
    expect(out).toContain('DONE --did fake-suite')

    const run = db
      .prepare("SELECT status, recipe_id FROM recipe_runs WHERE run_id = 'run-smoke-1'")
      .all() as { status: string; recipe_id: string }[]
    expect(run[0]).toMatchObject({ status: 'done', recipe_id: 'development-quick-fix' })
    const steps = db
      .prepare(
        "SELECT step_id, dispatch_id FROM recipe_step_runs WHERE run_id = 'run-smoke-1' ORDER BY step_id"
      )
      .all() as { step_id: string; dispatch_id: string }[]
    expect(steps.map((step) => step.step_id)).toEqual(['implement', 'inspect'])
    expect(steps.every((step) => step.dispatch_id === 'ctx_fake42')).toBe(true)
    const lifecycle = db
      .prepare("SELECT event_id FROM events WHERE kind = 'recipe.lifecycle' ORDER BY id")
      .all() as { event_id: string }[]
    expect(lifecycle.map((row) => row.event_id)).toEqual([
      'recipe:run-smoke-1:inspect:1:started',
      'recipe:run-smoke-1:inspect:1:settled',
      'recipe:run-smoke-1:implement:1:started',
      'recipe:run-smoke-1:implement:1:settled'
    ])

    await RECIPE_HANDLERS['recipe status']!(ctx({ 'run-id': 'run-smoke-1' }))
    expect(stdout.join('')).toContain('done')
    expect(stdout.join('')).toContain('inspect')
  }, 30_000)

  it('re-run cùng run-id bị từ chối; recipe lạ + inputs thiếu đều fail rõ', async () => {
    await expect(
      RECIPE_HANDLERS['recipe run']!(
        ctx({
          recipe: 'không-tồn-tại',
          inputs: '{}',
          channel: 'orca',
          from: 'captain'
        })
      )
    ).rejects.toThrow(/không có trong catalog/)
    await expect(
      RECIPE_HANDLERS['recipe run']!(
        ctx({
          recipe: 'development-quick-fix',
          inputs: '{}',
          channel: 'orca',
          from: 'captain'
        })
      )
    ).rejects.toThrow(/required nhưng thiếu/)
    await RECIPE_HANDLERS['recipe charter set']!(
      ctx({ channel: 'orca', role: 'engineering.implementer', seats: 'dev' })
    )
    await RECIPE_HANDLERS['recipe run']!(
      ctx({
        recipe: 'development-quick-fix',
        inputs: JSON.stringify({ task: 't', repository: 'r' }),
        channel: 'orca',
        from: 'captain',
        'run-id': 'run-smoke-2'
      })
    )
    await expect(
      RECIPE_HANDLERS['recipe run']!(
        ctx({
          recipe: 'development-quick-fix',
          inputs: JSON.stringify({ task: 't', repository: 'r' }),
          channel: 'orca',
          from: 'captain',
          'run-id': 'run-smoke-2'
        })
      )
    ).rejects.toThrow(/already exists/)
  }, 30_000)

  it('room thiếu charter cho vai recipe cần → preflight fail trước khi dispatch', async () => {
    await expect(
      RECIPE_HANDLERS['recipe run']!(
        ctx({
          recipe: 'development-quick-fix',
          inputs: JSON.stringify({ task: 't', repository: 'r' }),
          channel: 'orca',
          from: 'captain',
          'run-id': 'run-smoke-3'
        })
      )
    ).rejects.toThrow(/Charter thiếu vai/)
    const dispatched = db
      .prepare("SELECT COUNT(*) AS n FROM events WHERE kind = 'worker.done'")
      .all() as { n: number }[]
    expect(dispatched[0]?.n).toBe(0)
  }, 30_000)
})
