/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// Slice 2 AUTONOMY (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 4): poll loop trong tick có sẵn — throttle 7', dedupe qua tickets, wake
// captain khi issue mới. Test mock toàn bộ seams (settings/fetch/enqueue/wake)
// — KHÔNG gọi mạng thật, KHÔNG đụng DB thật.
import { describe, expect, it } from 'vitest'
import { createAutonomyPoll } from './autonomy-poll.mjs'
import { filterLinearIssues } from './task-source/linear.mjs'

// Linear list JSON tĩnh (shape thật của `orca linear list --json`).
const STATIC_LINEAR_JSON = {
  ok: true,
  result: {
    issues: [
      {
        id: 'i-1', identifier: 'WAK-101', title: 'Issue một',
        updatedAt: '2026-11-13T10:00:00.000Z',
        state: { id: 'st-todo', name: 'Todo', type: 'unstarted' },
        project: { id: 'proj-a', name: 'A' },
      },
      {
        id: 'i-2', identifier: 'WAK-102', title: 'Issue hai',
        updatedAt: '2026-11-13T11:00:00.000Z',
        state: { id: 'st-started', name: 'Started', type: 'started' },
        project: { id: 'proj-a', name: 'A' },
      },
      {
        id: 'i-3', identifier: 'WAK-103', title: 'Ngoài project',
        updatedAt: '2026-11-13T12:00:00.000Z',
        state: { id: 'st-todo', name: 'Todo', type: 'unstarted' },
        project: { id: 'proj-b', name: 'B' },
      },
    ],
  },
}

function makeHarness({ nowMs = 1_700_000_000_000, pollIntervalMs = 7 * 60_000, intervalFor, settingsByRoom, observe, listActive, listQueuedUnclaimed, claimRewake, countActive, fetchIssues, onIngest } = {}) {
  let t = nowMs
  const calls = { fetch: 0, wake: [], wakeTickets: [], writes: {}, enqueued: [], logs: [], onIngest: [] }
  const ticketsByKey = new Map() // provider|issueId → ticket (dedupe như UNIQUE index)
  const settings = settingsByRoom || {
    orca: {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo', 'Todo'] },
      maxConcurrent: 1,
      lastSeenIssueAt: null,
    },
  }
  const poll = createAutonomyPoll({
    readSettings: async (room) => settings[room] || { enabled: false },
    fetchIssues: fetchIssues || (async ({ taskSource, updatedSince }) => {
      calls.fetch++
      return filterLinearIssues(STATIC_LINEAR_JSON.result.issues, {
        projectId: taskSource.projectId, stateIds: taskSource.stateIds, updatedSince,
      })
    }),
    enqueue: async ({ room, provider, issue }) => {
      const key = `${provider  }|${  issue.issueId}`
      if (ticketsByKey.has(key)) {return null}
      const ticket = { id: `tk-${  issue.issueId}`, room, provider, issueId: issue.issueId, status: 'queued' }
      ticketsByKey.set(key, ticket)
      calls.enqueued.push(ticket)
      return ticket
    },
    countActive: countActive || (async () => 0),
    writeSettings: async (room, s) => { settings[room] = s; calls.writes[room] = s },
    wake: async (room, tickets) => { calls.wake.push(room); calls.wakeTickets.push(tickets) },
    onIngest: onIngest || (async (room) => { calls.onIngest.push(room) }),
    observe,
    intervalFor,
    listActive,
    listQueuedUnclaimed,
    claimRewake,
    now: () => t,
    pollIntervalMs,
    log: (m) => calls.logs.push(m),
  })
  return {
    poll, settings, calls, ticketsByKey,
    advance: (ms) => { t += ms },
  }
}

describe('autonomy poll — enabled=false', () => {
  it('tick với enabled=false → 0 fetch, 0 enqueue, 0 wake', async () => {
    const h = makeHarness({ settingsByRoom: { orca: { enabled: false } } })
    const r = await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(0)
    expect(h.calls.enqueued).toHaveLength(0)
    expect(h.calls.wake).toHaveLength(0)
    expect(r.fetched).toBe(0)
  })

  it('room không có settings → inert (không fetch)', async () => {
    const h = makeHarness({ settingsByRoom: {} })
    await h.poll.pollTick(['general', 'orca'])
    expect(h.calls.fetch).toBe(0)
  })

  it('enabled nhưng thiếu projectId hoặc stateIds → không fetch', async () => {
    const h = makeHarness({ settingsByRoom: {
      orca: { enabled: true, taskSource: { kind: 'linear', projectId: '', stateIds: [] } },
    } })
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(0)
  })
})

