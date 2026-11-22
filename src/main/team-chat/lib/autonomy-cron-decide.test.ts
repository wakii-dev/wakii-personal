// Autonomy v2 — RED-first tests: SLICE 1 pickTicket rank theo ticketPriorityRank
// (HOI-53) + SLICE 3 decideTick blockedBy (thuần, KHÔNG network — DAG nạp tại
// caller, spec /tmp/spec-autonomy-v2-impl.md).
import { describe, expect, it } from 'vitest'
import { decideTick, pickTicket } from './autonomy-cron-decide.mjs'

const SETTINGS = { enabled: true, taskSource: { projectId: 'proj-1' } }
const t = (id: string, status: string, priority: number | null = null, created_at = 1) => ({
  id,
  status,
  priority,
  created_at,
  attempts: 0,
  dispatch_id: ''
})

describe('Autonomy v2 SLICE 1 — pickTicket rank theo ticketPriorityRank', () => {
  it('priority urgent(1) trước high(2) trước còn lại — trong cùng status queued', () => {
    const eligible = [t('a', 'queued', 2, 1), t('b', 'queued', 1, 2), t('c', 'queued', null, 3)]
    expect(pickTicket(eligible)?.id).toBe('b')
    expect(pickTicket([t('a', 'queued', 2, 1), t('c', 'queued', null, 3)])?.id).toBe('a')
  })

  it('cùng bậc priority → status TICKET_PRIORITY (queued trước building)', () => {
    const eligible = [t('slow', 'building', 1, 1), t('fast', 'queued', 1, 2)]
    expect(pickTicket(eligible)?.id).toBe('fast')
  })

  it('cùng rank + cùng status → created_at cũ trước', () => {
    const eligible = [t('moi', 'queued', null, 20), t('cu', 'queued', null, 10)]
    expect(pickTicket(eligible)?.id).toBe('cu')
  })

  it('priority thiếu/null vào bậc "còn lại" — không crash', () => {
    expect(pickTicket([t('a', 'queued'), t('b', 'queued', 1)])?.id).toBe('b')
  })
})

describe('Autonomy v2 SLICE 3 — decideTick blockedBy (thuần, DAG nạp tại caller)', () => {
  it('ticket bị blocker active → skip, claim ticket unblocked dù thấp priority hơn', () => {
    const d = decideTick({
      settings: SETTINGS,
      tickets: [t('blocked1', 'queued', 1), t('free', 'queued', null)],
      blockedBy: { blocked1: ['HOI-70'] }
    })
    expect(d.action).toBe('spawn')
    expect(d.ticket?.id).toBe('free')
  })

  it('mọi eligible bị chặn → idle GIỮ emptyCount (không đếm vòng trống → không disband oan)', () => {
    const d = decideTick({
      settings: SETTINGS,
      tickets: [t('blocked1', 'queued', 1)],
      emptyCount: 1,
      blockedBy: { blocked1: ['HOI-70'] }
    })
    expect(d.action).toBe('idle')
    expect(d.emptyCount).toBe(1)
  })

  it('không truyền blockedBy → hành vi cũ nguyên vẹn (spawn theo status/created_at)', () => {
    const d = decideTick({ settings: SETTINGS, tickets: [t('a', 'queued', null, 5)] })
    expect(d.action).toBe('spawn')
    expect(d.ticket?.id).toBe('a')
  })

  it('blocker mảng rỗng / ticket không có trong map → không chặn', () => {
    const d = decideTick({
      settings: SETTINGS,
      tickets: [t('a', 'queued', null, 5)],
      blockedBy: { a: [], b: ['HOI-70'] }
    })
    expect(d.action).toBe('spawn')
    expect(d.ticket?.id).toBe('a')
  })
})
