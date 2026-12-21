// HOI-71 — snooze + nhắc việc: parse lệnh room + kv CRUD + điều kiện đẩy tick.
// RED-first pattern ticket-recycle.test.mjs — initTeamDb(':memory:'), thuần DB
// + pure logic, KHÔNG đụng orca CLI thật.
import { describe, expect, it } from 'vitest'
import { initTeamDb, ensureRoom, insertTicket, transitionTicket, insertMessage } from './team-db.mjs'
import { parseSnoozeCommand, snoozeSet, snoozeList, snoozeCancel, dueSnoozes, shouldPushSnooze, claimSnoozeFired } from './snooze.mjs'

// Mốc cố định: 19/11/2026 22:00 giờ máy — qua 00:00 cho case HH:mm ngày mai.
const NOW = new Date(2026, 10, 19, 22, 0, 0).getTime()
const MIN = 60_000

const mkDb = () => {
  const db = initTeamDb(':memory:')
  ensureRoom(db, 'orca', '/wt/orca')
  return db
}
const ticketBuilding = (db) => {
  const t = insertTicket(db, { room: 'orca', provider: 'linear', issueId: 'i-1', identifier: 'HOI-71', title: 'Snooze' })
  transitionTicket(db, t.id, 'planning')
  transitionTicket(db, t.id, 'building')
  return t
}

describe('parseSnoozeCommand — lệnh room', () => {
  it('duration + lý do nhiều từ', () => {
    expect(parseSnoozeCommand('snooze HOI-71 15m chờ CI xanh đã quay lại')).toEqual({
      action: 'set', id: 'HOI-71', dueMs: 15 * MIN, reason: 'chờ CI xanh đã quay lại',
    })
  })
  it('duration không lý do', () => {
    expect(parseSnoozeCommand('snooze HOI-72 1h')).toEqual({ action: 'set', id: 'HOI-72', dueMs: 60 * MIN, reason: '' })
    expect(parseSnoozeCommand('snooze HOI-72 24h').dueMs).toBe(24 * 60 * MIN)
    expect(parseSnoozeCommand('snooze HOI-72 30m').dueMs).toBe(30 * MIN)
    expect(parseSnoozeCommand('snooze HOI-72 2h').dueMs).toBe(2 * 60 * MIN)
  })
  it('HH:mm cùng ngày khi chưa qua mốc', () => {
    const now = new Date(2026, 10, 19, 8, 0, 0).getTime()
    const out = parseSnoozeCommand('snooze HOI-73 09:30 sáng check', now)
    expect(out.action).toBe('set')
    expect(out.dueAt).toBe(new Date(2026, 10, 19, 9, 30, 0).getTime())
  })
  it('HH:mm qua nửa đêm → ngày mai', () => {
    const out = parseSnoozeCommand('snooze HOI-73 09:30 sáng check', NOW)
    expect(out.dueAt).toBe(new Date(2026, 10, 20, 9, 30, 0).getTime())
    expect(out.reason).toBe('sáng check')
  })
  it('list + cancel', () => {
    expect(parseSnoozeCommand('snooze list')).toEqual({ action: 'list' })
    expect(parseSnoozeCommand('snooze cancel HOI-71')).toEqual({ action: 'cancel', id: 'HOI-71' })
  })
  it('không khớp → null', () => {
    expect(parseSnoozeCommand('snooze HOI-71')).toBeNull()
    expect(parseSnoozeCommand('snooze HOI-71 7x')).toBeNull()
    expect(parseSnoozeCommand('snooze HOI-71 25m')).toBeNull()
    expect(parseSnoozeCommand('snooze HOI-71 25:70')).toBeNull()
    expect(parseSnoozeCommand('họp snooze lúc 3h nhé')).toBeNull()
    expect(parseSnoozeCommand('')).toBeNull()
  })
})

describe('snoozeSet/List/Cancel — kv-backed', () => {
  it('set → list đủ trường', () => {
    const db = mkDb()
    snoozeSet(db, 'orca', 'HOI-71', NOW + 60 * MIN, 'Snooze ticket', 'chờ CI')
    const list = snoozeList(db, 'orca')
    expect(list).toHaveLength(1)
    expect(list[0]).toEqual({ id: 'HOI-71', room: 'orca', text: 'Snooze ticket', dueAt: NOW + 60 * MIN, reason: 'chờ CI', createdAt: expect.any(Number) })
  })
  it('set lại cùng id → REPLACE không nhân bản', () => {
    const db = mkDb()
    snoozeSet(db, 'orca', 'HOI-71', NOW + MIN, 'a', '')
    snoozeSet(db, 'orca', 'HOI-71', NOW + 2 * MIN, 'a', '')
    expect(snoozeList(db, 'orca')).toHaveLength(1)
    expect(snoozeList(db, 'orca')[0].dueAt).toBe(NOW + 2 * MIN)
  })
  it('list theo room — room khác không lộ', () => {
    const db = mkDb()
    ensureRoom(db, 'dev', '/wt/dev')
    snoozeSet(db, 'orca', 'HOI-71', NOW + MIN, 'a', '')
    snoozeSet(db, 'dev', 'HOI-72', NOW + MIN, 'b', '')
    expect(snoozeList(db, 'orca').map((s) => s.id)).toEqual(['HOI-71'])
    expect(dueSnoozes(db, NOW + 2 * MIN)).toHaveLength(2)
  })
  it('cancel xoá entry; cancel thiếu → false', () => {
    const db = mkDb()
    snoozeSet(db, 'orca', 'HOI-71', NOW + MIN, 'a', '')
    expect(snoozeCancel(db, 'orca', 'HOI-71')).toBe(true)
    expect(snoozeList(db, 'orca')).toEqual([])
    expect(snoozeCancel(db, 'orca', 'HOI-99')).toBe(false)
  })
})