describe('autonomy poll — dedupe + enqueue', () => {
  it('3 tick liên tiếp cùng issue → đúng 1 ticket (dedupe qua unique)', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca'])
    h.advance(10 * 60_000)
    await h.poll.pollTick(['orca'])
    h.advance(10 * 60_000)
    await h.poll.pollTick(['orca'])
    // i-1 (Todo) khớp whitelist + project A; i-2 Started không khớp stateIds.
    expect(h.calls.enqueued).toHaveLength(1)
    expect(h.calls.enqueued[0].issueId).toBe('i-1')
    expect(h.ticketsByKey.size).toBe(1)
  })

  it('issue ngoài stateIds whitelist → 0 ticket', async () => {
    const h = makeHarness({ settingsByRoom: {
      orca: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['Blocked'] },
        maxConcurrent: 1, lastSeenIssueAt: null,
      },
    } })
    await h.poll.pollTick(['orca'])
    expect(h.calls.enqueued).toHaveLength(0)
  })

  it('enqueue nhận provider theo taskSource.kind (seam provider-agnostic)', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca'])
    expect(h.calls.enqueued[0].provider).toBe('linear')
  })

  it('2 issue mới cùng tick → wake đúng 1 lần cho room', async () => {
    const h = makeHarness({ settingsByRoom: {
      orca: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo', 'st-started'] },
        maxConcurrent: 2, lastSeenIssueAt: null,
      },
    } })
    await h.poll.pollTick(['orca'])
    expect(h.calls.enqueued).toHaveLength(2)
    expect(h.calls.wake).toEqual(['orca'])
  })

  // Fix ngâm queue (CEO directive 15/11): ingest INSERT lần đầu → tick cron NGAY
  // cho room (debounce — 1 lần/batch, không per-ticket) thay vì đợi nhịp 7'.
  it('2 issue mới cùng tick → onIngest đúng 1 lần cho room (debounce batch)', async () => {
    const h = makeHarness({ settingsByRoom: {
      orca: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo', 'st-started'] },
        maxConcurrent: 2, lastSeenIssueAt: null,
      },
    } })
    await h.poll.pollTick(['orca'])
    expect(h.calls.enqueued).toHaveLength(2)
    expect(h.calls.onIngest).toEqual(['orca'])
  })

  it('tick fetch thật nhưng 0 ticket mới → onIngest KHÔNG gọi', async () => {
    const h = makeHarness({ settingsByRoom: {
      orca: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo', 'st-started'] },
        maxConcurrent: 2,
        lastSeenIssueAt: '2026-11-13T23:59:59.000Z', // sau mọi issue fixture → 0 mới
      },
    } })
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(1)
    expect(h.calls.onIngest).toEqual([])
  })

  it('lastSeenIssueAt chỉ tiến — tick sau fetch từ mốc mới', async () => {
    const h = makeHarness({ settingsByRoom: {
      orca: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo', 'st-started'] },
        maxConcurrent: 2, lastSeenIssueAt: null,
      },
    } })
    await h.poll.pollTick(['orca'])
    const seen = h.settings.orca.lastSeenIssueAt
    expect(seen).toBe('2026-11-13T11:00:00.000Z') // max updatedAt của issue fetch được
    h.advance(10 * 60_000)
    await h.poll.pollTick(['orca'])
    // Mốc đã tiến — re-fetch không thấy issue nào mới (cùng JSON tĩnh).
    expect(h.calls.enqueued).toHaveLength(2)
    expect(h.settings.orca.lastSeenIssueAt).toBe('2026-11-13T11:00:00.000Z')
  })

  it('lastSeenIssueAt không lùi khi fetch rỗng', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca'])
    const seen = h.settings.orca.lastSeenIssueAt
    h.advance(10 * 60_000)
    await h.poll.pollTick(['orca']) // tick 2: mọi issue <= mốc → fetch rỗng
    expect(h.settings.orca.lastSeenIssueAt).toBe(seen)
  })
})

describe('autonomy poll — throttle', () => {
  it('2 tick cách 2s → chỉ 1 lần fetch thật', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca'])
    h.advance(2_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(1)
  })

  it('tick kế sau pollIntervalMs → fetch lại', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca'])
    h.advance(7 * 60_000 + 1_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(2)
  })

  it('tick khi không room enabled KHÔNG tiêu throttle', async () => {
    const h = makeHarness({ settingsByRoom: {} })
    await h.poll.pollTick(['general'])
    h.advance(1_000)
    // bật settings giữa chừng — tick sau phải fetch được ngay
    h.settings.orca = {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
      maxConcurrent: 1, lastSeenIssueAt: null,
    }
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(1)
  })
})

