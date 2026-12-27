// P1-2 (AC: migration) — v54 tạo 2 bảng recipe additive; idempotent; binary cũ mở db mới không vỡ.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { OrchestrationDb } from '../orchestration-db'
import { SCHEMA_VERSION } from '../contract-constants'

describe('v54 recipe tables migration (item 16 Phase B)', () => {
  const tempRoots: string[] = []

  afterEach(() => {
    for (const root of tempRoots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  function openDb(): OrchestrationDb {
    const root = mkdtempSync(join(tmpdir(), 'orca-recipe-migration-'))
    tempRoots.push(root)
    return new OrchestrationDb(join(root, 'orchestration.db'))
  }

  it('tạo recipe_runs + recipe_step_runs, user_version bump đúng', () => {
    const db = openDb()
    expect(db.db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).toBe(54)
    expect(db.hasColumn('recipe_runs', 'id')).toBe(true)
    expect(db.hasColumn('recipe_step_runs', 'dispatch_id')).toBe(true)
    db.close()
  })

  it('idempotent — reopen không lỗi, bảng còn nguyên', () => {
    const root = mkdtempSync(join(tmpdir(), 'orca-recipe-migration-idem-'))
    tempRoots.push(root)
    const path = join(root, 'orchestration.db')
    const first = new OrchestrationDb(path)
    first.close()
    const second = new OrchestrationDb(path)
    expect(second.db.pragma('user_version', { simple: true })).toBe(54)
    expect(second.hasColumn('recipe_runs', 'status')).toBe(true)
    second.close()
  })

  it('insert + query qua 2 bảng mới chạy thật (không ALTER bảng cũ)', () => {
    const db = openDb()
    db.db.exec(
      "INSERT INTO recipe_runs (id, recipe_name, status, created_at) VALUES ('rr1', 'fix-pipeline', 'running', 1)"
    )
    db.db.exec(
      "INSERT INTO recipe_step_runs (id, run_id, step_id, iteration, status) VALUES ('rs1', 'rr1', 'investigate', 1, 'done')"
    )
    const row = db.db
      .prepare(
        'SELECT r.recipe_name, s.step_id FROM recipe_runs r JOIN recipe_step_runs s ON s.run_id = r.id'
      )
      .get() as { recipe_name: string; step_id: string }
    expect(row).toEqual({ recipe_name: 'fix-pipeline', step_id: 'investigate' })
    db.close()
  })
})
