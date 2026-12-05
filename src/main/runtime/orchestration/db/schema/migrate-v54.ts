import type { OrchestrationDb } from '../orchestration-db'

/** v54 (item 16 Phase B): checkpoint cho recipe runner — 2 bảng mới additive, không ALTER
 *  bảng cũ. Binary cũ mở db mới bỏ qua bảng lạ (đã kiểm chứng pattern v52 ở item 7). */
export function migrateV54(this: OrchestrationDb, current: number): void {
  if (current >= 54) {
    return
  }
  this.db.exec(`
CREATE TABLE IF NOT EXISTS recipe_runs (
  id          TEXT PRIMARY KEY,
  recipe_name TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'planning'
              CHECK (status IN ('planning','running','blocked','done','failed')),
  created_at  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS recipe_step_runs (
  id          TEXT PRIMARY KEY,
  run_id      TEXT NOT NULL REFERENCES recipe_runs(id),
  step_id     TEXT NOT NULL,
  iteration   INTEGER NOT NULL DEFAULT 1,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','dispatched','done','blocked','failed')),
  dispatch_id TEXT,
  output      TEXT,
  started_at  INTEGER,
  ended_at    INTEGER
);
CREATE INDEX IF NOT EXISTS idx_recipe_step_runs_run ON recipe_step_runs(run_id, step_id, iteration);
`)
}
