// Tier 3 headless cron loop (CEO duyệt 14/11): logic quyết định mỗi tick cron —
// module thuần DI (pattern autonomy-notify.test.mjs), KHÔNG DB thật, KHÔNG
// process. Bash bin autonomy-cron-run.sh gọi module này qua node để quyết:
// off (tự xóa cron) · scope-empty (thoát 0) · spawn 1 ticket · idle (đếm vòng
// trống) · disband (≥3 vòng trống → tự xóa cron + post 🏖).
import { describe, expect, it } from 'vitest'
import { decideTick, eligibleTickets, TICKET_PRIORITY } from './autonomy-cron-decide.mjs'

const S = (over = {}) => ({
  enabled: true,
  taskSource: { kind: 'linear', projectId: 'proj', stateIds: ['Todo'], ...over },
  maxConcurrent: 2,
})

const T = (over = {}) => ({ id: 't1', room: 'orca', identifier: 'HOI-20', status: 'queued', attempts: 0, created_at: 1, ...over })

describe('Tier 3 — guard settings', () => {
  it('enabled=false → off (script tự xóa cron, thoát 0 work)', () => {
    expect(decideTick({ settings: { enabled: false }, tickets: [T()], emptyCount: 0 }).action).toBe('off')
  })
  it('settings thiếu/null → off', () => {
    expect(decideTick({ settings: null, tickets: [], emptyCount: 0 }).action).toBe('off')
    expect(decideTick({ tickets: [], emptyCount: 0 }).action).toBe('off')
  })
  it('enabled=true scope rỗng (projectId + stateIds trống) → scope-empty (thoát, giữ cron)', () => {
    const r = decideTick({ settings: S({ projectId: '', stateIds: [] }), tickets: [T()], emptyCount: 0 })
    expect(r.action).toBe('scope-empty')
  })
  it('taskSource thiếu hẳn → scope-empty', () => {
    const r = decideTick({ settings: { enabled: true, taskSource: {} }, tickets: [], emptyCount: 0 })
    expect(r.action).toBe('scope-empty')
  })
})

describe('Tier 3 — eligible + attempts cap 2', () => {
  it('ticket queued attempts 0 → spawn đúng ticket đó', () => {
    const r = decideTick({ settings: S(), tickets: [T()], emptyCount: 0 })
    expect(r.action).toBe('spawn')
    expect(r.ticket.id).toBe('t1')
  })
  it('attempts >= 2 → không spawn, vào blockedIds (script đánh dấu blocked)', () => {
    const r = decideTick({ settings: S(), tickets: [T({ attempts: 2 })], emptyCount: 0 })
    expect(r.action).not.toBe('spawn')
    expect(r.blockedIds).toEqual(['t1'])
  })
  it('1 ticket cap + 1 eligible → spawn eligible, cap vào blockedIds', () => {
    const r = decideTick({ settings: S(), tickets: [T({ id: 'a', attempts: 2 }), T({ id: 'b' })], emptyCount: 0 })
    expect(r.action).toBe('spawn')
    expect(r.ticket.id).toBe('b')
    expect(r.blockedIds).toEqual(['a'])
  })
  it('ticket terminal (done/blocked) không eligible', () => {
    const e = eligibleTickets([T({ status: 'done' }), T({ status: 'blocked', attempts: 2 })])
    expect(e.eligible).toEqual([])
  })
})

describe('Tier 3 — pick cao nhất', () => {
  it('queued ưu tiên trước building (việc mới trước resume)', () => {
    const r = decideTick({ settings: S(), tickets: [T({ id: 'old', status: 'building', attempts: 1, created_at: 0 }), T({ id: 'new' })], emptyCount: 0 })
    expect(r.ticket.id).toBe('new')
  })
  it('cùng status → created_at nhỏ hơn (cũ) trước', () => {
    const r = decideTick({ settings: S(), tickets: [T({ id: 'moi', created_at: 2 }), T({ id: 'cu', created_at: 1 })], emptyCount: 0 })
    expect(r.ticket.id).toBe('cu')
  })
  it('TICKET_PRIORITY: queued → building → planning → review', () => {
    expect(TICKET_PRIORITY).toEqual(['queued', 'building', 'planning', 'review'])
  })
})

describe('Tier 3 — vòng trống + disband', () => {
  it('không ticket cần làm → idle, emptyCount +1', () => {
    const r = decideTick({ settings: S(), tickets: [], emptyCount: 0 })
    expect(r.action).toBe('idle')
    expect(r.emptyCount).toBe(1)
  })
  it('ticket toàn terminal → vẫn là vòng trống', () => {
    const r = decideTick({ settings: S(), tickets: [T({ status: 'done' })], emptyCount: 1 })
    expect(r.action).toBe('idle')
    expect(r.emptyCount).toBe(2)
  })
  it('emptyCount 2 → disband (≥3 vòng trống → tự xóa cron + post 🏖)', () => {
    const r = decideTick({ settings: S(), tickets: [], emptyCount: 2 })
    expect(r.action).toBe('disband')
    expect(r.emptyCount).toBe(3)
  })
  it('spawn reset vòng trống về 0', () => {
    const r = decideTick({ settings: S(), tickets: [T()], emptyCount: 2 })
    expect(r.action).toBe('spawn')
    expect(r.emptyCount).toBe(0)
  })
  it('maxEmpty config được tôn trọng', () => {
    const r = decideTick({ settings: S(), tickets: [], emptyCount: 0, maxEmpty: 1 })
    expect(r.action).toBe('disband')
  })
})

// HOI-34 seam-guard: chặn spawn headless khi captain pane sống (rule 3).
// Case này MOCK captain_live ở lớp decideTick (param captainLive thuần, KHÔNG
// đụng `orca terminal list` thật) — các case spawn cũ phía trên mặc định
// captainLive=false nên vẫn chạy không phụ thuộc terminal thật.
describe('HOI-34 — guard captain sống / ticket có claim', () => {
  it('captainLive=true + có eligible → idle, KHÔNG spawn, emptyCount giữ nguyên', () => {
    const r = decideTick({ settings: S(), tickets: [T()], emptyCount: 2, captainLive: true })
    expect(r.action).toBe('idle')
    expect(r.emptyCount).toBe(2)
    expect(r.captainLive).toBe(true)
  })
  it('captainLive=true + 1 cap + 1 eligible → vẫn idle, cap vào blockedIds', () => {
    const r = decideTick({ settings: S(), tickets: [T({ id: 'a', attempts: 2 }), T({ id: 'b' })], emptyCount: 1, captainLive: true })
    expect(r.action).toBe('idle')
    expect(r.blockedIds).toEqual(['a'])
    expect(r.emptyCount).toBe(1)
  })
  it('ticket có dispatch_id (đã claim) → không eligible (bin SQL lọc trước, đây là lớp thuần)', () => {
    const e = eligibleTickets([T({ dispatch_id: 'captain-inline' }), T({ dispatch_id: null })])
    expect(e.eligible.map((t) => t.id)).toEqual(['t1'])
  })
})
