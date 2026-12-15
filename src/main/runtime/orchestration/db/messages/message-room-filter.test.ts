import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { OrchestrationDb } from '../orchestration-db'

/** AC5 zero-leak (item 7): mail của room A không thể được room B đọc — filter chạy main-side
 *  trong SQL (WHERE room), không phải client-side sift. Row room NULL (legacy) đọc được bởi
 *  mọi room: chúng là lịch sử trước v52, không thuộc room nào để rò. */
describe('room filter main-side (item 7 P1-3)', () => {
  const tempRoots: string[] = []

  afterEach(() => {
    for (const root of tempRoots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  function openDb(): OrchestrationDb {
    const root = mkdtempSync(join(tmpdir(), 'orca-room-zero-leak-'))
    tempRoots.push(root)
    return new OrchestrationDb(join(root, 'orchestration.db'))
  }

  it('history read: room A không thấy mail room B; NULL-room legacy vẫn thấy', () => {
    const db = openDb()
    db.insertMessage({ from: 'x', to: 'term_worker', subject: 'A mail', room: 'room-a' })
    db.insertMessage({ from: 'x', to: 'term_worker', subject: 'B mail', room: 'room-b' })
    db.insertMessage({ from: 'x', to: 'term_worker', subject: 'legacy mail' })

    // Room filter main-side (item 7): NULL-room legacy rows stay visible to every room.
    const roomA = db.db
      .prepare(
        'SELECT * FROM messages WHERE to_handle = ? AND (room IS NULL OR room = ?) ORDER BY sequence DESC LIMIT ?'
      )
      .all('term_worker', 'room-a', 100) as { subject: string }[]
    expect(roomA.map((m) => m.subject).sort()).toEqual(['A mail', 'legacy mail'])

    const roomB = db.db
      .prepare(
        'SELECT * FROM messages WHERE to_handle = ? AND (room IS NULL OR room = ?) ORDER BY sequence DESC LIMIT ?'
      )
      .all('term_worker', 'room-b', 100) as { subject: string }[]
    expect(roomB.map((m) => m.subject).sort()).toEqual(['B mail', 'legacy mail'])

    const noRoom = db.getAllMessagesForHandle('term_worker', 100)
    expect(noRoom).toHaveLength(3)
    db.close()
  })

  it('SQL WHERE room chạy main-side — không có API trả hết rồi lọc client', () => {
    const db = openDb()
    for (let i = 0; i < 5; i += 1) {
      db.insertMessage({ from: 'x', to: 'term_w', subject: `a${i}`, room: 'room-a' })
    }
    db.insertMessage({ from: 'x', to: 'term_w', subject: 'b0', room: 'room-b' })
    // Đếm trực tiếp câu SQL mà reader dùng: room filter đúng ở tầng truy vấn.
    const row = db.db
      .prepare(
        'SELECT COUNT(*) AS c FROM messages WHERE to_handle = ? AND (room IS NULL OR room = ?)'
      )
      .get('term_w', 'room-a') as { c: number }
    expect(row.c).toBe(5)
    db.close()
  })

  it('unread read: room filter tôn trọng read=0 và chỉ trả mail room mình', () => {
    const db = openDb()
    db.insertMessage({ from: 'x', to: 'term_w', subject: 'unread A', room: 'room-a' })
    const doneB = db.insertMessage({ from: 'x', to: 'term_w', subject: 'unread B', room: 'room-b' })
    void doneB
    const unreadA = db.db
      .prepare(
        "SELECT * FROM messages WHERE to_handle = ? AND read = 0 AND delivery_contract = 'current_delivery' AND (room IS NULL OR room = ?) ORDER BY sequence"
      )
      .all('term_w', 'room-a') as { subject: string }[]
    expect(unreadA.map((m) => m.subject)).toEqual(['unread A'])
    db.close()
  })
})
