/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// Slice 1 AUTONOMY (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 3): migration v5 bảng tickets + state machine queued→planning→building→
// review→pr_open→done (+blocked terminal, attempts cap 2). Test trên DB copy
// tmp — KHÔNG đụng DB thật. Migration chạy 2 lần phải idempotent.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let home
let db
let mod

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'team-db-tickets-'))
  process.env.ORCA_APP_DATA = home
  mod = await import('./team-db.mjs')
  db = mod.initTeamDb(join(home, 'team-chat', 'team-chat.db'))
  mod.ensureRoom(db, 'r1', '/wt/r1')
})

afterAll(() => {
  delete process.env.ORCA_APP_DATA
  db?.close()
  rmSync(home, { recursive: true, force: true })
})

describe('migration v5 — bảng tickets', () => {
  it('tạo bảng tickets đúng cột + CHECK 7 state', () => {
    const cols = db.prepare("PRAGMA table_info('tickets')").all().map((c) => c.name)
    for (const c of ['id', 'room', 'provider', 'issue_id', 'identifier', 'title', 'status',
      'dispatch_id', 'worktree', 'pr_url', 'pr_state', 'attempts', 'last_error',
      'created_at', 'updated_at']) {
      expect(cols, `thiếu cột ${  c}`).toContain(c)
    }
    const attempts = db.prepare("PRAGMA table_info('tickets')").all().find((c) => c.name === 'attempts')
    expect(attempts.dflt_value).toBe('0')
  })

  it('tạo 3 index: unique(provider,issue_id) + room_status + active partial', () => {
    const idx = db.prepare("PRAGMA index_list('tickets')").all().map((i) => i.name)
    expect(idx).toContain('idx_tickets_provider_issue')
    expect(idx).toContain('idx_tickets_room_status')
    expect(idx).toContain('idx_tickets_active')
    const u = db.prepare("PRAGMA index_info('idx_tickets_provider_issue')").all().map((c) => c.name)
    expect(u).toEqual(['provider', 'issue_id'])
    // unique thật: chèn trùng (provider, issue_id) phải bị từ chối ở cấp SQL
    expect(db.prepare("SELECT sql FROM sqlite_master WHERE name='idx_tickets_provider_issue'").get().sql.toUpperCase()).toContain('UNIQUE')
  })

  it('idempotent — initTeamDb chạy lần 2 trên cùng DB không lỗi, không nhân đôi', () => {
    expect(() => mod.initTeamDb(join(home, 'team-chat', 'team-chat.db'))).not.toThrow()
    const v = db.prepare('SELECT MAX(version) v FROM schema_migrations').get().v
    expect(v).toBe(12) // v7 depends_on + v8 issue_url + v9 canceled rebuild + v10 priority + v11 archived_at + v12 gates (HOI-56)
    const n = db.prepare('SELECT COUNT(*) c FROM schema_migrations WHERE version = 5').get().c
    expect(n).toBe(1)
  })
})

describe('migration v6 — dedupe notify bền vững (CEO 14/11 fix spam room)', () => {
  it('cột notified INTEGER default 0 trên tickets', () => {
    const col = db.prepare("PRAGMA table_info('tickets')").all().find((c) => c.name === 'notified')
    expect(col, 'tickets thiếu cột notified').toBeTruthy()
    expect(col.dflt_value).toBe('0')
  })

  it('claimTicketNotified — 5 lần claim liên tiếp cùng ticket chỉ lần đầu true', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-ntf', identifier: 'NTF-1' })
    const results = []
    for (let i = 0; i < 5; i++) {results.push(mod.claimTicketNotified(db, t.id))}
    expect(results).toEqual([true, false, false, false, false])
    expect(mod.getTicket(db, t.id).notified).toBe(1)
  })

  it('claimTicketNotified — ticket đã notified sống qua restart (DB đóng/mở lại vẫn false)', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-ntf2', identifier: 'NTF-2' })
    expect(mod.claimTicketNotified(db, t.id)).toBe(true)
    db.close()
    db = mod.initTeamDb(join(home, 'team-chat', 'team-chat.db'))
    expect(mod.claimTicketNotified(db, t.id)).toBe(false)
  })

  it('claimRoomPolicyPosted — 5 lần claim cùng room chỉ lần đầu true; room khác true riêng', () => {
    const results = []
    for (let i = 0; i < 5; i++) {results.push(mod.claimRoomPolicyPosted(db, 'r1'))}
    expect(results).toEqual([true, false, false, false, false])
    expect(mod.claimRoomPolicyPosted(db, 'r2')).toBe(true)
  })
})

describe('tickets CRUD', () => {
  it('insertTicket → đọc lại đủ trường; dedupe unique(provider,issue_id) no-op', () => {
    const t = mod.insertTicket(db, {
      room: 'r1', provider: 'linear', issueId: 'iss-1', identifier: 'WAK-1',
      title: 'Việc 1', worktree: '/wt/r1',
    })
    expect(t.status).toBe('queued')
    expect(t.attempts).toBe(0)
    const dup = mod.insertTicket(db, {
      room: 'r1', provider: 'linear', issueId: 'iss-1', identifier: 'WAK-1',
    })
    expect(dup).toBeNull() // INSERT OR IGNORE → không nhân đôi (S2 dedupe)
    const providerKhac = mod.insertTicket(db, {
      room: 'r1', provider: 'jira', issueId: 'iss-1', identifier: 'JR-1',
    })
    expect(providerKhac).not.toBeNull() // provider khác → không chạm unique
  })

  it('getTicket / listActiveTickets — terminal không nằm trong active', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-2', identifier: 'WAK-2' })
    mod.transitionTicket(db, t.id, 'blocked', { lastError: 'auth fail' })
    const got = mod.getTicket(db, t.id)
    expect(got.status).toBe('blocked')
    expect(got.lastError).toBe('auth fail')
    const active = mod.listActiveTickets(db, 'r1')
    expect(active.map((x) => x.id)).not.toContain(t.id)
    // active chỉ đếm non-terminal — dùng cho check maxConcurrent
    const q = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-3', identifier: 'WAK-3' })
    expect(mod.listActiveTickets(db, 'r1').map((x) => x.id)).toContain(q.id)
  })
})

