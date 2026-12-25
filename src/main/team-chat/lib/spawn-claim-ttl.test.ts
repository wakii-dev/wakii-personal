// (tk_a520b8b2aa / GH #239) TTL claim key spawn — key mồ côi không chặn claim
// vĩnh viễn: cũ hơn TTL → dọn; key mới + prefix khác → giữ nguyên.
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { SPAWN_CLAIM_PREFIX, SPAWN_CLAIM_TTL_MS, cleanupSpawnClaims } from './spawn-claim-ttl.mjs'

function makeDb() {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT, updated_at INTEGER)')
  return db
}

const NOW = 1_800_000_000_000

function insertClaim(db: DatabaseSync, key: string, updatedAt: number) {
  db.prepare('INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(key, '1', updatedAt)
}

describe('cleanupSpawnClaims (tk_a520b8b2aa)', () => {
  it('key cũ hơn TTL 24h → dọn; key mới + prefix khác → giữ nguyên', () => {
    const db = makeDb()
    const old = NOW - SPAWN_CLAIM_TTL_MS - 60_000
    const fresh = NOW - 60 * 60_000 // 1h
    insertClaim(db, `${SPAWN_CLAIM_PREFIX}epic-x.tk_1:100`, old)
    insertClaim(db, `${SPAWN_CLAIM_PREFIX}epic-x.tk_2:200`, fresh)
    insertClaim(db, 'team.chat.autonomy.cron.inflight.epic-x', fresh)
    insertClaim(db, 'team.chat.autonomy.cron.respawn.epic-x', old)

    const removed = cleanupSpawnClaims(db, NOW)

    expect(removed).toBe(1)
    const keys = db
      .prepare('SELECT key FROM kv ORDER BY key')
      .all()
      .map((r) => r.key)
    expect(keys).toContain(`${SPAWN_CLAIM_PREFIX}epic-x.tk_2:200`) // key mới giữ
    expect(keys).toContain('team.chat.autonomy.cron.inflight.epic-x')
    expect(keys).toContain('team.chat.autonomy.cron.respawn.epic-x') // prefix khác nguyên
    expect(keys).not.toContain(`${SPAWN_CLAIM_PREFIX}epic-x.tk_1:100`)
  })

  it('key mồ côi dọn xong → ticket claim lại được (INSERT OR IGNORE thắng)', () => {
    const db = makeDb()
    const key = `${SPAWN_CLAIM_PREFIX}epic-y.tk_old:7`
    insertClaim(db, key, NOW - SPAWN_CLAIM_TTL_MS - 1_000)
    cleanupSpawnClaims(db, NOW)
    const reinsert = db
      .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run(key, '1', NOW)
    expect(Number(reinsert.changes)).toBe(1) // claim-lost đã hết — claim lại thắng
  })

  it('db lỗi → 0, không văng (fail-soft)', () => {
    expect(
      cleanupSpawnClaims(
        {
          prepare: () => {
            throw new Error('locked')
          }
        } as never,
        NOW
      )
    ).toBe(0)
  })
})
