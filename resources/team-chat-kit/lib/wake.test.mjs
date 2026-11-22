// Wake captain — spawn đúng instance dev + lỗi KHÔNG bị nuốt (bug 14/11:
// .catch(() => null) nuốt wake fail + env thiếu ORCA_USER_DATA_PATH nối nhầm
// daemon PROD → alive-check thấy captain cũ "còn sống" → exit 0 không spawn).
// Pure lib — KHÔNG mạng, KHÔNG DB thật.
import { describe, expect, it } from 'vitest'
import { createWake, captainSpawnEnv, deliverWakeInject, WAKE_INJECT_TEXT } from './wake.mjs'
import { orcaCliEnv } from './orca-cli-bin.mjs'

const silentOrca = () => ({ log: (...a) => { logs.push(a.join(' ')) }, host: { call: async () => ({}) } })
let logs = []
const freshOrca = () => { logs = []; return silentOrca() }

describe('orcaCliEnv — mọi exec CLI nối đúng daemon instance (bug 14/11 lần 3)', () => {
  it('dev: plugin host chỉ có ORCA_APP_DATA → derive ORCA_USER_DATA_PATH (CLI con resolve daemon qua biến này)', () => {
    const env = orcaCliEnv({ PATH: '/usr/bin', ORCA_APP_DATA: '/data/orca-dev' })
    expect(env.ORCA_USER_DATA_PATH).toBe('/data/orca-dev')
    // không đâm biến lạ vào env của process con
    expect(env.PATH).toBe('/usr/bin')
  })

  it('prod: không biến nào → KHÔNG set, CLI dùng default platform path', () => {
    const env = orcaCliEnv({ PATH: '/usr/bin' })
    expect(env.ORCA_USER_DATA_PATH).toBeUndefined()
  })

  it('ORCA_USER_DATA_PATH có sẵn (pane shell daemon-inject) → giữ nguyên', () => {
    const env = orcaCliEnv({ PATH: '/usr/bin', ORCA_USER_DATA_PATH: '/data/orca-dev' })
    expect(env.ORCA_USER_DATA_PATH).toBe('/data/orca-dev')
  })

  it('captainSpawnEnv = orcaCliEnv + ORCA_BIN pin', () => {
    const env = captainSpawnEnv({ PATH: '/usr/bin', ORCA_APP_DATA: '/data/orca-dev' })
    expect(env.ORCA_BIN).toBeTruthy()
    expect(env.ORCA_USER_DATA_PATH).toBe('/data/orca-dev')
  })
})

describe('captainSpawnEnv — nối đúng instance daemon', () => {
  it('dev: ORCA_APP_DATA không có ORCA_USER_DATA_PATH → derive từ ORCA_APP_DATA', () => {
    const env = captainSpawnEnv({ PATH: '/usr/bin', HOME: '/h', ORCA_APP_DATA: '/data/orca-dev', ORCA_BIN: '' })
    expect(env.ORCA_USER_DATA_PATH).toBe('/data/orca-dev')
  })

  it('prod: không ORCA_USER_DATA_PATH lẫn ORCA_APP_DATA → KHÔNG set (giữ default platform)', () => {
    const env = captainSpawnEnv({ PATH: '/usr/bin', HOME: '/h' })
    expect(env.ORCA_USER_DATA_PATH).toBeUndefined()
  })

  it('ORCA_USER_DATA_PATH có sẵn → không ghi đè', () => {
    const env = captainSpawnEnv({ PATH: '/usr/bin', ORCA_APP_DATA: '/data/orca-dev', ORCA_USER_DATA_PATH: '/data/orca-dev' })
    expect(env.ORCA_USER_DATA_PATH).toBe('/data/orca-dev')
  })
})

describe('createWake.spawnWorktreeCaptain — env truyền đúng vào bin', () => {
  it('execFile nhận env đã derive ORCA_USER_DATA_PATH (không nối nhầm daemon PROD)', async () => {
    const seen = []
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      execFile: (_bin, _args, opts, cb) => { seen.push(opts.env); cb(null, '', '') },
    })
    const r = await wakeCaptainFor('orca')
    expect(seen).toHaveLength(1)
    expect(seen[0].ORCA_USER_DATA_PATH).toBe(process.env.ORCA_USER_DATA_PATH || process.env.ORCA_APP_DATA || undefined)
    expect(r).toEqual({ wt: '/wt/orca' })
  })

  it('bin fail → trả { error } thay vì im lặng', async () => {
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      execFile: (_bin, _args, _opts, cb) => cb(new Error('boom'), '', 'bin chết'),
    })
    const r = await wakeCaptainFor('orca')
    expect(r && r.error).toBeTruthy()
  })
})