describe('autonomy poll — fail an toàn', () => {
  it('fetch lỗi → pollTick không throw, skip room, lastSeen không đổi', async () => {
    const t = { v: 1_700_000_000_000 }
    const calls2 = { logs: [], writes: 0, wake: 0 }
    const poll2 = createAutonomyPoll({
      readSettings: async () => ({
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
        maxConcurrent: 1, lastSeenIssueAt: null,
      }),
      fetchIssues: async () => { throw new Error('linear down') },
      enqueue: async () => { throw new Error('không được gọi') },
      countActive: async () => 0,
      writeSettings: async () => { calls2.writes++ },
      wake: async () => { calls2.wake++ },
      now: () => t.v,
      pollIntervalMs: 60_000,
      log: (m) => calls2.logs.push(m),
    })
    await expect(poll2.pollTick(['orca'])).resolves.toBeTruthy()
    expect(calls2.writes).toBe(0)
    expect(calls2.wake).toBe(0)
    expect(calls2.logs.some((l) => l.includes('linear down'))).toBe(true)
  })

  it('maxConcurrent chạm → không enqueue thêm (queue, không bỏ qua room)', async () => {
    const t = { v: 1_700_000_000_000 }
    const poll3 = createAutonomyPoll({
      readSettings: async () => ({
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
        maxConcurrent: 1, lastSeenIssueAt: null,
      }),
      fetchIssues: async () => [{ issueId: 'i-9', identifier: 'WAK-9', title: 'x', updatedAt: '2026-11-13T09:00:00.000Z', stateId: 'st-todo' }],
      enqueue: async () => { throw new Error('không được gọi khi đầy') },
      countActive: async () => 1, // đã có 1 ticket active = maxConcurrent
      writeSettings: async () => {},
      wake: async () => {},
      now: () => t.v,
      pollIntervalMs: 60_000,
      log: () => {},
    })
    await expect(poll3.pollTick(['orca'])).resolves.toBeTruthy()
  })
})