describe('state machine — transitionTicket là hàm duy nhất kiểm rule', () => {
  it('happy path đầy đủ queued→…→done', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-4', identifier: 'WAK-4' })
    for (const next of ['planning', 'building', 'review', 'pr_open', 'done']) {
      const extra = next === 'pr_open' ? { prUrl: 'https://x/pr/1', prState: 'open' }
        : next === 'done' ? { dod: { prMerged: true } } : {}
      const row = mod.transitionTicket(db, t.id, next, extra)
      expect(row.status).toBe(next)
    }
    const fin = mod.getTicket(db, t.id)
    expect(fin.prUrl).toBe('https://x/pr/1')
    expect(fin.attempts).toBe(1) // đã vào building 1 lần
  })

  it('từ chối cặp cấm (fail-loud throw): queued→done, queued→building, planning→review, building→planning, review→building, pr_open→review', () => {
    const pathTo = { queued: [], planning: ['planning'], building: ['planning', 'building'],
      review: ['planning', 'building', 'review'], pr_open: ['planning', 'building', 'review', 'pr_open'] }
    for (const [from, to] of [['queued', 'done'], ['queued', 'building'], ['planning', 'review'],
      ['building', 'planning'], ['review', 'building'], ['pr_open', 'review']]) {
      const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: `f-${  from  }-${  to}`, identifier: 'F' })
      for (const step of pathTo[from]) {mod.transitionTicket(db, t.id, step)}
      expect(() => mod.transitionTicket(db, t.id, to), `${from  }→${  to  } phải throw`).toThrow()
    }
  })

  it('blocked đạt từ MỌI state non-terminal; blocked + done là terminal (cấm chuyển tiếp)', () => {
    const pathTo = { queued: [], planning: ['planning'], building: ['planning', 'building'],
      review: ['planning', 'building', 'review'], pr_open: ['planning', 'building', 'review', 'pr_open'] }
    const nonTerminal = ['queued', 'planning', 'building', 'review', 'pr_open']
    nonTerminal.forEach((from, i) => {
      const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: `b-${  i}`, identifier: 'B' })
      for (const step of pathTo[from]) {mod.transitionTicket(db, t.id, step)}
      expect(mod.transitionTicket(db, t.id, 'blocked', { lastError: 'e' }).status).toBe('blocked')
      expect(() => mod.transitionTicket(db, t.id, 'queued')).toThrow()
    })
    const d = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'b-done', identifier: 'D' })
    mod.transitionTicket(db, d.id, 'planning')
    mod.transitionTicket(db, d.id, 'building')
    mod.transitionTicket(db, d.id, 'review')
    mod.transitionTicket(db, d.id, 'pr_open')
    mod.transitionTicket(db, d.id, 'done', { dod: { prMerged: true } })
    expect(() => mod.transitionTicket(db, d.id, 'blocked')).toThrow()
  })

  it('attempts cap 2 — retry building→building sau THẤT BẠI (last_error) tính attempt; lần 3 bị từ chối (HOI-57 (7): double-claim không fail thật không +1)', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-cap', identifier: 'CAP' })
    mod.transitionTicket(db, t.id, 'planning')
    expect(mod.transitionTicket(db, t.id, 'building').attempts).toBe(1)
    // building→building KHÔNG có dấu hiệu thất bại (last_error rỗng) → không +1
    expect(mod.transitionTicket(db, t.id, 'building').attempts).toBe(1)
    // retry thật: lane trước set last_error (fail thật) → +1
    db.prepare("UPDATE tickets SET last_error = 'lane trước crash' WHERE id = ?").run(t.id)
    expect(mod.transitionTicket(db, t.id, 'building').attempts).toBe(2)
    db.prepare("UPDATE tickets SET last_error = 'fail 2' WHERE id = ?").run(t.id)
    expect(() => mod.transitionTicket(db, t.id, 'building'), 'attempts cap 2 → cấm vào building lần 3').toThrow()
    // attempt 2 thành công vẫn đi tiếp được
    expect(mod.transitionTicket(db, t.id, 'review').status).toBe('review')
  })

  it('canTransition pure function — bảng rule không đụng DB', () => {
    expect(mod.canTransition('queued', 'planning')).toBe(true)
    expect(mod.canTransition('queued', 'done')).toBe(false)
    expect(mod.canTransition('done', 'queued')).toBe(false)
    expect(mod.canTransition('review', 'blocked')).toBe(true)
    expect(mod.TERMINAL_STATES).toEqual(expect.arrayContaining(['done', 'blocked']))
  })

  // HOI-45 recycle bin — bảng rule mở rộng: cancel từ mọi non-terminal,
  // reopen là đường thoát terminal DUY NHẤT (chỉ canceled→queued).
  it('canTransition canceled/reopen (HOI-45)', () => {
    expect(mod.canTransition('building', 'canceled')).toBe(true)
    expect(mod.canTransition('pr_open', 'canceled')).toBe(true)
    expect(mod.canTransition('done', 'canceled')).toBe(false)
    expect(mod.canTransition('canceled', 'queued')).toBe(true) // reopen duy nhất
    expect(mod.canTransition('canceled', 'planning')).toBe(false)
    expect(mod.canTransition('canceled', 'done')).toBe(false)
    expect(mod.TERMINAL_STATES).toContain('canceled')
  })

  it('cancelTicket/reopenTicket — dữ liệu giữ nguyên (DoD: KHÔNG xoá dữ liệu)', () => {
    mod.ensureRoom(db, 'r1', '/wt/r1')
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-cx', identifier: 'CX', title: 'Việc cx', dispatchId: 'dp-cx' })
    mod.transitionTicket(db, t.id, 'planning')
    mod.transitionTicket(db, t.id, 'building', { dispatchId: 'dp-cx' })
    const c = mod.cancelTicket(db, 'CX', 'trùng nội dung')
    expect(c.status).toBe('canceled')
    expect(c.cancelReason).toBe('trùng nội dung')
    const after = mod.getTicket(db, t.id)
    expect(after.issueId).toBe('iss-cx')
    expect(after.title).toBe('Việc cx')
    expect(after.dispatchId).toBe('dp-cx')
    expect(after.attempts).toBe(1)
    // reopen: lý do xoá, về queued
    const r = mod.reopenTicket(db, 'CX')
    expect(r.status).toBe('queued')
    expect(r.cancelReason).toBeNull()
    expect(() => mod.reopenTicket(db, 'CX')).toThrow(/chỉ reopen từ canceled/)
  })

  it('chỉ báo fail-loud kèm last_error khi vào blocked', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-err', identifier: 'E' })
    mod.transitionTicket(db, t.id, 'blocked', { lastError: 'plan vi phạm policy' })
    expect(mod.getTicket(db, t.id).lastError).toBe('plan vi phạm policy')
  })
})

