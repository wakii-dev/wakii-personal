// Wake captain — spawn đúng instance dev + lỗi KHÔNG bị nuốt (bug 14/11:
// .catch(() => null) nuốt wake fail + env thiếu ORCA_USER_DATA_PATH nối nhầm
// daemon PROD → alive-check thấy captain cũ "còn sống" → exit 0 không spawn).
// Pure lib — KHÔNG mạng, KHÔNG DB thật.
import { describe, expect, it } from 'vitest'
import { createWake, captainSpawnEnv } from './wake.mjs'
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
