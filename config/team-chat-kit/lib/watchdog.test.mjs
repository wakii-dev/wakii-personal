/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// HOI-23 P1 — watchdog observe-only trong plugin (CEO duyệt [PLAN] 14/11):
// worker live + im >30' → IDLE-WARN, >45' → STUCK (1 tin/ticket/giai đoạn,
// dedupe kv claim INSERT OR IGNORE — 2 host cùng DB chỉ 1 host post; reset mốc
// khi worker có tin mới); ticket building + room im >30' → ⚠️ nhắc captain
// checklist (defect A1); preflight Linear tick đầu phiên fail → ⚠️ đúng 1 lần.
// KHÔNG mutation: module chỉ ĐỌC seams + post ⚠️. Test mock toàn bộ seams.
import { describe, expect, it } from 'vitest'
import { createWatchdog, mergeOrchestrationWorkers } from './watchdog.mjs'

const MIN = 60_000
const T0 = 1_700_000_000_000

// kvClaim mô phỏng INSERT OR IGNORE thật: cùng key qua 2 host (claimHost lần 2)
// trả false — bắt đúng hành vi multi-host của Captain ghi chú (2).
function makeHarness({
  nowMs = T0,
  workers = [{ pane: 'term_s1', name: 'smith', dispatch: 'ctx_1', hiredAt: T0 }],
  live = new Set(['term_s1']),
  livePanesThrows = false,
  smithMsgAt = T0, // tin cuối của smith; 0 = chưa từng nhắn
  roomMsgAt = T0, // tin cuối của room (mọi sender)
  building = [], // rule (a) test cô lập — rule (b) set riêng
  stalled = [], // rule (d) — tickets building/review có updatedAt
  stallMs = 45 * MIN,
  dispatchTickets = [{ dispatch: 'ctx_1', identifier: 'HOI-23' }],
  preflightOk = true,
  wake = null,
} = {}) {
  let t = nowMs
  const calls = { warns: [], claims: [], wakes: [] }
  const claimed = new Set()
  const kvClaim = async (key) => {
    calls.claims.push(key)
    if (claimed.has(key)) {return false}
    claimed.add(key)
    return true
  }
  const wd = createWatchdog({
    listWorkers: async () => workers,
    livePanes: async () => { if (livePanesThrows) {throw new Error('pane query fail');} return live },
    // Tôn trọng opts.since như SQL thật (HOI-55 slice A): chỉ tin SAU since.
    lastMessageAt: async (_room, sender, opts = {}) => {
      const at = sender ? smithMsgAt : roomMsgAt
      const since = Number.isFinite(opts.since) && opts.since > 0 ? opts.since : 0
      return at > since ? at : 0
    },
    listBuildingTickets: async () => building,
    listStallTickets: async () => stalled,
    stallMs,
    listDispatchTickets: async () => dispatchTickets,
    warn: async (room, text) => calls.warns.push({ room, text }),
    wake: wake === null ? null : async (room) => { calls.wakes.push(room); return wake },
    kvClaim,
    preflightLinear: async () => preflightOk,
    now: () => t,
  })
  return {
    wd, calls, claimed,
    advance: (ms) => { t += ms },
    setLive: (v) => { live = v },
    setSmithMsgAt: (v) => { smithMsgAt = v },
    setRoomMsgAt: (v) => { roomMsgAt = v },
    setStalled: (v) => { stalled = v },
  }
}