// Seam stopAll (HOI-20 mục 9 — "Tắt + dừng việc đang dở"): status giữ nguyên
// (việc dở hoàn tất), chỉ clear dispatch refs → captain/không re-dispatch thêm.
describe('stopActiveTickets — seam stopAll', () => {
  it('building/review của room → dispatch_id clear, status giữ nguyên', () => {
    mod.ensureRoom(db, 'stop-a', '/wt/stop-a') // room fresh — count không dính leftover describe khác
    const b = mod.insertTicket(db, { room: 'stop-a', provider: 'linear', issueId: 'iss-stop-b', identifier: 'STB' })
    mod.transitionTicket(db, b.id, 'planning')
    mod.transitionTicket(db, b.id, 'building', { dispatchId: 'dp-1' })
    const r = mod.insertTicket(db, { room: 'stop-a', provider: 'linear', issueId: 'iss-stop-r', identifier: 'STR' })
    mod.transitionTicket(db, r.id, 'planning')
    mod.transitionTicket(db, r.id, 'building', { dispatchId: 'dp-2' })
    mod.transitionTicket(db, r.id, 'review')
    const n = mod.stopActiveTickets(db, 'stop-a')
    expect(n).toBe(2)
    expect(mod.getTicket(db, b.id)).toMatchObject({ status: 'building', dispatchId: null })
    expect(mod.getTicket(db, r.id)).toMatchObject({ status: 'review', dispatchId: null })
  })

  it('queued/planning + room khác + pr_open không đụng', () => {
    mod.ensureRoom(db, 'stop-b', '/wt/stop-b') // room fresh
    const q = mod.insertTicket(db, { room: 'stop-b', provider: 'linear', issueId: 'iss-stop-q', identifier: 'STQ', dispatchId: 'dp-q' })
    mod.ensureRoom(db, 'r2', '/wt/r2')
    const other = mod.insertTicket(db, { room: 'r2', provider: 'linear', issueId: 'iss-stop-o', identifier: 'STO', dispatchId: 'dp-o' })
    const pr = mod.insertTicket(db, { room: 'stop-b', provider: 'linear', issueId: 'iss-stop-p', identifier: 'STP' })
    mod.transitionTicket(db, pr.id, 'planning')
    mod.transitionTicket(db, pr.id, 'building', { dispatchId: 'dp-p' })
    mod.transitionTicket(db, pr.id, 'review')
    mod.transitionTicket(db, pr.id, 'pr_open', { prUrl: 'https://x' })
    const n = mod.stopActiveTickets(db, 'stop-b')
    expect(n).toBe(0) // queued + pr_open của room — không match building/review
    expect(mod.getTicket(db, q.id).dispatchId).toBe('dp-q')
    expect(mod.getTicket(db, other.id).dispatchId).toBe('dp-o')
    expect(mod.getTicket(db, pr.id).dispatchId).not.toBeNull()
  })

  it('room không ticket → 0, không throw', () => {
    expect(mod.stopActiveTickets(db, 'room-trống')).toBe(0)
  })
})

