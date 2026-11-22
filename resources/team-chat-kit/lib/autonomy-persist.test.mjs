// Persist sets AUTONOMY qua restart (quick-win CEO 14/11): autonomyPolicyPosted
// + wakingRooms in-memory là fallback khi DB claim lỗi — mất khi restart =
// repost 🎟/POLICY ×2. Lưu 1 blob kv team.chat.autonomy.sets: load khi start,
// save mỗi lần set đổi. DB thật :memory:, không mock shape.
import { describe, expect, it } from 'vitest'
import { initTeamDb } from './team-db.mjs'
import { AUTONOMY_SETS_KEY, saveAutonomySets, loadAutonomySets, freshWakeRooms } from './autonomy-persist.mjs'

const memDb = () => initTeamDb(':memory:')

describe('saveAutonomySets/loadAutonomySets — kv team.chat.autonomy.sets', () => {
  it('round-trip: policyPosted + wakingRooms sống qua "restart" (load lại từ DB)', () => {
    const db = memDb()
    saveAutonomySets(db, { policyPosted: ['orca', 'orca-dev'], wakingRooms: [['orca', 1_000]] })
    const loaded = loadAutonomySets(db) // instance "mới" đọc lại cùng DB
    expect([...loaded.policyPosted]).toEqual(['orca', 'orca-dev'])
    expect(loaded.wakingRooms).toEqual([['orca', 1_000]])
  })

  it('DB chưa có key → rỗng (không crash)', () => {
    expect(loadAutonomySets(memDb())).toEqual({ policyPosted: [], wakingRooms: [] })
  })

  it('JSON hỏng / shape rác (mảng, null, field sai kiểu) → rỗng, không crash', () => {
    const db = memDb()
    const put = (v) => db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run(AUTONOMY_SETS_KEY, v, Date.now())
    for (const junk of ['{oops', '[]', 'null', JSON.stringify({ policyPosted: 'orca' })]) {
      put(junk)
      expect(loadAutonomySets(db)).toEqual({ policyPosted: [], wakingRooms: [] })
    }
  })

  it('save đè lần trước (INSERT OR REPLACE) — không nhân hàng kv', () => {
    const db = memDb()
    saveAutonomySets(db, { policyPosted: ['a'], wakingRooms: [] })
    saveAutonomySets(db, { policyPosted: ['a', 'b'], wakingRooms: [['b', 5]] })
    expect(db.prepare('SELECT COUNT(*) c FROM kv WHERE key = ?').get(AUTONOMY_SETS_KEY).c).toBe(1)
    expect([...loadAutonomySets(db).policyPosted]).toEqual(['a', 'b'])
    expect(loadAutonomySets(db).wakingRooms).toEqual([['b', 5]])
  })
})

describe('freshWakeRooms — seed wakingRooms sau restart bỏ entry quá hạn', () => {
  it('entry còn tươi giữ, entry cũ hơn maxAge bỏ (in-flight chết theo crash không chặn wake mãi)', () => {
    const now = 1_000_000
    const entries = [['a', now - 1_000], ['b', now - 10 * 60_000], ['c', now]]
    expect(freshWakeRooms(entries, now, 180_000)).toEqual([['a', now - 1_000], ['c', now]])
    expect(freshWakeRooms([], now, 180_000)).toEqual([])
  })
})
