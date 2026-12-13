// Recipe run ↔ BotItem mapping persistence (additive, write-once keyed by runId).
// Migration pattern: CREATE TABLE IF NOT EXISTS + WAL/busy_timeout pragmas; never ALTER
// existing tables. last_status tracks the last delta applied so restarts don't re-fire.

import { DatabaseSync } from 'node:sqlite'

export type RecipeRunItemMapping = { itemUid: string; lastStatus: string | null }

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS recipe_run_items (
    run_id TEXT PRIMARY KEY,
    item_uid TEXT NOT NULL,
    last_status TEXT,
    updated_at INTEGER NOT NULL
  );
`

export function openRecipeRunItemsDb(dbPath: string): DatabaseSync {
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  db.exec(SCHEMA)
  return db
}

export function getRecipeRunItemMapping(
  db: DatabaseSync,
  runId: string
): RecipeRunItemMapping | null {
  const row = db
    .prepare('SELECT item_uid, last_status FROM recipe_run_items WHERE run_id = ?')
    .get(runId) as { item_uid: string; last_status: string | null } | undefined
  if (!row) {
    return null
  }
  return { itemUid: row.item_uid, lastStatus: row.last_status }
}

export function setRecipeRunItemMapping(
  db: DatabaseSync,
  runId: string,
  itemUid: string,
  lastStatus: string | null,
  now: number
): void {
  db.prepare(
    `INSERT INTO recipe_run_items (run_id, item_uid, last_status, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(run_id) DO UPDATE SET item_uid = excluded.item_uid,
       last_status = excluded.last_status, updated_at = excluded.updated_at`
  ).run(runId, itemUid, lastStatus, now)
}