// Re-wake (ruling CEO 14/11): queued chưa có dispatch_id = backlog chờ captain nhặt.
describe('listQueuedUnclaimedTickets — seam re-wake', () => {
  it('queued chưa nhận có, queued đã nhận + planning/building/review không', () => {
    mod.ensureRoom(db, 'rw-a', '/wt/rw-a') // room fresh
    const unclaimed = mod.insertTicket(db, { room: 'rw-a', provider: 'linear', issueId: 'iss-rw-u', identifier: 'RWU' })
    const claimed = mod.insertTicket(db, { room: 'rw-a', provider: 'linear', issueId: 'iss-rw-c', identifier: 'RWC', dispatchId: 'dp-c' })
    const planning = mod.insertTicket(db, { room: 'rw-a', provider: 'linear', issueId: 'iss-rw-p', identifier: 'RWP' })
    mod.transitionTicket(db, planning.id, 'planning')
    const out = mod.listQueuedUnclaimedTickets(db, 'rw-a')
    expect(out.map((t) => t.id)).toEqual([unclaimed.id])
    expect(mod.getTicket(db, claimed.id).dispatchId).toBe('dp-c')
  })

  it('room không ticket → rỗng, không throw', () => {
    expect(mod.listQueuedUnclaimedTickets(db, 'room-trống')).toEqual([])
  })

  // Building stale (CEO 14/11): dispatch trỏ instance khác (production xong,
  // không ai làm) → fallback không registry = updated_at quá 15' → vào list
  // re-wake; building fresh (đang làm thật) → không.
  it('building stale quá 15\' không registry → vào list; building fresh → không', () => {
    mod.ensureRoom(db, 'rw-b', '/wt/rw-b')
    const stale = mod.insertTicket(db, { room: 'rw-b', provider: 'linear', issueId: 'iss-rw-bs', identifier: 'RBS' })
    mod.transitionTicket(db, stale.id, 'planning')
    mod.transitionTicket(db, stale.id, 'building', { dispatchId: 'ctx-prod' })
    db.prepare('UPDATE tickets SET updated_at = ? WHERE id = ?').run(Date.now() - 16 * 60_000, stale.id)
    const fresh = mod.insertTicket(db, { room: 'rw-b', provider: 'linear', issueId: 'iss-rw-bf', identifier: 'RBF' })
    mod.transitionTicket(db, fresh.id, 'planning')
    mod.transitionTicket(db, fresh.id, 'building', { dispatchId: 'ctx-live' })
    const out = mod.listQueuedUnclaimedTickets(db, 'rw-b')
    expect(out.map((t) => t.id)).toEqual([stale.id])
  })

  // Primary (registry live của instance có): building + dispatch_id KHÔNG khớp
  // registry → vào list (kể cả updated mới); building + dispatch active trong
  // instance → KHÔNG nhặt (kể cả updated cũ — đang làm thật).
  it('registry live: building dispatch lạ → vào list; dispatch active → không', () => {
    mod.ensureRoom(db, 'rw-c', '/wt/rw-c')
    const stranger = mod.insertTicket(db, { room: 'rw-c', provider: 'linear', issueId: 'iss-rw-cs', identifier: 'RCS' })
    mod.transitionTicket(db, stranger.id, 'planning')
    mod.transitionTicket(db, stranger.id, 'building', { dispatchId: 'ctx-prod' })
    const live = mod.insertTicket(db, { room: 'rw-c', provider: 'linear', issueId: 'iss-rw-cl', identifier: 'RCL' })
    mod.transitionTicket(db, live.id, 'planning')
    mod.transitionTicket(db, live.id, 'building', { dispatchId: 'ctx-live' })
    db.prepare('UPDATE tickets SET updated_at = ? WHERE id = ?').run(Date.now() - 30 * 60_000, live.id)
    const out = mod.listQueuedUnclaimedTickets(db, 'rw-c', { activeDispatchIds: ['ctx-live'] })
    expect(out.map((t) => t.id)).toEqual([stranger.id])
    // registry rỗng (không dispatch nào active) → cả building lạ đều vào list
    const none = mod.listQueuedUnclaimedTickets(db, 'rw-c', { activeDispatchIds: [] })
    expect(none.map((t) => t.id).sort()).toEqual([live.id, stranger.id].sort())
  })

  // Guard chống lặp re-wake: kv claim nguyên tử 1 lần/batch — ticket đổi state
  // (updated_at đổi) → signature batch đổi → được wake lại.
  it('claimRewakeBatch: cùng batch true→false; ticket đổi state → true lại', () => {
    mod.ensureRoom(db, 'rw-d', '/wt/rw-d')
    const t = mod.insertTicket(db, { room: 'rw-d', provider: 'linear', issueId: 'iss-rw-d', identifier: 'RDW' })
    const batch = () => [mod.getTicket(db, t.id)]
    expect(mod.claimRewakeBatch(db, 'rw-d', batch())).toBe(true)
    expect(mod.claimRewakeBatch(db, 'rw-d', batch())).toBe(false)
    db.prepare('UPDATE tickets SET updated_at = updated_at + 1 WHERE id = ?').run(t.id)
    expect(mod.claimRewakeBatch(db, 'rw-d', batch())).toBe(true)
  })
})

// HOI-21 mục 8: claim notification hệ thống 1 lần/ticket/state + quét theo states.
describe('claimTicketStateNotified + listTicketsByStates — mục 8', () => {
  it('claim 2 lần → true rồi false (kv INSERT OR IGNORE nguyên tử)', () => {
    mod.ensureRoom(db, 'r8', '/wt/r8')
    const t = mod.insertTicket(db, { room: 'r8', provider: 'linear', issueId: 'iss-8', identifier: 'M8' })
    expect(mod.claimTicketStateNotified(db, t.id, 'blocked')).toBe(true)
    expect(mod.claimTicketStateNotified(db, t.id, 'blocked')).toBe(false)
    // state khác vẫn claim được (1 lần/ticket/STATE, không phải/ticket)
    expect(mod.claimTicketStateNotified(db, t.id, 'pr_open')).toBe(true)
  })

  it('listTicketsByStates: chỉ đúng room + đúng states, có prUrl', () => {
    mod.ensureRoom(db, 'r8b', '/wt/r8b')
    const blocked = mod.insertTicket(db, { room: 'r8b', provider: 'linear', issueId: 'iss-8b', identifier: 'M8B' })
    mod.transitionTicket(db, blocked.id, 'planning')
    mod.transitionTicket(db, blocked.id, 'building')
    mod.transitionTicket(db, blocked.id, 'blocked')
    const pr = mod.insertTicket(db, { room: 'r8b', provider: 'linear', issueId: 'iss-8c', identifier: 'M8C' })
    mod.transitionTicket(db, pr.id, 'planning')
    mod.transitionTicket(db, pr.id, 'building')
    mod.transitionTicket(db, pr.id, 'review')
    mod.transitionTicket(db, pr.id, 'pr_open', { prUrl: 'https://github.com/x/y/pull/9' })
    const _queued = mod.insertTicket(db, { room: 'r8b', provider: 'linear', issueId: 'iss-8d', identifier: 'M8D' })
    const out = mod.listTicketsByStates(db, 'r8b', ['blocked', 'pr_open'])
    expect(out.map((t) => t.id).sort()).toEqual([blocked.id, pr.id].sort())
    expect(out.find((t) => t.id === pr.id).prUrl).toBe('https://github.com/x/y/pull/9')
    expect(mod.listTicketsByStates(db, 'room-khác', ['blocked', 'pr_open'])).toEqual([])
  })
})

