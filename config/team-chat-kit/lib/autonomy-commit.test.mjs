// HOI-44 phần 2 — cam kết tự hoàn thành: DoD đo được (scripted):
// • 3 cam kết giả lập → tick tự soi; trễ có báo "trễ X phút"
// • quên >30' → nhắc CEO 1 tin; hoàn thành → tick đóng (khớp token)
// • throttle 5' + không có cam kết = checked 0.
import { describe, expect, it } from 'vitest'
import { COMMIT_KEY_PREFIX, commitmentMatches, createCommitmentTracker, parseCommitment, tokenize } from './autonomy-commit.mjs'

function makeHarness({ nowVal = 1_000_000_000_000, ceoNudgeAfterMs = 30 * 60_000 } = {}) {
  const kv = new Map()
  const calls = { posts: [], notifies: [], observed: [] }
  let now = nowVal
  const tracker = createCommitmentTracker({
    kvGet: async (k) => kv.get(k) ?? null,
    kvSet: async (k, v) => { kv.set(k, String(v)) },
    kvDel: async (k) => { kv.delete(k) },    kvClaim: async (k) => {
      if (kv.has(k)) {return false}
      kv.set(k, '1')
      return true
    },
    postRoom: async (room, text) => { calls.posts.push({ room, text }) },
    notify: async (n) => { calls.notifies.push(n) },
    now: () => now,
    ceoNudgeAfterMs,
  })
  return {
    tracker, kv, calls,
    observe: async (room, text) => tracker.observeCaptainMessage(room, text),
    tick: async (room) => tracker.commitTick(room),
    advance: (ms) => { now += ms },
  }
}

describe('parseCommitment', () => {
  it('nhận "sẽ báo sau 20 phút" → content + deadline', () => {
    const c = parseCommitment('Đang fix readtail, sẽ báo sau 20 phút nhé.', 5_000)
    expect(c.minutes).toBe(20)
    expect(c.content).toContain('sau 20 phút')
    expect(c.deadlineAt).toBe(5_000 + 20 * 60_000)
  })
  it('nhận biến thể "trong 45 phút" / "sau 10\'"', () => {
    expect(parseCommitment('xong trong 45 phút').minutes).toBe(45)
    expect(parseCommitment("sẽ trình sau 10'").minutes).toBe(10)
  })
  it('không phải cam kết → null', () => {
    expect(parseCommitment('DONE — PR #155 mở')).toBeNull()
    expect(parseCommitment('ticket queued sau khi poll import')).toBeNull()
  })
  it('N vô lý (>12h) → null', () => {
    expect(parseCommitment('sau 5000 phút')).toBeNull()
  })
})

describe('commitment tracker (HOI-44)', () => {
  it('DoD: 3 cam kết giả lập → 3 tick soi, trễ có báo trễ đúng số phút', async () => {
    const h = makeHarness()
    await h.observe('orca', 'Việc A — sẽ báo sau 10 phút')
    await h.observe('orca', 'Việc B — sẽ báo sau 30 phút')
    await h.observe('orca', 'Việc C — sẽ báo sau 60 phút')
    // +12': A trễ 2', B/C chưa đến
    h.advance(12 * 60_000)
    let r = await h.tick('orca')
    expect(r.late).toBe(1)
    expect(h.calls.posts[0].text).toContain('trễ 2 phút')
    expect(h.calls.posts[0].text).toContain('Việc A')
    // +35' tổng: B trễ 5', C chưa đến
    h.advance(23 * 60_000)
    r = await h.tick('orca')
    expect(r.late).toBe(1)
    expect(h.calls.posts[1].text).toContain('Việc B')
    // +65' tổng: C trễ 5' → cả 3 đều đã soi
    h.advance(30 * 60_000)
    r = await h.tick('orca')
    expect(r.late).toBe(1)
    expect(h.calls.posts).toHaveLength(3)
  })

  it('quên >30 phút → nhắc CEO đúng 1 tin', async () => {
    const h = makeHarness()
    await h.observe('orca', 'sẽ báo sau 10 phút về readtail')
    h.advance(31 * 60_000)
    await h.tick('orca') // trễ 21' → tin room (chưa chạm 30' tính từ deadline)
    expect(h.calls.notifies).toHaveLength(0)
    h.advance(12 * 60_000) // trễ 33' > 30' → nudge
    await h.tick('orca')
    expect(h.calls.notifies).toHaveLength(1)
    expect(h.calls.notifies[0].title).toContain('quên')
    h.advance(10 * 60_000)
    await h.tick('orca')
    expect(h.calls.notifies).toHaveLength(1) // claim — không lặp
  })

  it('hoàn thành: tin captain khớp nội dung → tick đóng (không báo trễ nữa)', async () => {
    const h = makeHarness()
    await h.observe('orca', 'Đang sửa lib/team-db.mjs — sẽ báo sau 15 phút')
    h.advance(20 * 60_000)
    await h.observe('orca', 'DONE sửa lib/team-db.mjs — readtail đã hết rỗng, tick xanh.')
    const r = await h.tick('orca')
    expect(r.late).toBe(0)
    expect(h.calls.posts).toHaveLength(0)
    // kv map rỗng — không còn cam kết sống
    expect(JSON.parse(h.kv.get(`${COMMIT_KEY_PREFIX  }orca`) || '{}')).toEqual({})
  })

  it('tin không khớp nội dung → cam kết vẫn trễ đúng hẹn', async () => {
    const h = makeHarness()
    await h.observe('orca', 'sẽ báo sau 5 phút về catalog')
    h.advance(6 * 60_000)
    await h.observe('orca', 'Chuyện khác hoàn toàn ngoài lề panel')
    const r = await h.tick('orca')
    expect(r.late).toBe(1)
  })

  it('throttle 5 phút: tick kế trong cửa sổ → throttled', async () => {
    const h = makeHarness()
    await h.observe('orca', 'sẽ báo sau 5 phút')
    await h.tick('orca') // tick đầu — check + set mốc
    h.advance(60_000)
    const r = await h.tick('orca')
    expect(r.action).toBe('throttled')
    h.advance(5 * 60_000)
    const r2 = await h.tick('orca')
    expect(r2.action).toBe('checked')
  })

  it('commitmentMatches: ≥2 token chung hoặc 1 token ≥7 ký tự', () => {
    expect(commitmentMatches('fix readtail bus trả rỗng', 'readtail bus đã hết rỗng')).toBe(true)
    expect(commitmentMatches('dời snapshot dir', 'snapshot dir moved ok')).toBe(true) // 'snapshot' ≥7
    expect(commitmentMatches('việc này', 'chuyện kia')).toBe(false)
  })

  it('tokenize bỏ token <3 ký tự', () => {
    expect(tokenize('ab ok readtail')).toEqual(['readtail'])
  })
})
