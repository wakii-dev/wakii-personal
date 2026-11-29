import type { OrchestrationDb } from '../orchestration-db'

/** v52 (item 7 — room column): every mail names the room it belongs to, so inbox/room reads
 *  filter main-side. Nullable on purpose: pre-v52 rows keep NULL (readers treat NULL as the
 *  roomless legacy pool); no default, no NOT NULL — existing inserts must keep working. */
export function migrateV52(this: OrchestrationDb, current: number): void {
  if (current >= 52) {
    return
  }
  if (!this.hasColumn('messages', 'room')) {
    this.db.exec('ALTER TABLE messages ADD COLUMN room TEXT')
  }
}