describe('watchdog rule (a) — worker live im >30/45 phút', () => {
  it('worker live + không tin 31 phút → 1 tin IDLE-WARN đúng format', async () => {
    const h = makeHarness()
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toBe('⚠️ [IDLE-WARN] smith HOI-23 im 31 phút')
  })

  it('worker live + không tin 46 phút (bỏ qua ngưỡng 30) → chỉ STUCK, không warn retro', async () => {
    const h = makeHarness()
    h.advance(46 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toBe('⚠️ [STUCK] smith HOI-23 im 46 phút')
  })

  it('31 phút IDLE-WARN rồi 46 phút STUCK → 2 tin đúng giai đoạn', async () => {
    const h = makeHarness()
    h.advance(31 * MIN)
    await h.wd.checkTick('orca')
    h.advance(15 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[1].text).toBe('⚠️ [STUCK] smith HOI-23 im 46 phút')
    expect(h.calls.warns).toHaveLength(2)
  })

  it('cùng baseline gọi tick lại → dedupe, không thêm tin', async () => {
    const h = makeHarness()
    h.advance(31 * MIN)
    await h.wd.checkTick('orca')
    h.advance(2 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(1)
  })

  it('worker có tin mới → baseline đổi, im lại 31 phút → warn lại được (reset)', async () => {
    const h = makeHarness()
    h.advance(31 * MIN)
    await h.wd.checkTick('orca') // IDLE-WARN baseline T0
    h.advance(5 * MIN)
    h.setSmithMsgAt(T0 + 36 * MIN) // worker vừa nhắn — mốc đếm lại
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[1].text).toBe('⚠️ [IDLE-WARN] smith HOI-23 im 31 phút')
    expect(h.calls.warns).toHaveLength(2)
  })

  it('worker 2 host cùng DB — kvClaim cùng key lần 2 false → không post trùng', async () => {
    const h = makeHarness()
    h.advance(31 * MIN)
    await h.wd.checkTick('orca')
    // Host 2: module mới nhưng kv DB chung — claimed của host 1 chính là DB.
    const dbShared = new Set(h.claimed)
    const wd2 = createWatchdog({
      listWorkers: async () => [{ pane: 'term_s1', name: 'smith', dispatch: 'ctx_1', hiredAt: T0 }],
      livePanes: async () => new Set(['term_s1']),
      lastMessageAt: async (_room, sender) => (sender ? T0 : T0),
      listBuildingTickets: async () => [], // khớp host 1 — chỉ cô lập rule (a)
      listDispatchTickets: async () => [{ dispatch: 'ctx_1', identifier: 'HOI-23' }],
      warn: async () => {},
      kvClaim: async (key) => {
        if (dbShared.has(key)) {return false}
        dbShared.add(key)
        return true
      },
      preflightLinear: async () => true,
      now: () => T0 + 31 * MIN,
    })
    const out = await wd2.checkTick('orca')
    expect(out.warned).toBe(0)
  })

  it('worker chưa từng nhắn → baseline = hiredAt, vẫn warn đúng', async () => {
    const h = makeHarness({ smithMsgAt: 0 })
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toBe('⚠️ [IDLE-WARN] smith HOI-23 im 31 phút')
  })

  it('worker không dispatch ticket → placeholder "-" trong tin', async () => {
    const h = makeHarness({ dispatchTickets: [] })
    h.advance(31 * MIN)
    await h.wd.checkTick('orca')
    expect(h.calls.warns[0].text).toBe('⚠️ [IDLE-WARN] smith - im 31 phút')
  })
})

// HOI-55 slice A — FP STUCK: base = lastMessageAt quét mọi tin của sender,
// không phân biệt phiên (tin phiên cũ luôn mới hơn hired_at phiên mới). Fix:
// lastMessageAt nhận {since} — chỉ đếm tin SAU hired_at; không có → hiredAt.
describe('watchdog rule (a) — HOI-55 slice A: base idle theo phiên (since hired_at)', () => {
  it('worker mới hired + chỉ có tin phiên cũ (trước hired_at) → không warn oan', async () => {
    const hiredAt = T0 + 60 * MIN
    const h = makeHarness({
      workers: [{ pane: 'term_cap', name: 'captain', dispatch: 'ctx_cap', hiredAt }],
      live: new Set(['term_cap']),
      dispatchTickets: [{ dispatch: 'ctx_cap', identifier: 'HOI-55' }],
      smithMsgAt: T0, // tin cuối 60' TRƯỚC hired_at — của phiên cũ
    })
    h.advance(10 * MIN) // 10' sau hired — im thật chỉ 10' < ngưỡng 30'
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(0)
  })

  it('tin mới SAU hired_at → idle tính từ tin đó (không tính tin phiên cũ)', async () => {
    const hiredAt = T0 + 60 * MIN
    const h = makeHarness({
      workers: [{ pane: 'term_cap', name: 'captain', dispatch: 'ctx_cap', hiredAt }],
      live: new Set(['term_cap']),
      dispatchTickets: [{ dispatch: 'ctx_cap', identifier: 'HOI-55' }],
      smithMsgAt: T0 + 75 * MIN, // tin mới 15' sau hired_at
    })
    h.advance(106 * MIN) // giờ = T0+106' — tin mới (T0+75') cách đúng 31'
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toBe('⚠️ [IDLE-WARN] captain HOI-55 im 31 phút')
  })
})

describe('watchdog rule (a) — pane/liveness fail-safe (ghi chú Captain 1)', () => {
  it('pane không trong live set → im', async () => {
    const h = makeHarness({ live: new Set() })
    h.advance(46 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(0)
  })

  it('livePanes ném lỗi (query fail) → coi không live, im không oan', async () => {
    const h = makeHarness({ livePanesThrows: true })
    h.advance(46 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(0)
  })
})

describe('watchdog rule (b) — ticket building + room im >30 phút (defect A1)', () => {
  it('room im 31 phút + ticket building → 1 tin CHECKLIST-A1', async () => {
    const h = makeHarness({ workers: [], roomMsgAt: T0, building: [{ identifier: 'HOI-23' }] })
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toBe('⚠️ [CHECKLIST-A1] room im 31 phút — ticket HOI-23 building, captain chạy checklist')
  })

  it('dedupe cùng baseline — tick lại không thêm tin', async () => {
    const h = makeHarness({ workers: [], roomMsgAt: T0, building: [{ identifier: 'HOI-23' }] })
    h.advance(31 * MIN)
    await h.wd.checkTick('orca')
    h.advance(2 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(1)
  })

  it('room có activity gần đây → im', async () => {
    const h = makeHarness({ workers: [], smithMsgAt: 0, building: [{ identifier: 'HOI-23' }] })
    h.setRoomMsgAt(T0 + 29 * MIN) // ai đó vừa nhắn 2' trước
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(0)
  })

  it('room im nhưng không ticket building → im', async () => {
    const h = makeHarness({ workers: [], smithMsgAt: 0, roomMsgAt: 0, building: [] })
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(0)
  })
})

// HOI-55 slice C — credential chết không tự hồi (yếu 4): preflight 1 lần/phiên
// báo xong rồi im, poll cứ retry lỗi mãi. Fix: preflight throttle 5'/tick +
// streak fail liên tiếp kv 'autonomy.linear.failStreak' (≥3 → 1 card chỉ dẫn
// reconnect + poll skip ở fetchIssues main.mjs); OK bất kỳ lúc nào → reset 0.
describe('watchdog rule (c) — HOI-55 slice C: credential chết → streak + card', () => {
  function credHarness({ preflightOk }) {
    let t = T0
    const warns = []
    const kv = new Map()
    const claimed = new Set()
    const wd = createWatchdog({
      listWorkers: async () => [],
      livePanes: async () => new Set(),
      lastMessageAt: async () => 0,
      listBuildingTickets: async () => [],
      listDispatchTickets: async () => [],
      warn: async (_r, text) => warns.push(text),
      kvClaim: async (k) => { if (claimed.has(k)) {return false;} claimed.add(k); return true },
      kvGet: async (k) => (kv.has(k) ? kv.get(k) : null),
      kvSet: async (k, v) => { kv.set(k, String(v)) },
      preflightLinear: async () => preflightOk,
      now: () => t,
    })
    return { wd, warns, kv, advance: (ms) => { t += ms } }
  }
  const NEXT = 5 * MIN + 1000

  it('preflight fail ×3 tick (cách ≥5\') → streak 1→3 kv, đúng 1 card LINEAR-CRED, tick sau không lặp', async () => {
    const h = credHarness({ preflightOk: false })
    await h.wd.checkTick('orca') // streak 1 — giữ tin PREFLIGHT cũ
    h.advance(NEXT)
    await h.wd.checkTick('orca') // streak 2 — im
    h.advance(NEXT)
    await h.wd.checkTick('orca') // streak 3 — card
    expect(h.kv.get('autonomy.linear.failStreak')).toBe('3')
    const cards = h.warns.filter((w) => w.includes('[LINEAR-CRED]'))
    expect(cards).toHaveLength(1)
    expect(cards[0]).toContain('Settings → Linear → Reconnect')
    h.advance(NEXT)
    await h.wd.checkTick('orca') // streak 4 — không card thêm
    expect(h.warns.filter((w) => w.includes('[LINEAR-CRED]'))).toHaveLength(1)
  })

  it('preflight OK bất kỳ lúc nào → streak reset về 0 (poll chạy lại)', async () => {
    let ok = false
    let t = T0
    const kv = new Map()
    const claimed = new Set()
    const wd = createWatchdog({
      listWorkers: async () => [],
      livePanes: async () => new Set(),
      lastMessageAt: async () => 0,
      listBuildingTickets: async () => [],
      listDispatchTickets: async () => [],
      warn: async () => {},
      kvClaim: async (k) => { if (claimed.has(k)) {return false;} claimed.add(k); return true },
      kvGet: async (k) => (kv.has(k) ? kv.get(k) : null),
      kvSet: async (k, v) => { kv.set(k, String(v)) },
      preflightLinear: async () => ok,
      now: () => t,
    })
    await wd.checkTick('orca') // fail — streak 1
    await wd.checkTick('orca') // (throttle window internal — fail lại khi tới hạn)
    ok = true
    t += 5 * MIN + 1000
    await wd.checkTick('orca') // OK → reset
    expect(kv.get('autonomy.linear.failStreak')).toBe('0')
  })

  it('không wire kvGet/kvSet (host cũ) → in-memory streak, không nổ', async () => {
    let t = T0
    const warns = []
    const wd = createWatchdog({
      listWorkers: async () => [],
      livePanes: async () => new Set(),
      lastMessageAt: async () => 0,
      listBuildingTickets: async () => [],
      listDispatchTickets: async () => [],
      warn: async (_r, text) => warns.push(text),
      kvClaim: async () => true,
      preflightLinear: async () => false,
      now: () => t,
    })
    let out
    out = await wd.checkTick('orca')
    expect(out.warned).toBe(1)
    t += 5 * MIN + 1000
    out = await wd.checkTick('orca')
    t += 5 * MIN + 1000
    out = await wd.checkTick('orca')
    expect(out.warned).toBe(1) // card
    expect(warns.some((w) => w.includes('[LINEAR-CRED]'))).toBe(true)
  })
})

describe('watchdog rule (c) — preflight Linear tick đầu phiên', () => {
  it('preflight fail tick đầu → 1 tin PREFLIGHT, tick sau không lặp', async () => {
    const h = makeHarness({ preflightOk: false, workers: [], smithMsgAt: 0 })
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toContain('⚠️ [PREFLIGHT]')
    h.advance(2 * MIN)
    const out2 = await h.wd.checkTick('orca')
    expect(out2.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(1)
  })

  it('preflight ok → không tin', async () => {
    const h = makeHarness({ workers: [], smithMsgAt: 0 })
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(0)
  })

  it('preflight ném lỗi → coi như fail, warn 1 lần', async () => {
    let t = T0
    const warns = []
    const wd = createWatchdog({
      listWorkers: async () => [],
      livePanes: async () => new Set(),
      lastMessageAt: async () => 0,
      listBuildingTickets: async () => [],
      listDispatchTickets: async () => [],
      warn: async (_room, text) => warns.push(text),
      kvClaim: async () => true,
      preflightLinear: async () => { throw new Error('linear down') },
      now: () => t,
    })
    const out = await wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(warns[0]).toContain('⚠️ [PREFLIGHT]')
    t += 2 * MIN
    const out2 = await wd.checkTick('orca')
    expect(out2.warned).toBe(0)
    expect(warns).toHaveLength(1)
  })
})

// HOI-23 hoàn thiện (pilot finding #1 18:30): workers table chỉ có captain —
// worker team-orch không ghi bảng này → rule (a) mù (3 tick `{"warned": 0}` dù
// weaver live im 65'). Fix: seam listWorkers merge 2 nguồn. Shape worker-list
// thật 14/11: {dispatchId, taskId, state, liveness, agent, terminal, ...} —
// KHÔNG name, KHÔNG hired_at → name fallback agent, hiredAt undefined.
describe('mergeOrchestrationWorkers — nguồn (b) orchestration worker-list', () => {
  const orchRow = { dispatchId: 'ctx_w1', taskId: 'task_1', state: 'ready',
    liveness: 'live', agent: 'claude', terminal: 'term_w1', terminalState: 'retained',
    workspace: 'w::/repo', host: 'local' }

  it('row orchestration → {pane: terminal, name: agent, dispatch: dispatchId, hiredAt: undefined}', () => {
    expect(mergeOrchestrationWorkers([], [orchRow])).toEqual([
      { pane: 'term_w1', name: 'claude', dispatch: 'ctx_w1', hiredAt: undefined }
    ])
  })

  it('row có name/display-name (host mới) → ưu tiên name thật', () => {
    expect(mergeOrchestrationWorkers([], [{ ...orchRow, name: 'weaver' }])[0].name).toBe('weaver')
    expect(mergeOrchestrationWorkers([], [{ ...orchRow, 'display-name': 'weaver' }])[0].name).toBe('weaver')
  })

  it('dedupe theo pane — DB row (name thật từ registry) thắng row orchestration', () => {
    const db = [{ pane: 'term_w1', name: 'weaver', dispatch: 'ctx_db', hiredAt: T0 }]
    expect(mergeOrchestrationWorkers(db, [orchRow])).toEqual(db)
  })

  it('row không terminal → bỏ (không pane thì không kiểm live được)', () => {
    expect(mergeOrchestrationWorkers([], [{ dispatchId: 'x', agent: 'claude' }])).toEqual([])
  })

  it('worker-list fail/rỗng → chỉ còn nguồn (a), không ném', () => {
    const db = [{ pane: 'term_cap', name: 'captain', dispatch: null, hiredAt: T0 }]
    expect(mergeOrchestrationWorkers(db, [])).toEqual(db)
  })
})

describe('watchdog rule (a) qua nguồn (b) — worker orchestration live im (bug pilot)', () => {
  // listWorkers giả lập seam main.mjs MỚI: workers table (chỉ captain) + JSON
  // worker-list orchestration qua mergeOrchestrationWorkers.
  function orchHarness({ nowMs = T0, orchRows, claudeMsgAt = T0, captainMsgAt = T0 + 59 * MIN } = {}) {
    let t = nowMs
    const calls = { warns: [], claims: [] }
    const claimed = new Set()
    const wd = createWatchdog({
      listWorkers: async () => mergeOrchestrationWorkers(
        [{ pane: 'term_cap', name: 'captain', dispatch: null, hiredAt: T0 }],
        orchRows
      ),
      livePanes: async () => new Set(['term_cap', 'term_wv']),
      lastMessageAt: async (_room, sender) => (sender === 'claude' ? claudeMsgAt : captainMsgAt),
      listBuildingTickets: async () => [],
      listDispatchTickets: async () => [{ dispatch: 'ctx_wv', identifier: 'HOI-23' }],
      warn: async (room, text) => calls.warns.push({ room, text }),
      kvClaim: async (key) => {
        calls.claims.push(key)
        if (claimed.has(key)) {return false}
        claimed.add(key)
        return true
      },
      preflightLinear: async () => true,
      now: () => t,
    })
    return {
      wd, calls,
      advance: (ms) => { t += ms },
      setClaudeMsgAt: (v) => { claudeMsgAt = v },
    }
  }
  // JSON worker-list thật: weaver (agent claude) live, terminal retained, 60' im.
  const wvLive60 = [{ dispatchId: 'ctx_wv', taskId: 'task_w', state: 'ready',
    liveness: 'live', agent: 'claude', terminal: 'term_wv', terminalState: 'retained',
    workspace: 'w::/repo', host: 'local' }]

  it('worker-list trả worker live im 60 phút → tick 1 ra đúng 1 ⚠️ STUCK', async () => {
    const h = orchHarness({ orchRows: wvLive60 })
    h.advance(60 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toBe('⚠️ [STUCK] claude HOI-23 im 60 phút')
    expect(h.calls.warns[0].room).toBe('orca')
  })

  it('tick 2 cùng baseline → dedupe, không lặp', async () => {
    const h = orchHarness({ orchRows: wvLive60 })
    h.advance(60 * MIN)
    await h.wd.checkTick('orca')
    h.advance(2 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(1)
  })

  it('worker có tin room mới → baseline reset, không warn', async () => {
    const h = orchHarness({ orchRows: wvLive60 })
    h.advance(60 * MIN)
    await h.wd.checkTick('orca')
    h.advance(1 * MIN)
    h.setClaudeMsgAt(T0 + 61 * MIN) // worker vừa nhắn — mốc đếm lại
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(1)
  })
})

describe('HOI-24 cụm 3 — boundary exact 30/45 phút (pin strict >)', () => {
  it('idle == warnMs (30 phút đúng) → CHƯA warn (spec: im QUÁ 30)', async () => {
    const h = makeHarness()
    h.advance(30 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(h.calls.warns).toHaveLength(0)
  })

  it('idle == warnMs + 1ms → IDLE-WARN', async () => {
    const h = makeHarness()
    h.advance(30 * MIN + 1)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toContain('[IDLE-WARN]')
  })

  it('idle == stuckMs (45 phút đúng) → vẫn IDLE-WARN (spec: STUCK phải QUÁ 45)', async () => {
    const h = makeHarness()
    h.advance(45 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toContain('[IDLE-WARN]')
    expect(h.calls.warns[0].text).not.toContain('[STUCK]')
  })

  it('idle == stuckMs + 1ms → STUCK', async () => {
    const h = makeHarness()
    h.advance(45 * MIN + 1)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toContain('[STUCK]')
  })

  it('rule (b) room idle == warnMs đúng → chưa nhắc checklist; +1ms → nhắc (cùng tick rule (a) cũng fire)', async () => {
    const h = makeHarness({ building: [{ identifier: 'HOI-23' }], smithMsgAt: T0, roomMsgAt: T0 })
    h.advance(30 * MIN)
    let out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    h.advance(1)
    out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(2) // IDLE-WARN smith + CHECKLIST-A1 cùng vượt ngưỡng
    expect(h.calls.warns.some((w) => w.text.includes('[CHECKLIST-A1]'))).toBe(true)
  })
})

// HOI-25 slice 3 — rule (d) TICKET-STALL: ticket building/review updated_at
// đứng quá stallMs (default 45', configurable settings) → ⚠️ 1 lần/stall,
// kv claim theo ticketId:updatedAt (updated_at đổi = được nhắc lại). Message
// kèm số phút + heuristic "đang chờ gì": dispatch rỗng → chờ captain nhận;
// prUrl rỗng → chờ PR; còn lại → chờ deploy/review. Observe-only như a/b/c.
describe('watchdog rule (d) — ticket building/review đứng quá stallMs (HOI-25 slice 3)', () => {
  const stallTicket = (over = {}) => ({
    id: 'tk-1', identifier: 'HOI-25', status: 'building',
    dispatch: '', prUrl: '', updatedAt: T0, ...over,
  })
  // Cô lập rule (d): không worker live, room không activity (tắt rule a/b),
  // preflight ok (tắt rule c).
  const h = (over = {}) => makeHarness({
    workers: [], smithMsgAt: 0, roomMsgAt: 0, stalled: [stallTicket()], ...over,
  })

  it('building 46 phút + không dispatch → 1 tin TICKET-STALL "chờ captain nhận"', async () => {
    const t = h()
    t.advance(46 * MIN)
    const out = await t.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(t.calls.warns[0].text).toBe('⚠️ [TICKET-STALL] HOI-25 (building) đứng 46 phút — đang chờ: captain nhận (dispatch rỗng)')
  })

  it('có dispatch + không prUrl → "đang chờ: PR"', async () => {
    const t = h({ stalled: [stallTicket({ dispatch: 'ctx_9', prUrl: '' })] })
    t.advance(46 * MIN)
    await t.wd.checkTick('orca')
    expect(t.calls.warns[0].text).toBe('⚠️ [TICKET-STALL] HOI-25 (building) đứng 46 phút — đang chờ: PR (pr_url rỗng)')
  })

  it('có dispatch + prUrl → "đang chờ: deploy/review"', async () => {
    const t = h({ stalled: [stallTicket({ dispatch: 'ctx_9', prUrl: 'https://x/pr/1' })] })
    t.advance(46 * MIN)
    await t.wd.checkTick('orca')
    expect(t.calls.warns[0].text).toBe('⚠️ [TICKET-STALL] HOI-25 (building) đứng 46 phút — đang chờ: deploy/review')
  })

  it('status review cũng bị duyệt', async () => {
    const t = h({ stalled: [stallTicket({ status: 'review', dispatch: 'ctx_9', prUrl: 'https://x/pr/1' })] })
    t.advance(46 * MIN)
    await t.wd.checkTick('orca')
    expect(t.calls.warns[0].text).toContain('HOI-25 (review)')
  })

  it('idle đúng stallMs → chưa warn; +1ms → warn (biên khớp rule a/b)', async () => {
    const t = h()
    t.advance(45 * MIN)
    let out = await t.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    t.advance(1)
    out = await t.wd.checkTick('orca')
    expect(out.warned).toBe(1)
  })

  it('tick lại cùng updated_at → dedupe, 1 tin/stall', async () => {
    const t = h()
    t.advance(46 * MIN)
    await t.wd.checkTick('orca')
    t.advance(2 * MIN)
    const out = await t.wd.checkTick('orca')
    expect(out.warned).toBe(0)
    expect(t.calls.warns).toHaveLength(1)
  })

  it('ticket tiến triển (updated_at đổi) → stall mới, được nhắc lại', async () => {
    const t = h()
    t.advance(46 * MIN)
    await t.wd.checkTick('orca')
    // Ticket được đụng lúc T0+50' — stall mới phải đứng quá 45' MỚI nhắc lại.
    t.setStalled([stallTicket({ updatedAt: T0 + 50 * MIN })])
    t.advance(50 * MIN) // now = T0+96' → idle 46' so với updated_at mới
    const out = await t.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(t.calls.warns).toHaveLength(2)
  })

  it('stallMsFor (settings) đè default — 10 phút → 12 phút đứng đã warn', async () => {
    let t = T0
    const warns = []
    const wd = createWatchdog({
      listWorkers: async () => [],
      livePanes: async () => new Set(),
      lastMessageAt: async () => 0,
      listBuildingTickets: async () => [],
      listStallTickets: async () => [stallTicket()],
      stallMs: 45 * MIN,
      stallMsFor: async () => 10 * MIN,
      listDispatchTickets: async () => [],
      warn: async (_room, text) => warns.push(text),
      kvClaim: async () => true,
      preflightLinear: async () => true,
      now: () => t,
    })
    t += 12 * MIN
    const out = await wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(warns[0].text || warns[0]).toContain('đứng 12 phút')
  })
})

// HOI-30 — rules (e)/(f) ACTION: DONE hộ + respawn worker pane chết.
describe('watchdog rule (e) — DONE hộ khi worker xong chưa báo', () => {
  const doneTicket = () => ({
    id: 't1', identifier: 'HOI-40', status: 'building',
    dispatch: 'ctx_w1', prUrl: '', updatedAt: T0,
  })
  const succeededRow = () => ({
    dispatchId: 'ctx_w1', state: 'succeeded', liveness: 'exited', name: 'smith',
  })
  function actionHarness({ orch = [succeededRow()], smithMsgAt = T0, stalled = [doneTicket()], actDone, respawnWorker } = {}) {
    let t = T0
    const calls = { actDone: [], respawn: [], warns: [] }
    const claimed = new Set()
    const wd = createWatchdog({
      listWorkers: async () => [{ pane: 'term_s1', name: 'smith', dispatch: 'ctx_w1', hiredAt: T0 }],
      livePanes: async () => new Set(['term_s1']),
      lastMessageAt: async (_room, sender) => (sender ? smithMsgAt : T0),
      listBuildingTickets: async () => [],
      listStallTickets: async () => stalled,
      stallMs: 45 * MIN,
      listDispatchTickets: async () => [],
      orchWorkers: async () => orch,
      actDone,
      respawnWorker,
      warn: async (_room, text) => calls.warns.push(text),
      kvClaim: async (key) => {
        if (claimed.has(key)) {return false}
        claimed.add(key)
        return true
      },
      preflightLinear: async () => true,
      now: () => t,
    })
    return { wd, calls, advance: (ms) => { t += ms } }
  }

  it('building + dispatch succeeded + worker im ≥5\' → DONE hộ ≤5\', ticket chuyển review', async () => {
    const actDone = async (_room, text, ticket) => { h.calls.actDone.push({ text, ticket }) }
    const h = actionHarness({ actDone })
    h.advance(6 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(1)
    expect(h.calls.actDone).toHaveLength(1)
    expect(h.calls.actDone[0].text).toContain('[DONE-HỘ]')
    expect(h.calls.actDone[0].text).toContain('HOI-40')
    expect(h.calls.actDone[0].ticket.id).toBe('t1')
  })

  it('worker vừa nhắn trong 5\' (captain đang xử) → KHÔNG DONE hộ', async () => {
    const actDone = async (_room, text) => { h.calls.actDone.push({ text }) }
    const h = actionHarness({ actDone, smithMsgAt: T0 + 4 * MIN })
    h.advance(6 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(0)
    expect(h.calls.actDone).toHaveLength(0)
  })

  it('tick lại cùng updated_at → dedupe kv, không DONE hộ lần 2', async () => {
    const actDone = async (_room, text) => { h.calls.actDone.push({ text }) }
    const h = actionHarness({ actDone })
    h.advance(6 * MIN)
    await h.wd.checkTick('orca')
    h.advance(2 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(0)
    expect(h.calls.actDone).toHaveLength(1)
  })

  it('ticket đã review (không building) → không DONE hộ dù succeeded', async () => {
    const actDone = async (_room, text) => { h.calls.actDone.push({ text }) }
    const ticket = { ...doneTicket(), status: 'review' }
    const h = actionHarness({ actDone, stalled: [ticket] })
    h.advance(6 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(0)
    expect(h.calls.actDone).toHaveLength(0)
  })
})

describe('watchdog rule (f) — auto respawn worker pane chết', () => {
  const respTicket = () => ({
    id: 't2', identifier: 'HOI-41', status: 'building',
    dispatch: 'ctx_w2', prUrl: '', updatedAt: T0,
  })
  function respawnHarness({ orch, respawnWorker, respawnWindowMs }) {
    let t = T0
    const calls = { respawn: [], warns: [], claims: [] }
    const claimed = new Set()
    const wd = createWatchdog({
      listWorkers: async () => [],
      livePanes: async () => new Set(),
      lastMessageAt: async () => 0,
      listBuildingTickets: async () => [],
      listStallTickets: async () => [respTicket()],
      stallMs: 45 * MIN,
      listDispatchTickets: async () => [],
      orchWorkers: async () => orch,
      respawnWorker: async (room, ticket, w) => {
        calls.respawn.push({ room, ticket: ticket.identifier, dispatch: w.dispatchId })
        return respawnWorker()
      },
      respawnWindowMs,
      warn: async (_room, text) => calls.warns.push(text),
      kvClaim: async (key) => {
        calls.claims.push(key)
        if (claimed.has(key)) {return false}
        claimed.add(key)
        return true
      },
      preflightLinear: async () => true,
      now: () => t,
    })
    return { wd, calls, advance: (ms) => { t += ms } }
  }

  it('state=running + liveness=exited → respawn qua retry-of, post tin 🔄', async () => {
    const h = respawnHarness({
      orch: [{ dispatchId: 'ctx_w2', state: 'running', liveness: 'exited' }],
      respawnWorker: async () => ({ ok: true, detail: 'ctx_new' }),
    })
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(1)
    expect(h.calls.respawn).toHaveLength(1)
    expect(h.calls.respawn[0].dispatch).toBe('ctx_w2')
    expect(h.calls.warns[0]).toContain('🔄 [RESPAWN]')
    expect(h.calls.warns[0]).toContain('HOI-41')
    expect(h.calls.warns[0]).toContain('ctx_new')
  })

  it('respawn trong bucket 15\' chỉ 1 lần — tick lại không respawn lặp', async () => {
    const h = respawnHarness({
      orch: [{ dispatchId: 'ctx_w2', state: 'running', liveness: 'exited' }],
      respawnWorker: async () => ({ ok: true, detail: 'ctx_new' }),
      respawnWindowMs: 24 * 60 * 60_000, // bucket cố định suốt test (T0 khớp biên 15')
    })
    await h.wd.checkTick('orca')
    h.advance(2 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(0)
    expect(h.calls.respawn).toHaveLength(1)
  })

  it('liveness exited + attention interruption (panic chết) → vẫn respawn', async () => {
    const h = respawnHarness({
      orch: [{ dispatchId: 'ctx_w2', state: 'running', liveness: 'unverifiable', attention: ['interruption'] }],
      respawnWorker: async () => ({ ok: true, detail: '' }),
    })
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(1)
    expect(h.calls.respawn).toHaveLength(1)
  })

  it('respawn fail → ⚠️ RESPAWN-FAIL đúng 1 lần/bucket, KHÔNG thử lại', async () => {
    const h = respawnHarness({
      orch: [{ dispatchId: 'ctx_w2', state: 'running', liveness: 'exited' }],
      respawnWorker: async () => ({ ok: false, detail: 'runId không có' }),
      respawnWindowMs: 24 * 60 * 60_000,
    })
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(0)
    expect(h.calls.warns[0]).toContain('⚠️ [RESPAWN-FAIL]')
    expect(h.calls.warns[0]).toContain('runId không có')
    h.advance(2 * MIN)
    await h.wd.checkTick('orca')
    expect(h.calls.warns).toHaveLength(1) // fence: không retry trong bucket
    expect(h.calls.respawn).toHaveLength(1)
  })

  it('worker sống (liveness không exited, không interruption) → không respawn', async () => {
    const h = respawnHarness({
      orch: [{ dispatchId: 'ctx_w2', state: 'running', liveness: 'live' }],
      respawnWorker: async () => ({ ok: true, detail: '' }),
    })
    const out = await h.wd.checkTick('orca')
    expect(out.acted).toBe(0)
    expect(h.calls.respawn).toHaveLength(0)
  })
})

// TASK C (CEO duyệt plan A/B/C 15/11) — warn 2 mức: class stall/blocker
// (STUCK/PREFLIGHT/CHECKLIST-A1/TICKET-STALL/RESPAWN-FAIL) post + wake(room);
// class thường (IDLE-WARN, RESPAWN thành công) giữ chỉ post. Wake fail không
// nuốt warn. Seam `wake` inject từ main (wakeCaptainFor — có delivery riêng).
describe('TASK C — warn 2 mức + wake delivery', () => {
  it('worker im quá 45\' (STUCK) → wake gọi đúng 1 lần', async () => {
    const h = makeHarness({ wake: async () => ({ wt: '/repo' }) })
    h.advance(46 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.wakes).toEqual(['orca'])
  })

  it('worker im 31\' (IDLE-WARN — class thường) → không wake', async () => {
    const h = makeHarness({ wake: async () => ({ wt: '/repo' }) })
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.wakes).toHaveLength(0)
  })

  it('TICKET-STALL → wake gọi 1 lần', async () => {
    const h = makeHarness({
      workers: [], smithMsgAt: 0, roomMsgAt: 0, wake: async () => ({ floating: true, terminalId: 'term_c' }),
      stalled: [{ id: 'tk-1', identifier: 'HOI-25', status: 'building', dispatch: '', prUrl: '', updatedAt: T0 }],
    })
    h.advance(46 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.wakes).toEqual(['orca'])
  })

  it('CHECKLIST-A1 → wake gọi 1 lần', async () => {
    const h = makeHarness({ workers: [], roomMsgAt: T0, building: [{ identifier: 'HOI-23' }], wake: async () => ({}) })
    h.advance(31 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.wakes).toEqual(['orca'])
  })

  it('PREFLIGHT fail tick đầu → wake gọi 1 lần, tick sau dedupe không wake lại', async () => {
    const h = makeHarness({ preflightOk: false, workers: [], smithMsgAt: 0, wake: async () => ({}) })
    await h.wd.checkTick('orca')
    expect(h.calls.wakes).toEqual(['orca'])
    h.advance(2 * MIN)
    await h.wd.checkTick('orca')
    expect(h.calls.wakes).toHaveLength(1)
  })

  it('wake ném lỗi → warn vẫn post, tick không chết', async () => {
    const h = makeHarness({ wake: async () => { throw new Error('wake boom') } })
    h.advance(46 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.warns[0].text).toContain('[STUCK]')
  })

  it('wake không wire (main cũ) → chỉ post, không lỗi', async () => {
    const h = makeHarness({}) // wake = null
    h.advance(46 * MIN)
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBe(1)
    expect(h.calls.wakes).toHaveLength(0)
  })
})

// HOI-57 seam 3 — lane detection: ≥2 captain live cùng room → ⚠️ 1 lần/cặp
// (kv-claim), TTL 24h theo hired_at (captain hire >24h → bỏ qua, không oan).
describe('HOI-57 seam 3 — lane captain khác đang trực', () => {
  const captains = (a = {}, b = {}) => [
    { pane: 'term_capA', name: 'captain', dispatch: '', hiredAt: T0, ...a },
    { pane: 'term_capB', name: 'captain', dispatch: '', hiredAt: T0, ...b },
  ]

  it('2 captain live cùng room → 1 tin ⚠️ lane captain khác đang trực', async () => {
    const h = makeHarness({
      workers: captains(),
      live: new Set(['term_capA', 'term_capB']),
      smithMsgAt: 0, roomMsgAt: 0,
    })
    const out = await h.wd.checkTick('orca')
    expect(out.warned).toBeGreaterThanOrEqual(1)
    const lane = h.calls.warns.filter((w) => w.text.includes('lane captain khác đang trực'))
    expect(lane).toHaveLength(1)
    expect(lane[0].text).toContain('captain @ term_capA')
    expect(lane[0].text).toContain('captain @ term_capB')
    expect(lane[0].text).toContain('absorb hay nhượng quyền')
  })

  it('tick kế cùng cặp → không lặp tin (kv-claim 1 lần/cặp)', async () => {
    const h = makeHarness({
      workers: captains(),
      live: new Set(['term_capA', 'term_capB']),
      smithMsgAt: 0, roomMsgAt: 0,
    })
    await h.wd.checkTick('orca')
    h.advance(2 * MIN)
    const out2 = await h.wd.checkTick('orca')
    const lane = h.calls.warns.filter((w) => w.text.includes('lane captain khác đang trực'))
    expect(lane).toHaveLength(1)
    expect(out2.warned).toBe(0)
  })

  it('1 captain duy nhất → không warn', async () => {
    const h = makeHarness({
      workers: [captains()[0]],
      live: new Set(['term_capA']),
      smithMsgAt: 0, roomMsgAt: 0,
    })
    const out = await h.wd.checkTick('orca')
    expect(h.calls.warns.filter((w) => w.text.includes('lane captain'))).toHaveLength(0)
    expect(out.warned).toBe(0)
  })

  it('TTL 24h: captain hire cũ hơn 24h → không warn oan', async () => {
    const h = makeHarness({
      workers: captains({ hiredAt: T0 - 25 * 60 * MIN }, { hiredAt: T0 - 30 * 60 * MIN }),
      live: new Set(['term_capA', 'term_capB']),
      smithMsgAt: 0, roomMsgAt: 0,
    })
    await h.wd.checkTick('orca')
    expect(h.calls.warns.filter((w) => w.text.includes('lane captain'))).toHaveLength(0)
    // out.warned có thể >0 từ rule (a) STUCK (captain hire cũ = baseline cũ) —
    // seam 3 chỉ assert KHÔNG có tin lane-captain.
  })

  it('1 trong 2 pane chết → không warn', async () => {
    const h = makeHarness({
      workers: captains(),
      live: new Set(['term_capA']),
      smithMsgAt: 0, roomMsgAt: 0,
    })
    const out = await h.wd.checkTick('orca')
    expect(h.calls.warns.filter((w) => w.text.includes('lane captain'))).toHaveLength(0)
    expect(out.warned).toBe(0)
  })

  it('cặp pane đổi (captain mới hire) → claim key mới theo cặp, warn lại được', async () => {
    const workers = captains({ hiredAt: T0 }, { hiredAt: T0 + 30 * MIN })
    const live = new Set(['term_capA', 'term_capB'])
    const h = makeHarness({ workers, live, smithMsgAt: 0, roomMsgAt: 0 })
    await h.wd.checkTick('orca')
    expect(h.calls.warns.filter((w) => w.text.includes('lane captain'))).toHaveLength(1)
    // captain C mới hire — cặp A+C là key mới → warn lần 2 được
    workers.push({ pane: 'term_capC', name: 'captain', dispatch: '', hiredAt: T0 + 60 * MIN })
    workers.splice(1, 1) // B rời room
    live.delete('term_capB')
    live.add('term_capC')
    await h.wd.checkTick('orca')
    const lane = h.calls.warns.filter((w) => w.text.includes('lane captain'))
    expect(lane).toHaveLength(2)
    expect(lane[1].text).toContain('term_capC')
  })
})

// P1 review — claim key kèm mốc hire: captain respawn CÙNG pane (hired_at mới)
// → key mới, race tái diễn vẫn warn lại được.
describe('HOI-57 seam 3 P1 — respawn cùng pane tạo key hire mới', () => {
  const captains = (a = {}, b = {}) => [
    { pane: 'term_capA', name: 'captain', dispatch: '', hiredAt: T0, ...a },
    { pane: 'term_capB', name: 'captain', dispatch: '', hiredAt: T0, ...b },
  ]
  it('cặp pane giữ nguyên + hired_at mới hơn → warn lần 2', async () => {
    const workers = captains() // A+B hire T0
    const h = makeHarness({ workers, live: new Set(['term_capA', 'term_capB']), smithMsgAt: 0, roomMsgAt: 0 })
    await h.wd.checkTick('orca')
    expect(h.calls.warns.filter((w) => w.text.includes('lane captain'))).toHaveLength(1)
    // captain respawn cùng pane — hired_at upsert mới hơn, pane không đổi
    h.advance(10 * MIN)
    workers[0] = { pane: 'term_capA', name: 'captain', dispatch: '', hiredAt: T0 + 10 * MIN }
    workers[1] = { pane: 'term_capB', name: 'captain', dispatch: '', hiredAt: T0 + 10 * MIN }
    await h.wd.checkTick('orca')
    const lane = h.calls.warns.filter((w) => w.text.includes('lane captain'))
    expect(lane).toHaveLength(2)
  })

  it('cùng pane + cùng hired_at (không respawn) → vẫn chỉ 1 lần', async () => {
    const workers = captains()
    const h = makeHarness({ workers, live: new Set(['term_capA', 'term_capB']), smithMsgAt: 0, roomMsgAt: 0 })
    await h.wd.checkTick('orca')
    h.advance(10 * MIN)
    await h.wd.checkTick('orca')
    expect(h.calls.warns.filter((w) => w.text.includes('lane captain'))).toHaveLength(1)
  })
})