describe('wakeCaptainFor — KHÔNG nuốt lỗi wake', () => {
  it('launchFloating văng → log lỗi rõ ràng (trước đây .catch(() => null) nuốt)', async () => {
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '',
      // deps.launchFloating không inject được qua createWake — seam thật là
      // orca.host.call; làm nó văng để mô phỏng wake fail.
    })
    orca.host.call = async () => { throw new Error('launch thất bại') }
    const r = await wakeCaptainFor('orca')
    expect(r).toBeNull()
    expect(logs.join('\n')).toMatch(/\[wake\].*lỗi.*launch thất bại/)
  })
})

// wakingRooms persist (quick-win CEO 14/11): Map room→at + hook onWakeChange —
// main lưu kv mỗi lần set đổi, seed lại khi start (crash giữa wake không
// chặn wake mãi: seed quá hạn bị bỏ).
describe('wakingRooms — Map timestamp + onWakeChange + seed', () => {
  it('wake còn treo → wakingRooms có room→at; xong → rỗng; onWakeChange báo mỗi lần đổi', async () => {
    const seen = []
    const orca = freshOrca()
    const { wakeCaptainFor, wakingRooms } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      execFile: (_bin, _args, _opts, cb) => setTimeout(() => cb(null, '', ''), 20),
      onWakeChange: (entries) => seen.push([...entries]),
    })
    expect(wakingRooms instanceof Map).toBe(true)
    const p = wakeCaptainFor('orca')
    await new Promise((r) => setTimeout(r, 5)) // đang in-flight
    expect(wakingRooms.size).toBe(1)
    expect(typeof wakingRooms.get('orca')).toBe('number')
    await p
    expect(wakingRooms.size).toBe(0)
    expect(seen[0]).toEqual([['orca', seen[0][0][1]]])
    expect(seen.at(-1)).toEqual([])
  })

  it('2 wake trùng room đang in-flight → chỉ spawn 1 (guard Map như Set cũ)', async () => {
    let spawns = 0
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      execFile: (_bin, _args, _opts, cb) => { spawns += 1; setTimeout(() => cb(null, '', ''), 20) },
    })
    const [a, b] = await Promise.all([wakeCaptainFor('orca'), wakeCaptainFor('orca')])
    expect(spawns).toBe(1)
    expect(a).toEqual({ wt: '/wt/orca' })
    expect(b).toBeNull()
  })

  it('seed wakingRooms từ kv (restart simulation): entry còn tươi → tick đầu không spawn đè', async () => {
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      seedWakingRooms: [['orca', Date.now()]],
      execFile: (_bin, _args, _opts, cb) => cb(null, '', ''),
    })
    expect(await wakeCaptainFor('orca')).toBeNull()
  })

  it('seed quá hạn in-flight (crash cũ) → bị bỏ, wake chạy bình thường', async () => {
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      seedWakingRooms: [['orca', Date.now() - 10 * 60_000]],
      execFile: (_bin, _args, _opts, cb) => cb(null, '', ''),
    })
    expect((await wakeCaptainFor('orca')).wt).toBe('/wt/orca')
  })
})

// HOI-53 mục 3 — onCaptainWake: fire sau spawn thành công, lỗi hook không giết wake.
describe('onCaptainWake — session report sau spawn (HOI-53 mục 3)', () => {
  it('wake thành công → hook nhận đúng room', async () => {
    const orca = freshOrca()
    const hits = []
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '',
      onCaptainWake: async (room) => { hits.push(room) },
    })
    await wakeCaptainFor('orca')
    expect(hits).toEqual(['orca'])
  })

  it('hook văng → log lỗi, wake vẫn trả kết quả không throw', async () => {
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '',
      onCaptainWake: async () => { throw new Error('report chết') },
    })
    const r = await wakeCaptainFor('orca')
    expect(r).not.toBeNull()
    expect(logs.join('\n')).toMatch(/session report.*report chết/)
  })

  it('wake fail → hook KHÔNG fire (không report captain không tồn tại)', async () => {
    const orca = freshOrca()
    const hits = []
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '',
      onCaptainWake: async (room) => { hits.push(room) },
    })
    orca.host.call = async () => { throw new Error('launch thất bại') }
    await wakeCaptainFor('orca')
    expect(hits).toEqual([])
  })
})

