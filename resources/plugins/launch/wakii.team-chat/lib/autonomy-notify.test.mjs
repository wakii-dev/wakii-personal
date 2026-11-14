// HOI-21 mục 8: ticket blocked/pr_open → notification hệ thống nhắc CEO.
// Module thuần DI (pattern autonomy-poll.test.mjs) — KHÔNG mạng, KHÔNG DB thật.
// Hành vi: dedupe kv 1 lần/ticket/state (không spam), room enabled lọc TRƯỚC
// khi quét (tắt autonomy = im), show throw không giết tick + KHÔNG retry.
import { describe, expect, it } from 'vitest'
import { createTicketNotifier, ticketNotifKey, ticketNotifPayload } from './autonomy-notify.mjs'

function makeHarness({ settings = {}, tickets = [], claimState = new Set(), notifyThrows = false } = {}) {
  const calls = { settingsReads: [], scans: [], claims: [], shown: [], logs: [] }
  const harness = {
    calls,
    claimState,
    notifier: createTicketNotifier({
      readSettings: async (room) => {
        calls.settingsReads.push(room)
        return settings[room] ?? null
      },
      listTicketsByState: async (room, states) => {
        calls.scans.push({ room, states })
        return tickets.filter((t) => t.room === room && states.includes(t.status))
      },
      claimNotified: async (ticketId, state) => {
        calls.claims.push(ticketId + ':' + state)
        const key = ticketId + ':' + state
        if (claimState.has(key)) return false
        claimState.add(key)
        return true
      },
      notify: async (n) => {
        if (notifyThrows) throw new Error('notification host chết')
        calls.shown.push(n)
      },
      log: (m) => calls.logs.push(m),
    }),
  }
  return harness
}

describe('HOI-21 mục 8 — createTicketNotifier', () => {
  it('ticket blocked → show đúng 1 lần; tick 2 claim lại → 0 show thêm (dedupe 1 lần/ticket/state)', async () => {
    const h = makeHarness({
      settings: { r1: { enabled: true } },
      tickets: [{ id: 't-1', room: 'r1', identifier: 'WAK-9', title: 'Việc một', status: 'blocked' }],
    })
    const first = await h.notifier.notifyTick(['r1'])
    expect(first.shown).toBe(1)
    expect(h.calls.shown).toHaveLength(1)
    const second = await h.notifier.notifyTick(['r1'])
    expect(second.shown).toBe(0)
    expect(h.calls.shown).toHaveLength(1) // KHÔNG spam — claim giữ nguyên qua tick
  })

  it('nội dung notification chứa identifier + status (title) và title ticket + room (body)', async () => {
    const payload = ticketNotifPayload({
      id: 't-1', room: 'orca', identifier: 'WAK-9', title: 'Sửa login', status: 'blocked',
    })
    expect(payload.title).toContain('WAK-9')
    expect(payload.title).toContain('BLOCKED')
    expect(payload.body).toContain('Sửa login')
    expect(payload.body).toContain('room #orca')
  })

  it('room autonomy disabled/null → KHÔNG quét tickets, 0 notification (lọc enabled trước khi scan)', async () => {
    const h = makeHarness({
      settings: { rOff: { enabled: false }, rNull: null },
      tickets: [{ id: 't-2', room: 'rOff', identifier: 'WAK-10', title: 'x', status: 'pr_open' }],
    })
    const out = await h.notifier.notifyTick(['rOff', 'rNull'])
    expect(out.shown).toBe(0)
    expect(h.calls.scans).toHaveLength(0) // disabled → không đụng bảng tickets
    expect(h.calls.shown).toHaveLength(0)
  })

  it('notify throw → tick không chết, claim GIỮ — tick kế KHÔNG show lại (không retry spam)', async () => {
    const h = makeHarness({
      settings: { r1: { enabled: true } },
      tickets: [{ id: 't-3', room: 'r1', identifier: 'WAK-11', title: 'y', status: 'blocked' }],
      notifyThrows: true,
    })
    const first = await h.notifier.notifyTick(['r1'])
    expect(first.shown).toBe(0) // show fail nhưng claim đã mất
    expect(h.calls.logs.join('\n')).toContain('WAK-11')
    h.calls.shown.length = 0
    // host sống lại — vẫn KHÔNG show nữa (claim giữ nguyên là đúng spec)
    const second = await h.notifier.notifyTick(['r1'])
    expect(second.shown).toBe(0)
    expect(h.calls.shown).toHaveLength(0)
  })

  it('pr_open body kèm pr_url; blocked không kèm', () => {
    const pr = ticketNotifPayload({ id: 't', room: 'r', identifier: 'WAK-1', title: 'a', status: 'pr_open', prUrl: 'https://github.com/x/y/pull/1' })
    expect(pr.body).toContain('https://github.com/x/y/pull/1')
    const bl = ticketNotifPayload({ id: 't', room: 'r', identifier: 'WAK-2', title: 'b', status: 'blocked' })
    expect(bl.body).not.toContain('http')
  })

  it('title ticket quá dài → truncate 80 ký tự trong body', () => {
    const long = 'x'.repeat(200)
    const payload = ticketNotifPayload({ id: 't', room: 'r', identifier: 'WAK-3', title: long, status: 'blocked' })
    expect(payload.body).not.toContain('x'.repeat(81))
    expect(payload.body.length).toBeLessThan(120)
  })

  it('lỗi 1 room (readSettings throw) không giết room khác', async () => {
    const h = makeHarness({
      settings: { rOk: { enabled: true } },
      tickets: [{ id: 't-4', room: 'rOk', identifier: 'WAK-12', title: 'z', status: 'blocked' }],
    })
    h.notifier = createTicketNotifier({
      readSettings: async (room) => {
        if (room === 'rBoom') throw new Error('settings hỏng')
        return { enabled: true }
      },
      listTicketsByState: async (room, states) => (room === 'rOk' ? [{ id: 't-4', room, identifier: 'WAK-12', title: 'z', status: 'blocked' }].filter((t) => states.includes(t.status)) : []),
      claimNotified: async () => {
        if (!h.claimState.has('c')) { h.claimState.add('c'); return true }
        return false
      },
      notify: async (n) => h.calls.shown.push(n),
      log: (m) => h.calls.logs.push(m),
    })
    const out = await h.notifier.notifyTick(['rBoom', 'rOk'])
    expect(out.shown).toBe(1)
    expect(h.calls.logs.join('\n')).toContain('rBoom')
  })

  it('key kv đúng format autonomy.notif.<ticketId>.<state>', () => {
    expect(ticketNotifKey('t-9', 'blocked')).toBe('autonomy.notif.t-9.blocked')
  })
})