describe('autonomy poll — seam pollNow + observability (HOI-20/21)', () => {
  it('force=true (pollNow) → tick sát sau fetch trước vẫn fetch thật (bỏ throttle 1 lần)', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca'])
    h.advance(2_000)
    await h.poll.pollTick(['orca']) // throttle → không fetch
    expect(h.calls.fetch).toBe(1)
    await h.poll.pollTick(['orca'], { force: true }) // nút "Thử lại ngay" → fetch thật
    expect(h.calls.fetch).toBe(2)
    // force chỉ 1 lần — tick kế sát sau vẫn throttle bình thường
    h.advance(2_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(2)
  })

  it('không force → throttle giữ nguyên (tick sát sau = 1 fetch)', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca'])
    h.advance(2_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(1)
  })

  it('intervalFor (HOI-54) trả ms nhỏ hơn → tick adaptive, fetch sớm hơn 7m', async () => {
    const h = makeHarness({ intervalFor: async () => 2 * 60_000 })
    await h.poll.pollTick(['orca']) // fetch #1
    h.advance(2 * 60_000 + 1_000) // vượt interval adaptive 2m nhưng dưới 7m
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(2)
  })

  it('intervalFor trả null → fallback pollIntervalMs 7m (throttle giữ nguyên)', async () => {
    const h = makeHarness({ intervalFor: async () => null })
    await h.poll.pollTick(['orca'])
    h.advance(2 * 60_000 + 1_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(1)
    h.advance(5 * 60_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(2)
  })

  it('intervalFor throw → fail-soft giữ 7m (không giết tick)', async () => {
    const h = makeHarness({ intervalFor: async () => { throw new Error('db down') } })
    await h.poll.pollTick(['orca'])
    h.advance(2 * 60_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(1)
    expect(h.calls.logs.some((m) => m.includes('intervalFor lỗi'))).toBe(true)
  })

  it('tick throttle/skip → KHÔNG wake captain (wake chỉ sau FETCH THẬT — CEO 14/11 fix spam)', async () => {
    const h = makeHarness()
    await h.poll.pollTick(['orca']) // fetch thật #1
    expect(h.calls.wake).toHaveLength(1)
    h.advance(2_000)
    await h.poll.pollTick(['orca']) // throttled
    h.advance(2_000)
    await h.poll.pollTick(['orca']) // vẫn throttled — 5 tick liên tiếp
    h.advance(2_000)
    await h.poll.pollTick(['orca'])
    h.advance(2_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.fetch).toBe(1)
    expect(h.calls.wake).toHaveLength(1) // không thêm wake ở tick throttle
    h.advance(8 * 60_000)
    await h.poll.pollTick(['orca']) // fetch thật #2 (dedupe → 0 ticket mới)
    expect(h.calls.fetch).toBe(2)
    expect(h.calls.wake).toHaveLength(1) // không ticket mới → không wake
  })

  it('fetch thật → observe(room, {fetched, newTickets, tickets}) đúng 1 lần/tick', async () => {
    const observed = []
    const h = makeHarness({
      observe: async (room, info) => observed.push({ room, ...info }),
      listActive: async () => [{ identifier: 'HOI-20', status: 'queued' }],
    })
    await h.poll.pollTick(['orca'])
    expect(observed).toHaveLength(1)
    expect(observed[0].room).toBe('orca')
    expect(observed[0].fetched).toBe(1)
    expect(observed[0].newTickets).toBe(1)
    expect(observed[0].tickets).toEqual([{ identifier: 'HOI-20', status: 'queued' }])
    // tick throttled → KHÔNG observe (chỉ fetch thật mới báo room)
    h.advance(2_000)
    await h.poll.pollTick(['orca'])
    expect(observed).toHaveLength(1)
    // tick kế sau 7' fetch thật → observe lần 2
    h.advance(8 * 60_000)
    await h.poll.pollTick(['orca'])
    expect(observed).toHaveLength(2)
    expect(observed[1].newTickets).toBe(0) // dedupe — không ticket mới
  })

  it('fetch lỗi → không observe (room không nhận tin poll lỗi)', async () => {
    const observed = []
    const t = { v: 1_700_000_000_000 }
    const poll2 = createAutonomyPoll({
      readSettings: async () => ({
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
        maxConcurrent: 1, lastSeenIssueAt: null,
      }),
      fetchIssues: async () => { throw new Error('linear down') },
      enqueue: async () => null,
      countActive: async () => 0,
      writeSettings: async () => {},
      wake: async () => {},
      observe: async (room, info) => observed.push({ room, ...info }),
      listActive: async () => [],
      now: () => t.v,
      pollIntervalMs: 60_000,
      log: () => {},
    })
    await poll2.pollTick(['orca'])
    expect(observed).toHaveLength(0)
  })

  it('observe/listActive không truyền → pollTick vẫn chạy (hook optional)', async () => {
    const h = makeHarness()
    await expect(h.poll.pollTick(['orca'])).resolves.toBeTruthy()
  })
})

describe('autonomy poll — re-wake queued chưa nhận (CEO 14/11)', () => {
  const fullRoomSettings = {
    orca: {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
      maxConcurrent: 2, lastSeenIssueAt: null,
    },
  }

  function fullHarness({ listQueuedUnclaimed, claimRewake } = {}) {
    return makeHarness({
      settingsByRoom: fullRoomSettings,
      listQueuedUnclaimed,
      claimRewake,
      countActive: async () => 2, // room đầy: 2/2 = maxConcurrent
    })
  }

  it('room đầy (2/2) + có queued chưa nhận → wake lại captain với đúng ticket queued', async () => {
    const h = fullHarness({
      listQueuedUnclaimed: async () => [{ id: 'tk-a', identifier: 'HOI-20', status: 'queued' }],
    })
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca'])
    expect(h.calls.wakeTickets[0]).toEqual([{ id: 'tk-a', identifier: 'HOI-20', status: 'queued' }])
  })

  it('room đầy nhưng mọi queued đã có người nhận → không wake', async () => {
    const h = fullHarness({ listQueuedUnclaimed: async () => [] })
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toHaveLength(0)
  })

  it('listQueuedUnclaimed lỗi → room-full branch không giết tick (wake có thểmissed)', async () => {
    const h = fullHarness({ listQueuedUnclaimed: async () => { throw new Error('db busy') } })
    await expect(h.poll.pollTick(['orca'])).resolves.toBeTruthy()
    expect(h.calls.wake).toHaveLength(0)
    expect(h.calls.logs.some((l) => l.includes('db busy'))).toBe(true)
  })

  it('room đầy + seam không truyền → hành vi cũ (skip, không wake, không crash)', async () => {
    const h = fullHarness()
    await expect(h.poll.pollTick(['orca'])).resolves.toBeTruthy()
    expect(h.calls.wake).toHaveLength(0)
  })

  it('re-wake cũng chịu throttle — chỉ chạy ở tick fetch thật (chống lặp)', async () => {
    const h = fullHarness({
      listQueuedUnclaimed: async () => [{ id: 'tk-a', identifier: 'HOI-20', status: 'queued' }],
    })
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca'])
    h.advance(2_000)
    await h.poll.pollTick(['orca']) // throttled → không chạm room-full branch
    expect(h.calls.wake).toEqual(['orca'])
  })

  // Building stale (CEO 14/11) chạy qua cùng seam — guard claimRewake chống
  // lặp: cùng batch (kv chưa đổi) → wake ĐÚNG 1 lần; batch mới (ticket đổi
  // state) → được wake lại.
  it('claimRewake false (batch đã wake) → không wake lại; true → wake', async () => {
    let claimed = false
    const h = fullHarness({
      listQueuedUnclaimed: async () => [{ id: 'tk-a', identifier: 'HOI-20', status: 'building' }],
      claimRewake: async () => { if (claimed) {return false;} claimed = true; return true },
    })
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca'])
    h.advance(7 * 60_000) // tick fetch thật kế — cùng batch chưa đổi
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca']) // không wake lần 2
    claimed = false // kv reset: batch đổi (ticket building stale đổi state)
    h.advance(7 * 60_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca', 'orca']) // wake lại với batch mới
  })

  // Guard CHỈ áp batch có building stale — queued thuần giữ hành vi cũ (ruling
  // CEO 14/11: queued không bị bỏ đói, wake lại mỗi tick fetch thật); nếu guard
  // chặn cả queued, captain miss 1 wake = backlog kẹt vĩnh viễn (batch không
  // bao giờ reset vì ticket chưa ai nhận thì không đổi state).
  it('queued thuần KHÔNG qua guard — wake lại mỗi tick fetch thật như cũ', async () => {
    let guardCalled = 0
    const h = fullHarness({
      listQueuedUnclaimed: async () => [{ id: 'tk-a', identifier: 'HOI-20', status: 'queued' }],
      claimRewake: async () => { guardCalled++; return false }, // guard chặn hết nếu bị hỏi
    })
    await h.poll.pollTick(['orca'])
    h.advance(7 * 60_000)
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca', 'orca']) // 2 tick fetch thật → wake 2 lần
    expect(guardCalled).toBe(0) // guard không bị consult với queued thuần
  })
})

describe('autonomy poll — ngân sách toàn cục đa room (HOI-21 mục 5)', () => {
  // 2 room: orca thấy proj-a (i-1 Todo), beta thấy proj-b (i-3 Todo).
  const twoRoomSettings = {
    orca: {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
      maxConcurrent: 2, lastSeenIssueAt: null,
    },
    beta: {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-b', stateIds: ['st-todo'] },
      maxConcurrent: 2, lastSeenIssueAt: null,
    },
  }
  const fetchByRoom = async ({ taskSource, updatedSince }) =>
    filterLinearIssues(STATIC_LINEAR_JSON.result.issues, {
      projectId: taskSource.projectId, stateIds: taskSource.stateIds, updatedSince,
    })

  function twoRoomHarness(activeByRoom) {
    return makeHarness({
      settingsByRoom: twoRoomSettings,
      fetchIssues: fetchByRoom,
      countActive: async (room) => activeByRoom[room] ?? 0,
    })
  }

  it('2 room bật autonomy — room A giữ đủ ngân sách (2/2 building) → room B skip tick đó, không enqueue', async () => {
    const active = { orca: 2, beta: 0 }
    const h = twoRoomHarness(active)
    await h.poll.pollTick(['orca', 'beta'])
    // Room A đầy per-room (2/2) → skip theo room; tổng toàn cục 2/2 = maxConcurrent
    // → room B cũng bị chặn bởi ngân sách toàn cục, không ticket mới nào được tạo.
    expect(h.calls.enqueued).toHaveLength(0)
    expect(h.calls.logs.some((l) => l.includes("room #orca' đầy") || l.includes('room #orca đầy'))).toBe(true)
    expect(h.calls.logs.some((l) => l === '[autonomy] queue: hết ngân sách toàn cục (2/2 đang chạy)')).toBe(true)
  })

  it('ngân sách nhả ra (ticket room A done) → room B hút được ở lần poll kế', async () => {
    const active = { orca: 2, beta: 0 }
    const h = twoRoomHarness(active)
    await h.poll.pollTick(['orca', 'beta'])
    expect(h.calls.enqueued.some((t) => t.room === 'beta')).toBe(false)
    h.advance(8 * 60_000)
    active.orca = 0 // ticket room A done → ngân sách toàn cục nhả ra
    await h.poll.pollTick(['orca', 'beta'])
    expect(h.calls.enqueued.some((t) => t.room === 'beta')).toBe(true)
  })

  it('room đơn giữ hành vi per-room cũ — đầy log theo room, KHÔNG log ngân sách toàn cục', async () => {
    const active = { orca: 2 }
    const h = makeHarness({
      settingsByRoom: { orca: twoRoomSettings.orca },
      countActive: async (room) => active[room] ?? 0,
    })
    await h.poll.pollTick(['orca'])
    expect(h.calls.enqueued).toHaveLength(0)
    expect(h.calls.logs.some((l) => l.includes('đầy (2/2 active)'))).toBe(true)
    expect(h.calls.logs.some((l) => l.includes('hết ngân sách toàn cục'))).toBe(false)
  })
})

describe('filterLinearIssues — adapter linear (JSON tĩnh)', () => {
  it('giữ issue đúng project + đúng state (khớp state.id hoặc state.name)', () => {
    const out = filterLinearIssues(STATIC_LINEAR_JSON.result.issues, {
      projectId: 'proj-a', stateIds: ['st-todo', 'Todo'], updatedSince: null,
    })
    expect(out.map((i) => i.identifier)).toEqual(['WAK-101'])
  })

  it('loại issue ngoài project + issue không project', () => {
    const issues = [
      ...STATIC_LINEAR_JSON.result.issues,
      { id: 'i-4', identifier: 'WAK-104', title: 'Không project', updatedAt: '2026-11-13T13:00:00.000Z', state: { id: 'st-todo', name: 'Todo' }, project: null },
    ]
    const out = filterLinearIssues(issues, { projectId: 'proj-a', stateIds: ['st-todo'], updatedSince: null })
    expect(out.map((i) => i.issueId)).toEqual(['i-1'])
  })

  it('lọc updatedAt > updatedSince (chỉ issue mới hơn mốc)', () => {
    const out = filterLinearIssues(STATIC_LINEAR_JSON.result.issues, {
      projectId: null, stateIds: null, updatedSince: '2026-11-13T10:30:00.000Z',
    })
    // i-1 đúng bằng mốc → loại (chỉ xét >); i-2, i-3 mới hơn → giữ
    expect(out.map((i) => i.identifier)).toEqual(['WAK-102', 'WAK-103'])
  })

  it('shape trả về đầy đủ issueId/identifier/title/updatedAt/stateId', () => {
    const out = filterLinearIssues([STATIC_LINEAR_JSON.result.issues[0]], { projectId: null, stateIds: null, updatedSince: null })
    expect(out[0]).toMatchObject({
      issueId: 'i-1', identifier: 'WAK-101', title: 'Issue một',
      updatedAt: '2026-11-13T10:00:00.000Z', stateId: 'st-todo',
    })
  })

  it('input rác (null/sai shape) → mảng rỗng, không throw', () => {
    expect(filterLinearIssues(null, {})).toEqual([])
    expect(filterLinearIssues('x', {})).toEqual([])
    expect(filterLinearIssues([undefined, 42, {}], {})).toEqual([])
  })

  it('stateIds lưu NAME (từ catalog id=name) + issue state không có id → match theo name', () => {
    // Thực tế CLI list: state chỉ có {name,type,color} — settings stateIds = NAME.
    const issues = [
      { id: 'i-10', identifier: 'WAK-110', title: 'Todo không id', updatedAt: '2026-11-14T10:00:00.000Z', state: { name: 'Todo', type: 'unstarted' }, project: { id: 'proj-a' } },
      { id: 'i-11', identifier: 'WAK-111', title: 'State khác', updatedAt: '2026-11-14T10:00:00.000Z', state: { name: 'Done', type: 'completed' }, project: { id: 'proj-a' } },
      { id: 'i-12', identifier: 'WAK-112', title: 'Không state', updatedAt: '2026-11-14T10:00:00.000Z', project: { id: 'proj-a' } },
    ]
    const out = filterLinearIssues(issues, { projectId: 'proj-a', stateIds: ['Todo'], updatedSince: null })
    expect(out.map((i) => i.issueId)).toEqual(['i-10'])
  })
})

describe('autonomy poll — rate-limit counter nhận diện 429/too many requests (HOI-24)', () => {
  function rlHarness(err) {
    const t = { v: 1_700_000_000_000 }
    return createAutonomyPoll({
      readSettings: async () => ({
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
        maxConcurrent: 1, lastSeenIssueAt: null,
      }),
      fetchIssues: async () => { throw err },
      enqueue: async () => null,
      countActive: async () => 0,
      writeSettings: async () => {},
      wake: async () => {},
      now: () => t.v,
      pollIntervalMs: 60_000,
      log: () => {},
    })
  }

  it.each([
    ['rate[ _-]?limit', new Error('Rate limit exceeded')],
    ['429 bare', new Error('HTTP 429')],
    ['too many requests', new Error('Too Many Requests')],
  ])('lỗi %s → rateLimitOf().count tăng, lastAt = now', async (_label, err) => {
    const poll = rlHarness(err)
    await poll.pollTick(['orca'])
    expect(poll.rateLimitOf().count).toBe(1)
    expect(poll.rateLimitOf().lastAt).toBe(1_700_000_000_000)
  })

  it('lỗi không rate-limit (401/db) → count giữ 0', async () => {
    const poll = rlHarness(new Error('unauthorized 401'))
    await poll.pollTick(['orca'])
    expect(poll.rateLimitOf().count).toBe(0)
  })

  it('fetch thành công → counter reset về 0', async () => {
    const t = { v: 1_700_000_000_000 }
    let fail = true
    const poll = createAutonomyPoll({
      readSettings: async () => ({
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
        maxConcurrent: 1, lastSeenIssueAt: null,
      }),
      fetchIssues: async () => { if (fail) {throw new Error('HTTP 429');} return [] },
      enqueue: async () => null,
      countActive: async () => 0,
      writeSettings: async () => {},
      wake: async () => {},
      now: () => t.v,
      pollIntervalMs: 60_000,
      log: () => {},
    })
    await poll.pollTick(['orca'])
    expect(poll.rateLimitOf().count).toBe(1)
    fail = false
    t.v += 8 * 60_000
    await poll.pollTick(['orca'])
    expect(poll.rateLimitOf().count).toBe(0)
  })
})

describe('autonomy poll — nợ P2 HOI-24 (budget + re-wake)', () => {
  const twoRoomSettings = {
    orca: {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo'] },
      maxConcurrent: 4, lastSeenIssueAt: null,
    },
    beta: {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-b', stateIds: ['st-todo'] },
      maxConcurrent: 2, lastSeenIssueAt: null,
    },
  }
  const fetchByRoom = async ({ taskSource, updatedSince }) =>
    filterLinearIssues(STATIC_LINEAR_JSON.result.issues, {
      projectId: taskSource.projectId, stateIds: taskSource.stateIds, updatedSince,
    })

  it('lỗi đếm ngân sách ở 1 room → fail-open, room còn lại vẫn fetch (không skip nhầm do count partial)', async () => {
    let _countCalls = 0
    const h = makeHarness({
      settingsByRoom: twoRoomSettings,
      fetchIssues: fetchByRoom,
      countActive: async (room) => {
        countCalls++
        if (room === 'beta') {throw new Error('db busy')}
        return 3 // orca 3/4 — beta không đếm được → ngân sách toàn cục UNKNOWN
      },
    })
    await h.poll.pollTick(['orca', 'beta'])
    expect(h.calls.logs.some((l) => l.includes('lỗi đếm ngân sách toàn cục'))).toBe(true)
    // orca fetch bình thường; beta bị skip per-room (countActive throw trong room loop)
    // NHƯNG orca phải thấy ngân sách UNKNOWN → không bị chặn bởi con số partial.
    expect(h.calls.enqueued.some((t) => t.room === 'orca')).toBe(true)
  })

  it('skip do hết ngân sách toàn cục → re-wake queued trước khi bỏ qua (chống đói)', async () => {
    const h = makeHarness({
      settingsByRoom: twoRoomSettings,
      fetchIssues: fetchByRoom,
      countActive: async (room) => (room === 'orca' ? 2 : 0),
      listQueuedUnclaimed: async (room) => (room === 'beta'
        ? [{ id: 'tk-q', identifier: 'HOI-30', status: 'queued' }]
        : []),
    })
    await h.poll.pollTick(['orca', 'beta'])
    // orca 2/4, beta 0 → tổng 2 < globalMax... beta fetch bình thường.
    // Kịch bản hết ngân sách: orca 2/2-max, beta 0/2 → globalMax = 2, tổng = 2.
    const h2 = makeHarness({
      settingsByRoom: {
        orca: { ...twoRoomSettings.orca, maxConcurrent: 2 },
        beta: twoRoomSettings.beta,
      },
      fetchIssues: fetchByRoom,
      countActive: async (room) => (room === 'orca' ? 2 : 0),
      listQueuedUnclaimed: async (room) => (room === 'beta'
        ? [{ id: 'tk-q', identifier: 'HOI-30', status: 'queued' }]
        : []),
    })
    await h2.poll.pollTick(['orca', 'beta'])
    expect(h2.calls.logs.some((l) => l.includes('hết ngân sách toàn cục'))).toBe(true)
    expect(h2.calls.enqueued.some((t) => t.room === 'beta')).toBe(false)
    expect(h2.calls.wake).toContain('beta') // queued không bị bỏ đói
    expect(h2.calls.wakeTickets.find((ts) => ts.some((t) => t.id === 'tk-q'))).toBeTruthy()
  })
})

// HOI-25 (CEO 14/11 22:3x, root cause verified): queued import từ đầu + room
// KHÔNG đầy → không bao giờ qua nhánh room-full/budget-full → fetch "mới 0"
// không wake ai. Re-wake phải chạy ở MỌI fetch thật khi fetch không hút được
// ticket mới (không chỉ khi room đầy/ngân sách hết).
describe('autonomy poll — re-wake chạy ở mọi fetch thật (HOI-25)', () => {
  it('room 1/2 + fetch "mới 0" + queued chưa nhận → wake được gọi', async () => {
    const h = makeHarness({
      countActive: async () => 0, // 0/1 — room KHÔNG đầy, không qua nhánh room-full/budget
      fetchIssues: async () => { h.calls.fetch++; return [] }, // fetch thật "mới 0"
      listQueuedUnclaimed: async () => [{ id: 'tk-q', identifier: 'HOI-25', status: 'queued' }],
    })
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca'])
    expect(h.calls.wakeTickets[0]).toEqual([{ id: 'tk-q', identifier: 'HOI-25', status: 'queued' }])
  })

  it('fetch hút được ticket mới → KHÔNG re-wake thêm (đã wake vì ticket mới)', async () => {
    const h = makeHarness({
      listQueuedUnclaimed: async () => [{ id: 'tk-q', identifier: 'HOI-25', status: 'queued' }],
    })
    await h.poll.pollTick(['orca']) // insert mới → wake vì ticket mới
    expect(h.calls.wake).toEqual(['orca'])
    expect(h.calls.wakeTickets[0][0].issueId).toBe('i-1') // ticket mới, không phải queued
  })

  it('tick throttle (không fetch thật) → KHÔNG wake (không spam)', async () => {
    const h = makeHarness({
      fetchIssues: async () => [],
      listQueuedUnclaimed: async () => [{ id: 'tk-q', identifier: 'HOI-25', status: 'queued' }],
    })
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca'])
    h.advance(2_000) // < 7' — tick chỉ observe, không fetch thật
    await h.poll.pollTick(['orca'])
    expect(h.calls.wake).toEqual(['orca'])
  })
})

describe('autonomy poll — backfill mốc kẹt (HOI-46 B4)', () => {
  // lastSeenIssueAt sau mọi updatedAt tĩnh → fetch incremental luôn rỗng;
  // chỉ backfill (updatedSince null) thấy lại issue cũ.
  const mkBackfillHarness = (fetchIssues) => makeHarness({
    pollIntervalMs: 0,
    settingsByRoom: {
      orca: {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'proj-a', stateIds: ['st-todo', 'Todo'] },
        maxConcurrent: 5,
        lastSeenIssueAt: '2026-11-14T00:00:00.000Z',
      },
    },
    fetchIssues,
  })

  it('cứ 5 tick fetch thật → 1 lần fetch KHÔNG updatedSince; issue Todo cũ chưa có ticket được import 1 lần', async () => {
    const argsSeen = []
    const h = mkBackfillHarness(async (a) => {
      argsSeen.push(a.updatedSince)
      return filterLinearIssues(STATIC_LINEAR_JSON.result.issues, {
        projectId: a.taskSource.projectId, stateIds: a.taskSource.stateIds, updatedSince: a.updatedSince,
      })
    })
    for (let i = 0; i < 4; i++) {await h.poll.pollTick(['orca'])}
    expect(argsSeen.filter((v) => v === null)).toHaveLength(0) // 4 tick đầu: chỉ incremental
    await h.poll.pollTick(['orca']) // tick 5 → backfill
    expect(argsSeen.filter((v) => v === null)).toHaveLength(1)
    // i-2 Started bị lọc stateIds, i-3 khác project — chỉ i-1 Todo trong scope
    expect([...h.ticketsByKey.keys()]).toEqual(['linear|i-1'])
    expect(h.calls.logs.some((m) => m.includes('backfill'))).toBe(true)
    expect(h.calls.writes.orca).toBeUndefined() // lastSeenIssueAt KHÔNG đụng
  })

  it('issue đã có ticket → backfill không duplicate', async () => {
    const h = mkBackfillHarness(async (a) => filterLinearIssues(STATIC_LINEAR_JSON.result.issues, {
      projectId: a.taskSource.projectId, stateIds: a.taskSource.stateIds, updatedSince: a.updatedSince,
    }))
    for (let i = 0; i < 10; i++) {await h.poll.pollTick(['orca'])} // 2 chu kỳ backfill
    expect(h.calls.enqueued).toHaveLength(1) // i-1 import đúng 1 lần
  })

  it('backfill lỗi → tick chính vẫn sống, tick sau vẫn fetch incremental', async () => {
    let incrementalCalls = 0
    const h = mkBackfillHarness(async (a) => {
      if (a.updatedSince === null) {throw new Error('linear list timeout')}
      incrementalCalls++
      return []
    })
    for (let i = 0; i < 6; i++) {await h.poll.pollTick(['orca'])}
    expect(incrementalCalls).toBe(6) // 6 tick đều fetch incremental bình thường
    expect(h.calls.logs.some((m) => m.includes('backfill lỗi'))).toBe(true)
  })
})
