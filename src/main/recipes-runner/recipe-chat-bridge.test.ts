import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readRecipeRunViews } from './recipe-chat-bridge'

const SCHEMA = `
CREATE TABLE recipe_runs (
  run_id TEXT PRIMARY KEY, recipe_id TEXT NOT NULL, content_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL, inputs_json TEXT NOT NULL, room TEXT NOT NULL,
  status TEXT NOT NULL, reason TEXT, created_at INTEGER NOT NULL, finished_at INTEGER
);
CREATE TABLE recipe_step_runs (
  run_id TEXT NOT NULL, step_id TEXT NOT NULL, iteration INTEGER NOT NULL,
  status TEXT NOT NULL, dispatch_id TEXT, output TEXT, settled_at INTEGER NOT NULL,
  PRIMARY KEY (run_id, step_id, iteration)
);
CREATE TABLE gates (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'plan', worktree TEXT NOT NULL,
  pane TEXT, task TEXT, room TEXT, status TEXT NOT NULL DEFAULT 'pending',
  plan TEXT, created_by TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER
);`

describe('readRecipeRunViews', () => {
  let dir: string
  let dbPath: string
  let db: DatabaseSync

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'recipe-bridge-'))
    dbPath = join(dir, 'team-chat.db')
    db = new DatabaseSync(dbPath)
    db.exec('PRAGMA journal_mode = WAL;')
    db.exec(SCHEMA)
  })
  afterEach(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('dựng view đủ: run + steps xắp theo settled + gate pending gắn đúng run', () => {
    db.exec(`INSERT INTO recipe_runs (run_id, recipe_id, content_hash, manifest_json, inputs_json, room, status, created_at) VALUES
      ('run-a', 'development-quick-fix', 'h', '{}', '{}', 'wakii-hq', 'running', 200),
      ('run-b', 'research-investigation', 'h', '{}', '{}', 'wakii-hq', 'done', 100);`)
    db.exec(`INSERT INTO recipe_step_runs (run_id, step_id, iteration, status, dispatch_id, output, settled_at) VALUES
      ('run-a', 'inspect', 1, 'done', 'ctx_1', 'đã thấy', 210),
      ('run-a', 'implement', 1, 'done', 'ctx_2', 'xong', 220);`)
    db.exec(`INSERT INTO gates (id, kind, worktree, room, status, plan, created_by, created_at) VALUES
      ('recipe:run-a:approve-plan', 'plan', '/wt/hq', 'wakii-hq', 'pending', 'Duyệt?', 'recipe-runner', 215);`)
    const views = readRecipeRunViews(dbPath)
    expect(views).toHaveLength(2)
    const a = views[0]
    expect(a).toMatchObject({
      runId: 'run-a',
      recipeId: 'development-quick-fix',
      room: 'wakii-hq',
      status: 'running'
    })
    expect(a?.steps.map((s) => s.stepId)).toEqual(['inspect', 'implement'])
    expect(a?.pendingGate).toMatchObject({
      id: 'recipe:run-a:approve-plan',
      status: 'pending',
      prompt: 'Duyệt?'
    })
    expect(views[1]?.pendingGate).toBeNull()
  })

  it('lọc theo room; gate approved không hiện pending', () => {
    db.exec(`INSERT INTO recipe_runs (run_id, recipe_id, content_hash, manifest_json, inputs_json, room, status, created_at) VALUES
      ('run-a', 'r', 'h', '{}', '{}', 'vinext', 'blocked', 300),
      ('run-b', 'r', 'h', '{}', '{}', 'wakii-hq', 'running', 100);`)
    db.exec(`INSERT INTO gates (id, kind, worktree, room, status, plan, created_at) VALUES
      ('recipe:run-a:g1', 'plan', '/wt/v', 'vinext', 'approved', 'x', 310);`)
    const views = readRecipeRunViews(dbPath, 'vinext')
    expect(views).toHaveLength(1)
    expect(views[0]).toMatchObject({ runId: 'run-a', status: 'blocked' })
    expect(views[0]?.pendingGate).toBeNull()
  })

  it('run đã kết thúc + gate row pending mồ côi → không hiện pendingGate', () => {
    db.exec(`INSERT INTO recipe_runs (run_id, recipe_id, content_hash, manifest_json, inputs_json, room, status, created_at, finished_at) VALUES
      ('run-c', 'r', 'h', '{}', '{}', 'wakii-hq', 'done', 400, 450);`)
    db.exec(`INSERT INTO gates (id, kind, worktree, room, status, plan, created_at) VALUES
      ('recipe:run-c:gate', 'plan', '/wt/hq', 'wakii-hq', 'pending', 'duyệt?', 420);`)
    const views = readRecipeRunViews(dbPath)
    expect(views[0]).toMatchObject({ runId: 'run-c', status: 'done' })
    expect(views[0]?.pendingGate).toBeNull()
  })

  it('DB chưa có bảng recipe → trả mảng rỗng, không throw', () => {
    db.exec('DROP TABLE recipe_runs')
    expect(readRecipeRunViews(dbPath)).toEqual([])
  })
})