// HOI-25 slice 3 — DoD seam: to='done' phải đi qua Definition of Done —
// thiếu CẢ prMerged và pilotEvidence → throw fail-loud (chặn headless/claude -p
// tự done khi chưa có chứng cứ; incident: rogue session tự done HOI-25 khi
// slice 2 chưa land). Message kèm identifier ticket (ghi chú Captain duyệt).
describe('DoD seam — transitionTicket sang done cần PR merged hoặc pilot evidence', () => {
  const ticketAtPrOpen = (issueId, identifier) => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId, identifier })
    mod.transitionTicket(db, t.id, 'planning')
    mod.transitionTicket(db, t.id, 'building')
    mod.transitionTicket(db, t.id, 'review')
    mod.transitionTicket(db, t.id, 'pr_open', { prUrl: 'https://x/pr/dod', prState: 'open' })
    return t
  }

  it('thiếu cả prMerged và pilotEvidence → throw "DoD thiếu" kèm identifier, ticket giữ pr_open', () => {
    const t = ticketAtPrOpen('dod-1', 'DOD-1')
    expect(() => mod.transitionTicket(db, t.id, 'done'))
      .toThrow(`DoD thiếu: cần PR merged hoặc pilot evidence (ticket ${  t.id  }, DOD-1)`)
    expect(mod.getTicket(db, t.id).status).toBe('pr_open') // throw trước khi ghi
  })

  it('dod.prMerged=true → done (nhánh pollPrStates merged)', () => {
    const t = ticketAtPrOpen('dod-2', 'DOD-2')
    expect(mod.transitionTicket(db, t.id, 'done', { prState: 'merged', dod: { prMerged: true } }).status).toBe('done')
  })

  it('dod.pilotEvidence → done (nhánh captain dev pilot, evidence note)', () => {
    const t = ticketAtPrOpen('dod-3', 'DOD-3')
    expect(mod.transitionTicket(db, t.id, 'done', { dod: { pilotEvidence: 'dev pilot: room #orca tick thật ⚠️ đúng message' } }).status).toBe('done')
  })
})

// HOI-53 mục 2 — queue priority: rank thuần + ORDER BY rank rồi created_at
// (ticket cũ trước khi cùng bậc). KHÔNG đụng claim logic.
describe('HOI-53 mục 2 — queue priority', () => {
  it('ticketPriorityRank thuần: urgent(1)=0 < high(2)=1 < phần còn lại=2', () => {
    expect(mod.ticketPriorityRank(1)).toBe(0)
    expect(mod.ticketPriorityRank(2)).toBe(1)
    expect(mod.ticketPriorityRank(0)).toBe(2)
    expect(mod.ticketPriorityRank(3)).toBe(2)
    expect(mod.ticketPriorityRank(4)).toBe(2)
    expect(mod.ticketPriorityRank(null)).toBe(2)
    expect(mod.ticketPriorityRank(undefined)).toBe(2)
  })

  it('listQueuedUnclaimedTickets xếp urgent → high → rest, tie cùng bậc created_at cũ trước', () => {
    const base = Date.now() - 60_000
    // rest cũ (không priority) chèn đầu nhưng phải ra sau urgent/high
    const rest = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'pq-rest', identifier: 'PQ-REST', createdAt: base })
    const urgent = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'pq-urgent', identifier: 'PQ-URGENT', priority: 1, createdAt: base + 30_000 })
    const high = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'pq-high', identifier: 'PQ-HIGH', priority: 2, createdAt: base + 40_000 })
    const restNew = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'pq-rest2', identifier: 'PQ-REST2', createdAt: base + 50_000 })
    const ids = mod.listQueuedUnclaimedTickets(db, 'r1', { nowMs: Date.now() }).map((t) => t.id)
    expect(ids.indexOf(urgent.id)).toBeLessThan(ids.indexOf(high.id))
    expect(ids.indexOf(high.id)).toBeLessThan(ids.indexOf(rest.id))
    expect(ids.indexOf(rest.id)).toBeLessThan(ids.indexOf(restNew.id))
    expect(mod.getTicket(db, rest.id).priority).toBeNull()
    expect(mod.getTicket(db, urgent.id).priority).toBe(1)
  })
})

// HOI-55 slice D — done ticket mất lịch sử: migration v11 cột archived_at +
// archiveDoneTickets (xoá → archive) + default views lọc archived.
describe('migration v11 + archive — HOI-55 slice D', () => {
  function makeDone(db, identifier, updatedAgoMs) {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: `iss-${  identifier}`, identifier })
    db.prepare('UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?')
      .run('done', Date.now() - updatedAgoMs, t.id)
    return mod.getTicket(db, t.id)
  }

  it('cột archived_at INTEGER default 0; MAX(version) = 12', () => {
    const col = db.prepare("PRAGMA table_info('tickets')").all().find((c) => c.name === 'archived_at')
    expect(col, 'thiếu cột archived_at').toBeTruthy()
    expect(col.dflt_value).toBe('0')
    const v = db.prepare('SELECT MAX(version) v FROM schema_migrations').get().v
    expect(v).toBe(12)
  })

  it('archiveDoneTickets: done cũ hơn 24h → archived; done mới + active không đụng', () => {
    const old = makeDone(db, 'ARC-OLD', 25 * 60 * 60_000)
    const fresh = makeDone(db, 'ARC-NEW', 60_000)
    const active = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-arc-act', identifier: 'ARC-ACT' })
    const n = mod.archiveDoneTickets(db, 'r1', { nowMs: Date.now() })
    expect(n).toBe(1)
    expect(mod.getTicket(db, old.id).archivedAt).toBeGreaterThan(0)
    expect(mod.getTicket(db, fresh.id).archivedAt).toBe(0)
    expect(mod.getTicket(db, active.id).archivedAt).toBe(0)
    // chạy lần 2 — idempotent, không archive thêm
    expect(mod.archiveDoneTickets(db, 'r1', { nowMs: Date.now() })).toBe(0)
  })

  it('default views không thấy archived; listTicketsHistory({archived:true}) thấy đủ', () => {
    const states = mod.listTicketsByStates(db, 'r1', ['queued']).map((t) => t.identifier)
    expect(states).toContain('ARC-ACT')
    const hist = mod.listTicketsHistory(db, 'r1').map((t) => t.identifier)
    expect(hist).toContain('ARC-ACT')
    expect(hist).not.toContain('ARC-OLD') // default lọc archived — như mọi view mặc định
    const archived = mod.listTicketsHistory(db, 'r1', { archived: true }).map((t) => t.identifier)
    expect(archived).toContain('ARC-OLD')
    expect(archived).toContain('ARC-ACT')
  })
})