describe('dueSnoozes — chỉ entry đến hạn', () => {
  it('dueAt <= now lấy, chưa hạn bỏ', () => {
    const db = mkDb()
    snoozeSet(db, 'orca', 'HOI-71', NOW, 'qua rồi', '')
    snoozeSet(db, 'orca', 'HOI-72', NOW + MIN, 'chưa tới', '')
    const due = dueSnoozes(db, NOW)
    expect(due.map((s) => s.id)).toEqual(['HOI-71'])
  })
  it('row kv JSON hỏng → skip, không giết scan mọi room (P0-2 review)', () => {
    const db = mkDb()
    snoozeSet(db, 'orca', 'HOI-71', NOW - MIN, 'lành', '')
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run('team.chat.snooze.orca.HOI-90', '{{hỏng', Date.now())
    expect(dueSnoozes(db, NOW).map((s) => s.id)).toEqual(['HOI-71'])
    expect(snoozeList(db, 'orca').map((s) => s.id)).toEqual(['HOI-71'])
  })
})

describe('shouldPushSnooze — điều kiện đẩy (chốt cứng)', () => {
  const mkDue = (db) => {
    snoozeSet(db, 'orca', 'HOI-71', NOW - MIN, 'Snooze ticket', '')
    return snoozeList(db, 'orca')[0]
  }
  it('chưa đến hạn → false', () => {
    const db = mkDb()
    snoozeSet(db, 'orca', 'HOI-71', NOW + MIN, 'a', '')
    expect(shouldPushSnooze(db, 'orca', snoozeList(db, 'orca')[0], NOW)).toBe(false)
  })
  it('đến hạn + lane bận (ticket building) → false, giữ entry', () => {
    const db = mkDb()
    ticketBuilding(db)
    expect(shouldPushSnooze(db, 'orca', mkDue(db), NOW)).toBe(false)
    expect(dueSnoozes(db, NOW)).toHaveLength(1)
  })
  it('đến hạn + lane rảnh nhưng room bận (captain < 10p) → false', () => {
    const db = mkDb()
    insertMessage(db, { room: 'orca', from: 'captain', role: 'captain', text: 'đang làm', at: NOW - 5 * MIN })
    expect(shouldPushSnooze(db, 'orca', mkDue(db), NOW)).toBe(false)
  })
  it('tin cuối là captain nhưng đã quá 10p → true', () => {
    const db = mkDb()
    insertMessage(db, { room: 'orca', from: 'captain', role: 'captain', text: 'hơi mệt rồi', at: NOW - 11 * MIN })
    expect(shouldPushSnooze(db, 'orca', mkDue(db), NOW)).toBe(true)
  })
  it('tin cuối là worker/owner (không captain) → true', () => {
    const db = mkDb()
    insertMessage(db, { room: 'orca', from: 'wakii', role: 'owner', text: 'ai đó trả lời đi', at: NOW - MIN })
    expect(shouldPushSnooze(db, 'orca', mkDue(db), NOW)).toBe(true)
  })
  it('room khác lane bận không chặn room này', () => {
    const db = mkDb()
    ensureRoom(db, 'dev', '/wt/dev')
    const t = insertTicket(db, { room: 'dev', provider: 'linear', issueId: 'i-2', identifier: 'HOI-99', title: 'khác room' })
    transitionTicket(db, t.id, 'planning')
    transitionTicket(db, t.id, 'building')
    expect(shouldPushSnooze(db, 'orca', mkDue(db), NOW)).toBe(true)
  })
})

describe('claimSnoozeFired — chống double-push 2 host', () => {
  it('claim thắng 1 lần, tick thứ 2 thua', () => {
    const db = mkDb()
    expect(claimSnoozeFired(db, 'orca', 'HOI-71')).toBe(true)
    expect(claimSnoozeFired(db, 'orca', 'HOI-71')).toBe(false)
  })
  it('claim room khác độc lập', () => {
    const db = mkDb()
    expect(claimSnoozeFired(db, 'orca', 'HOI-71')).toBe(true)
    expect(claimSnoozeFired(db, 'dev', 'HOI-71')).toBe(true)
  })
  it('claim chết giữa claim/release (quá TTL 5p) → claim kế chiếm được (P1 review)', () => {
    const db = mkDb()
    expect(claimSnoozeFired(db, 'orca', 'HOI-71', NOW)).toBe(true)
    // Host 1 crash trước release — mô phỏng bằng lùi updated_at quá 5p.
    db.prepare('UPDATE kv SET updated_at = ? WHERE key = ?').run(NOW - 6 * MIN, 'team.chat.snooze.fired.orca.HOI-71')
    expect(claimSnoozeFired(db, 'orca', 'HOI-71', NOW)).toBe(true)
  })
  it('claim trong TTL vẫn chặn tick kế', () => {
    const db = mkDb()
    expect(claimSnoozeFired(db, 'orca', 'HOI-71', NOW)).toBe(true)
    expect(claimSnoozeFired(db, 'orca', 'HOI-71', NOW + MIN)).toBe(false)
  })
})
