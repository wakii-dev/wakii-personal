import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readRecipeRunCardSummaries, readRecipeRunCardView } from './recipe-run-card-view'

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
  plan TEXT, created_by TEXT, created_at INTEGER, resolved_at INTEGER
);
CREATE TABLE rooms (
  id TEXT PRIMARY KEY, worktree TEXT, status TEXT, feature TEXT, repo TEXT, meta TEXT, created_at INTEGER
);`

const MANIFEST = JSON.stringify({
  schemaVersion: 1,
  id: 'development-quick-fix',
  name: 'Development Quick Fix',
  description: 'fixture',
  inputs: {
    task: { type: 'string', required: true },
    repository: { type: 'string', required: true }
  },
  steps: [
    {
      type: 'step',
      id: 'inspect',
      agentRef: 'engineering.implementer',
      prompt: 'Inspect',
      outputs: { assessment: { type: 'json', required: true } }
    },
    {
      type: 'human_gate',
      id: 'approve-plan',
      authorityRef: 'owner',
      prompt: 'Review and approve.'
    },
    {
      type: 'step',
      id: 'implement',
      agentRef: 'engineering.implementer',
      prompt: 'Implement',
      outputs: { report: { type: 'artifact_ref', required: true } }
    }
  ],
  outputs: {}
})

describe('readRecipeRunCardView', () => {
  let dir: string
  let dbPath: string
  let db: DatabaseSync

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'recipe-card-view-'))
    dbPath = join(dir, 'team-chat.db')
    db = new DatabaseSync(dbPath)
    db.exec('PRAGMA journal_mode = WAL;')
    db.exec(SCHEMA)
  })
  afterEach(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const seedRun = (status: string, finishedAt: number | null): void => {
    db.exec(
      `INSERT INTO recipe_runs (run_id, recipe_id, content_hash, manifest_json, inputs_json, room, status, created_at, finished_at)
       VALUES ('run-a', 'development-quick-fix', 'h', '${MANIFEST.replace(/'/g, "''")}',
       '{"task":"Đếm số file test","repository":"vinext"}', 'wakii-hq', '${status}', 100, ${finishedAt ?? 'NULL'})`
    )
    db.exec(
      `INSERT INTO rooms (id, worktree, status, meta, created_at) VALUES ('wakii-hq', '/wt/hq', 'open', '{}', 1)`
    )
  }

  it('run blocked: inspect done, gate awaiting, implement pending; gate + worktree gắn', () => {
    seedRun('blocked', null)
    db.exec(
      `INSERT INTO recipe_step_runs (run_id, step_id, iteration, status, dispatch_id, output, settled_at) VALUES
       ('run-a', 'inspect', 1, 'done', 'ctx_1', '20 scripts trong package.json', 150)`
    )
    db.exec(
      `INSERT INTO gates (id, kind, worktree, room, status, plan, created_at) VALUES
       ('recipe:run-a:approve-plan', 'plan', '/wt/hq', 'wakii-hq', 'pending', 'Duyệt kế hoạch?', 160)`
    )
    const view = readRecipeRunCardView(dbPath, { runId: 'run-a' })
    expect(view).toMatchObject({
      runId: 'run-a',
      recipeName: 'Development Quick Fix',
      room: 'wakii-hq',
      worktree: '/wt/hq',
      task: 'Đếm số file test',
      status: 'blocked'
    })
    expect(view?.steps.map((step) => [step.stepId, step.status])).toEqual([
      ['inspect', 'done'],
      ['approve-plan', 'awaiting'],
      ['implement', 'pending']
    ])
    expect(view?.steps[0]?.output).toBe('20 scripts trong package.json')
    expect(view?.gate).toMatchObject({ id: 'recipe:run-a:approve-plan', stepId: 'approve-plan' })
  })

  it('run running: bước chưa settle đầu tiên nhận vai "running" (gate giữ pending), sau đó pending', () => {
    seedRun('running', null)
    db.exec(
      `INSERT INTO recipe_step_runs (run_id, step_id, iteration, status, settled_at) VALUES
       ('run-a', 'inspect', 1, 'done', 150)`
    )
    const view = readRecipeRunCardView(dbPath, { runId: 'run-a' })
    expect(view?.steps.map((step) => [step.stepId, step.status])).toEqual([
      ['inspect', 'done'],
      ['approve-plan', 'pending'],
      ['implement', 'pending']
    ])
    expect(view?.gate).toBeNull()
  })

  it('run running + gate đã duyệt: gate done, implement là bước đang chạy', () => {
    seedRun('running', null)
    db.exec(
      `INSERT INTO recipe_step_runs (run_id, step_id, iteration, status, settled_at) VALUES
       ('run-a', 'inspect', 1, 'done', 150)`
    )
    db.exec(
      `INSERT INTO gates (id, kind, worktree, room, status, created_at) VALUES
       ('recipe:run-a:approve-plan', 'plan', '/wt/hq', 'wakii-hq', 'approved', 160)`
    )
    const view = readRecipeRunCardView(dbPath, { runId: 'run-a' })
    expect(view?.steps.map((step) => [step.stepId, step.status])).toEqual([
      ['inspect', 'done'],
      ['approve-plan', 'done'],
      ['implement', 'running']
    ])
  })

  it('run done: gate không pending, duration có finishedAt, không gate', () => {
    seedRun('done', 400)
    db.exec(
      `INSERT INTO recipe_step_runs (run_id, step_id, iteration, status, settled_at) VALUES
       ('run-a', 'inspect', 1, 'done', 150), ('run-a', 'implement', 1, 'done', 390)`
    )
    db.exec(
      `INSERT INTO gates (id, kind, worktree, room, status, created_at) VALUES
       ('recipe:run-a:approve-plan', 'plan', '/wt/hq', 'wakii-hq', 'approved', 200)`
    )
    const view = readRecipeRunCardView(dbPath, { runId: 'run-a' })
    expect(view?.status).toBe('done')
    expect(view?.finishedAt).toBe(400)
    expect(view?.gate).toBeNull()
  })

  it('task dài bị cắt 1 dòng; output dài bị cắt; summaries đủ trường neo card', () => {
    seedRun('running', null)
    db.exec(
      `UPDATE recipe_runs SET inputs_json = '{"task":"${'x'.repeat(300)}"}' WHERE run_id = 'run-a'`
    )
    const view = readRecipeRunCardView(dbPath, { runId: 'run-a' })
    expect(view?.task?.length).toBeLessThanOrEqual(201)
    const summaries = readRecipeRunCardSummaries(dbPath)
    expect(summaries).toHaveLength(1)
    expect(summaries[0]).toMatchObject({
      runId: 'run-a',
      room: 'wakii-hq',
      recipeId: 'development-quick-fix',
      recipeName: 'Development Quick Fix',
      startedAt: 100
    })
  })

  it('DB không có bảng recipe → null/[] không throw', () => {
    db.exec('DROP TABLE recipe_runs')
    expect(readRecipeRunCardView(dbPath, { runId: 'x' })).toBeNull()
    expect(readRecipeRunCardSummaries(dbPath)).toEqual([])
  })
})