// HOI-57 seam 1 — cạnh blocked→done: CHỈ khi extra.dod.prMerged (pollPrStates
// nhánh blocked+merged truyền tự động). Terminal guard vẫn chặn mọi cặp khác.
describe('HOI-57 seam 1 — canTransition blocked→done (dod.prMerged)', () => {
  it('không extra / dod thiếu prMerged → false; dod.prMerged → true', () => {
    expect(mod.canTransition('blocked', 'done')).toBe(false)
    expect(mod.canTransition('blocked', 'done', {})).toBe(false)
    expect(mod.canTransition('blocked', 'done', { dod: { pilotEvidence: 'x' } })).toBe(false)
    expect(mod.canTransition('blocked', 'done', { dod: { prMerged: true } })).toBe(true)
  })

  it('done/blocked/canceled terminal khác vẫn chặn kể cả dod.prMerged', () => {
    expect(mod.canTransition('done', 'done', { dod: { prMerged: true } })).toBe(false)
    expect(mod.canTransition('blocked', 'building', { dod: { prMerged: true } })).toBe(false)
    expect(mod.canTransition('canceled', 'done', { dod: { prMerged: true } })).toBe(false)
  })

  it('transitionTicket blocked→done thiếu dod.prMerged → throw fail-loud, DB giữ blocked', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-s1-b', identifier: 'S1-B' })
    mod.transitionTicket(db, t.id, 'planning')
    mod.transitionTicket(db, t.id, 'building')
    mod.transitionTicket(db, t.id, 'blocked', { lastError: 'pr conflict' })
    expect(() => mod.transitionTicket(db, t.id, 'done')).toThrow(/chuyển cấm blocked → done/)
    expect(mod.getTicket(db, t.id).status).toBe('blocked')
    expect(() => mod.transitionTicket(db, t.id, 'done', { dod: { pilotEvidence: 'x' } })).toThrow(/chuyển cấm blocked → done/)
  })

  it('transitionTicket blocked→done với dod.prMerged → done', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-s1-ok', identifier: 'S1-OK' })
    mod.transitionTicket(db, t.id, 'planning')
    mod.transitionTicket(db, t.id, 'building')
    mod.transitionTicket(db, t.id, 'blocked', { lastError: 'x' })
    const out = mod.transitionTicket(db, t.id, 'done', { prState: 'merged', dod: { prMerged: true } })
    expect(out.status).toBe('done')
    expect(mod.getTicket(db, t.id).prState).toBe('merged')
  })
})

// HOI-57 (7)+(8) CEO 15/11 — fence attempts-blocked:
// (7) building→building chỉ +1 attempts khi lane trước THẤT BẠI THẬT (last_error
//     có); double-claim trùng dispatch_id chỉ touch updated_at, không +1.
// (8) claim idempotent: ticket building đang có worker live trong REG
//     (ended_at NULL + hired <24h) → claim bị chặn fail-loud, chỉ wake.
describe('HOI-57 (7) — building→building attempts chỉ +1 khi thất bại thật', () => {
  const toBuilding = (identifier, issueId, dispatchId) => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId, identifier })
    mod.transitionTicket(db, t.id, 'planning')
    mod.transitionTicket(db, t.id, 'building', { dispatchId })
    return t
  }

  it('queued→building lần đầu vẫn +1 (attempt 1 — giữ nguyên semantics)', () => {
    const t = toBuilding('F7-A', 'iss-f7-a', 'disp-a')
    expect(mod.getTicket(db, t.id).attempts).toBe(1)
  })

  it('building→building double-claim trùng dispatch_id → không +1, chỉ updated_at', () => {
    const t = toBuilding('F7-B', 'iss-f7-b', 'disp-b')
    db.prepare('UPDATE tickets SET updated_at = updated_at - 5000 WHERE id = ?').run(t.id) // lùi mốc để so sánh chắc (Date.now cùng ms)
    const before = mod.getTicket(db, t.id)
    const out = mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-b' })
    expect(out.attempts).toBe(1)
    expect(out.updatedAt).toBeGreaterThan(before.updatedAt)
  })

  it('building→building có last_error (lane trước thất bại thật) → +1 attempts', () => {
    const t = toBuilding('F7-C', 'iss-f7-c', 'disp-c')
    db.prepare('UPDATE tickets SET last_error = ? WHERE id = ?').run('CI đỏ', t.id)
    const out = mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-c2' })
    expect(out.attempts).toBe(2)
    expect(out.lastError).toBe('CI đỏ') // COALESCE giữ last_error cũ
  })

  it('building→building KHÔNG last_error, dispatch khác → không +1 (không phải fail thật)', () => {
    const t = toBuilding('F7-D', 'iss-f7-d', 'disp-d')
    const out = mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-d2' })
    expect(out.attempts).toBe(1)
  })

  it('cap vẫn chặn khi +1 thật vượt cap: attempts 2 + last_error → throw', () => {
    const t = toBuilding('F7-E', 'iss-f7-e', 'disp-e')
    db.prepare("UPDATE tickets SET last_error = 'fail 1', attempts = 2 WHERE id = ?").run(t.id)
    expect(() => mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-e2', lastError: 'fail 2' }))
      .toThrow(/attempts cap/)
  })

  it('cap không chặn double-claim trùng (chỉ touch updated_at) dù attempts đã ở cap', () => {
    const t = toBuilding('F7-F', 'iss-f7-f', 'disp-f')
    db.prepare('UPDATE tickets SET attempts = 2 WHERE id = ?').run(t.id)
    const out = mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-f' })
    expect(out.attempts).toBe(2)
    expect(out.status).toBe('building')
  })
})