// FIX HOI-2FIX — inject wake vào captain pane sống phải CONFIRM delivery
// (turn start qua seam --wait-submit) + retry 1 lần sau 60s + ⚠️ room khi
// fail 2 lần. HOI-50: fire-and-forget cũ hụt âm thầm.
describe('deliverWakeInject — confirm delivery + retry 1 lần', () => {
  const harness = (injectImpl) => {
    const calls = { injects: [], sleeps: [], logs: [], announces: [] }
    const deps = {
      room: 'orca', pane: 'term_cap1',
      inject: async (room, pane, text) => { calls.injects.push({ room, pane, text }); return injectImpl(calls.injects.length) },
      sleep: async (ms) => { calls.sleeps.push(ms) },
      retryDelayMs: 60_000,
      log: (m) => { calls.logs.push(m) },
      announce: (room, text) => { calls.announces.push({ room, text }) },
    }
    return { calls, deps }
  }

  it('inject OK lần đầu → đúng 1 lần, KHÔNG sleep, KHÔNG ⚠️ (success → không retry)', async () => {
    const h = harness(() => true)
    const ok = await deliverWakeInject(h.deps)
    expect(ok).toBe(true)
    expect(h.calls.injects).toHaveLength(1)
    expect(h.calls.injects[0].text).toBe(WAKE_INJECT_TEXT)
    expect(h.calls.sleeps).toHaveLength(0)
    expect(h.calls.announces).toHaveLength(0)
  })

  it('inject fail → retry đúng 1 lần sau 60s → OK lần 2 → không ⚠️', async () => {
    const h = harness((n) => n === 1 ? false : true)
    const ok = await deliverWakeInject(h.deps)
    expect(ok).toBe(true)
    expect(h.calls.injects).toHaveLength(2)
    expect(h.calls.sleeps).toEqual([60_000])
    expect(h.calls.announces).toHaveLength(0)
  })

  it('inject fail cả 2 lần → log [wake] delivery FAIL + ĐÚNG 1 tin ⚠️ room', async () => {
    const h = harness(() => { throw new Error('CLI chết') })
    const ok = await deliverWakeInject(h.deps)
    expect(ok).toBe(false)
    expect(h.calls.injects).toHaveLength(2) // thử đúng 2 lần, không loop vô hạn
    expect(h.calls.sleeps).toEqual([60_000])
    expect(h.calls.logs.join('\n')).toMatch(/\[wake\] delivery FAIL room #orca pane term_cap1/)
    expect(h.calls.announces).toHaveLength(1)
    expect(h.calls.announces[0].room).toBe('orca')
    expect(h.calls.announces[0].text).toMatch(/⚠️/)
  })
})

// FIX HOI-2FIX — wakeCaptainFor: room autonomy-enabled + captain pane sống →
// inject vào pane (không gọi bin spawn); seam default (không autonomy) → đường
// spawn cũ nguyên vẹn.
describe('wakeCaptainFor — captain pane sống + autonomy → inject có confirm', () => {
  it('autonomy enabled + pane sống → inject OK, KHÔNG spawn bin, trả { injected, pane }', async () => {
    let spawns = 0
    const injects = []
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      readAutonomy: async () => ({ enabled: true }),
      findCaptainPane: async () => 'term_cap1',
      inject: async (_room, pane, text) => { injects.push({ pane, text }); return true },
      sleep: async () => {},
      execFile: (_bin, _args, _opts, cb) => { spawns += 1; cb(null, '', '') },
    })
    const r = await wakeCaptainFor('orca')
    expect(r).toEqual({ injected: true, pane: 'term_cap1' })
    expect(injects).toHaveLength(1)
    expect(injects[0].text).toBe(WAKE_INJECT_TEXT)
    expect(spawns).toBe(0) // captain sống → không đụng bin spawn (replace-on-stale cũ bỏ qua im lặng)
  })

  it('inject fail 2 lần → ⚠️ room, trả { injected: false, pane }, vẫn không spawn đè captain sống', async () => {
    let spawns = 0
    const announces = []
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      readAutonomy: async () => ({ enabled: true }),
      findCaptainPane: async () => 'term_cap1',
      inject: async () => false,
      sleep: async () => {},
      announce: async (_room, text) => { announces.push(text) },
      execFile: (_bin, _args, _opts, cb) => { spawns += 1; cb(null, '', '') },
    })
    const r = await wakeCaptainFor('orca')
    expect(r).toEqual({ injected: false, pane: 'term_cap1' })
    expect(spawns).toBe(0)
    expect(announces).toHaveLength(1)
    expect(announces[0]).toMatch(/⚠️/)
    expect(logs.join('\n')).toMatch(/delivery FAIL/)
  })

  it('autonomy enabled + captain pane CHẾT → rơi xuống đường spawn cũ', async () => {
    let spawns = 0
    const injects = []
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      readAutonomy: async () => ({ enabled: true }),
      findCaptainPane: async () => '',
      inject: async () => { injects.push(1); return true },
      execFile: (_bin, _args, _opts, cb) => { spawns += 1; cb(null, '', '') },
    })
    const r = await wakeCaptainFor('orca')
    expect(r).toEqual({ wt: '/wt/orca' })
    expect(spawns).toBe(1)
    expect(injects).toHaveLength(0)
  })

  it('readAutonomy fail → fallback đường spawn cũ (không inject)', async () => {
    let spawns = 0
    const orca = freshOrca()
    const { wakeCaptainFor } = createWake(orca, {
      resolveRoomWorktree: async () => '/wt/orca',
      readAutonomy: async () => { throw new Error('settings chết') },
      findCaptainPane: async () => 'term_cap1',
      execFile: (_bin, _args, _opts, cb) => { spawns += 1; cb(null, '', '') },
    })
    const r = await wakeCaptainFor('orca')
    expect(r).toEqual({ wt: '/wt/orca' })
    expect(spawns).toBe(1)
  })
})