describe('HOI-57 (8) — claim idempotent: worker live giữ ticket building', () => {
  const regWorker = (dispatch, { endedAt = 0, hiredAt = Date.now() - 60_000 } = {}) => {
    mod.upsertWorker(db, { pane: `pane-${  dispatch}`, name: 'weaver-x', room: 'r1', provider: 'claude', dispatch, hired_at: hiredAt })
    if (endedAt) {db.prepare('UPDATE workers SET ended_at = ? WHERE pane = ?').run(endedAt, `pane-${dispatch}`)}
  }
  const toBuilding = (identifier, issueId, dispatchId) => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId, identifier })
    mod.transitionTicket(db, t.id, 'planning')
    mod.transitionTicket(db, t.id, 'building', { dispatchId })
    return t
  }

  it('ticket building có worker live (ended_at NULL, hired <24h) → claim throw fail-loud, state + attempts giữ', () => {
    regWorker('disp-g1')
    const t = toBuilding('F8-A', 'iss-f8-a', 'disp-g1')
    expect(() => mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-g1' }))
      .toThrow(/claim idempotent/)
    const after = mod.getTicket(db, t.id)
    expect(after.status).toBe('building')
    expect(after.attempts).toBe(1)
  })

  it('worker đã ended → claim lại cho phép (retry thật)', () => {
    regWorker('disp-g2', { endedAt: Date.now() - 30_000 })
    const t = toBuilding('F8-B', 'iss-f8-b', 'disp-g2')
    expect(() => mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-g2' })).not.toThrow()
  })

  it('worker hired quá 24h (row stale) → claim lại cho phép', () => {
    regWorker('disp-g3', { hiredAt: Date.now() - 25 * 60 * 60_000 })
    const t = toBuilding('F8-C', 'iss-f8-c', 'disp-g3')
    expect(() => mod.transitionTicket(db, t.id, 'building', { dispatchId: 'disp-g3' })).not.toThrow()
  })

  it('ticket KHÔNG building (queued claim lần đầu) → không đụng gate (8)', () => {
    regWorker('disp-g4')
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-f8-d', identifier: 'F8-D' })
    // queued → planning vẫn đi bình thường (gate 8 chỉ phủ ticket building)
    expect(() => mod.transitionTicket(db, t.id, 'planning')).not.toThrow()
  })
})

// HOI-58 — registration pane khoá theo room GỐC: select worktree/adopt không
// được re-register pane sang room khác khi row live (<24h); upsert captain row
// guard flip; row ma (2 row captain cùng pane lệch room) dọn giữ row cũ nhất.
const H24 = 24 * 60 * 60_000

describe('HOI-58 — guardPaneRoomFlip: registration pane khoá room gốc', () => {
  const reg = (pane, room, { endedAt = 0, hiredAt = Date.now() - 60_000, name = 'captain' } = {}) => {
    mod.upsertWorker(db, { pane, name, room, hired_at: hiredAt })
    if (endedAt) {db.prepare('UPDATE workers SET ended_at = ? WHERE pane = ?').run(endedAt, pane)}
  }

  it('pane live trực #orca → adopt sang #wakii-site bị chặn, trả room gốc', () => {
    reg('term_cap1', 'orca')
    const g = mod.guardPaneRoomFlip(db, 'term_cap1', 'wakii-site')
    expect(g.ok).toBe(false)
    expect(g.currentRoom).toBe('orca')
  })

  it('cùng room → ok (re-register vô hại)', () => {
    reg('term_cap2', 'orca')
    expect(mod.guardPaneRoomFlip(db, 'term_cap2', 'orca').ok).toBe(true)
  })

  it('row đã ended / hired quá 24h → ok (row chết không khoá room)', () => {
    reg('term_cap3', 'orca', { endedAt: Date.now() - 30_000 })
    reg('term_cap4', 'orca', { hiredAt: Date.now() - 25 * H24 })
    expect(mod.guardPaneRoomFlip(db, 'term_cap3', 'wakii-site').ok).toBe(true)
    expect(mod.guardPaneRoomFlip(db, 'term_cap4', 'wakii-site').ok).toBe(true)
  })

  it('pane không có row → ok', () => {
    expect(mod.guardPaneRoomFlip(db, 'term_không-có', 'orca').ok).toBe(true)
  })
})

describe('HOI-58 — upsertCaptainRow: flip room bị chặn + dọn row ma cùng pane', () => {
  const seedOld = (pane, room, hiredAgoMs = 60_000) => {
    mod.upsertWorker(db, { pane, name: 'captain', room, hired_at: Date.now() - hiredAgoMs })
    return mod.getWorkerRow(db, pane)
  }

  it('pane live #orca → upsert captain #wakii-site KHÔNG flip, row giữ room gốc', () => {
    const row = seedOld('term_r1', 'orca')
    const out = mod.upsertCaptainRow(db, 'term_r1', 'wakii-site', '/wt/site')
    expect(out.ok).toBe(false)
    expect(out.currentRoom).toBe('orca')
    const after = mod.getWorkerRow(db, 'term_r1')
    expect(after.room).toBe('orca')
    expect(after.hired_at).toBe(row.hired_at) // không đụng hired_at gốc
  })

  it('pane chưa có row / row đã ended → upsert room mới thành công', () => {
    expect(mod.upsertCaptainRow(db, 'term_r2', 'orca', '/wt/orca').ok).toBe(true)
    expect(mod.getWorkerRow(db, 'term_r2').room).toBe('orca')
    db.prepare('UPDATE workers SET ended_at = ? WHERE pane = ?').run(Date.now() - 60_000, 'term_r2')
    expect(mod.upsertCaptainRow(db, 'term_r2', 'wakii-site', '/wt/site').ok).toBe(true)
    expect(mod.getWorkerRow(db, 'term_r2').room).toBe('wakii-site')
  })

  it('upsert cùng room → cập nhật hired_at + worktree, xoá ended_at (respawn same pane)', () => {
    seedOld('term_r3', 'orca', 60_000)
    db.prepare('UPDATE workers SET ended_at = ? WHERE pane = ?').run(Date.now() - 30_000, 'term_r3')
    const out = mod.upsertCaptainRow(db, 'term_r3', 'orca', '/wt/orca-mới')
    expect(out.ok).toBe(true)
    const after = mod.getWorkerRow(db, 'term_r3')
    expect(after.room).toBe('orca')
    expect(after.worktree).toBe('/wt/orca-mới')
    expect(after.ended_at ?? 0).toBe(0)
  })

  it('upsert room mới khi row stale quá 24h → flip cho phép (row cũ là ma)', () => {
    seedOld('term_r4', 'orca', 25 * H24)
    expect(mod.upsertCaptainRow(db, 'term_r4', 'wakii-site', '/wt/site').ok).toBe(true)
    expect(mod.getWorkerRow(db, 'term_r4').room).toBe('wakii-site')
  })
})

describe('HOI-58 — cleanupGhostCaptainRows: 2 row captain cùng pane giữ row room gốc', () => {
  it('pane có 2 row live lệch room → end row hired MỚI hơn, giữ row cũ (room gốc)', () => {
    // row ma tái hiện bug: captain #orca (row cũ) + captain #wakii-site (row mới,
    // pane-key lệch — short handle vs full UUID CÙNG pane, prefix-match nhau)
    mod.upsertWorker(db, { pane: 'term_abc123', name: 'captain', room: 'orca', hired_at: Date.now() - 3 * 60 * 60_000 })
    mod.upsertWorker(db, { pane: 'term_abc123-def456-uuid-full', name: 'captain', room: 'wakii-site', hired_at: Date.now() - 60_000 })
    const n = mod.cleanupGhostCaptainRows(db)
    expect(n).toBe(1)
    const kept = db.prepare("SELECT room, ended_at FROM workers WHERE pane = 'term_abc123'").get()
    const ghost = db.prepare("SELECT room, ended_at FROM workers WHERE pane = 'term_abc123-def456-uuid-full'").get()
    expect(kept.room).toBe('orca')
    expect(kept.ended_at ?? 0).toBe(0)
    expect(ghost.room).toBe('wakii-site')
    expect(ghost.ended_at).toBeGreaterThan(0)
  })

  it('mỗi pane 1 row / row worker (không captain) → không đụng', () => {
    mod.upsertWorker(db, { pane: 'term_ok1', name: 'captain', room: 'orca', hired_at: Date.now() - 60_000 })
    mod.upsertWorker(db, { pane: 'term_w1', name: 'weaver-2', room: 'orca', hired_at: Date.now() - 60_000 })
    const n = mod.cleanupGhostCaptainRows(db)
    expect(n).toBe(0)
    expect(db.prepare("SELECT COUNT(*) c FROM workers WHERE name = 'captain' AND ended_at IS NULL").get().c).toBeGreaterThanOrEqual(1)
  })

  it('2 row captain cùng pane (key prefix lệch) cùng room → giữ row cũ nhất, end row mới', () => {
    mod.upsertWorker(db, { pane: 'term_d1', name: 'captain', room: 'orca', hired_at: Date.now() - 2 * 60 * 60_000 })
    mod.upsertWorker(db, { pane: 'term_d1-uuid-full', name: 'captain', room: 'orca', hired_at: Date.now() - 60_000 })
    expect(mod.cleanupGhostCaptainRows(db)).toBe(1)
    expect(db.prepare("SELECT ended_at FROM workers WHERE pane = 'term_d1'").get().ended_at ?? 0).toBe(0)
    expect(db.prepare("SELECT ended_at FROM workers WHERE pane = 'term_d1-uuid-full'").get().ended_at).toBeGreaterThan(0)
  })

  it('2 captain PANE THẬT KHÁC nhau cùng room (không prefix-match) → không end (lane conflict là việc watchdog)', () => {
    mod.upsertWorker(db, { pane: 'term_x1', name: 'captain', room: 'orca', hired_at: Date.now() - 2 * 60 * 60_000 })
    mod.upsertWorker(db, { pane: 'term_y9', name: 'captain', room: 'orca', hired_at: Date.now() - 60_000 })
    expect(mod.cleanupGhostCaptainRows(db)).toBe(0)
    // chỉ 2 pane của test này vẫn live (DB dùng chung với describe trước — đếm theo pane-key)
    for (const p of ['term_x1', 'term_y9']) {
      expect(db.prepare('SELECT ended_at FROM workers WHERE pane = ?').get(p).ended_at ?? 0).toBe(0)
    }
  })
})

describe('HOI-58 — releaseCaptainRows: release 🔓 end row captain (lối thoát của guard flip)', () => {
  it('release room → chỉ row captain LIVE của room đó bị end; adopt pane sang room khác giờ ok', () => {
    mod.upsertWorker(db, { pane: 'term_r1', name: 'captain', room: 'orca', hired_at: Date.now() - 60_000 })
    mod.upsertWorker(db, { pane: 'term_r1-w', name: 'weaver-2', room: 'orca', hired_at: Date.now() - 60_000 })
    mod.upsertWorker(db, { pane: 'term_r2', name: 'captain', room: 'general', hired_at: Date.now() - 60_000 })
    const n = mod.releaseCaptainRows(db, 'orca')
    // DB dùng chung với describe trước — đã có captain #orca live sẵn, chỉ assert ≥1
    expect(n).toBeGreaterThanOrEqual(1)
    expect(db.prepare('SELECT ended_at FROM workers WHERE pane = ?').get('term_r1').ended_at).toBeGreaterThan(0)
    // row worker cùng room KHÔNG đụng; row captain room khác KHÔNG đụng
    expect(db.prepare('SELECT ended_at FROM workers WHERE pane = ?').get('term_r1-w').ended_at ?? 0).toBe(0)
    expect(db.prepare('SELECT ended_at FROM workers WHERE pane = ?').get('term_r2').ended_at ?? 0).toBe(0)
    // guard giờ cho phép adopt cùng pane sang room khác
    expect(mod.guardPaneRoomFlip(db, 'term_r1', 'wakii-site').ok).toBe(true)
  })

  it('room không có captain live → trả 0, không nổ', () => {
    expect(mod.releaseCaptainRows(db, 'room-trống')).toBe(0)
  })
})
