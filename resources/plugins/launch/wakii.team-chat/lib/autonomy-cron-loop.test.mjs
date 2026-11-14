// HOI-25 Slice 1 — headless cron loop in-process (CEO duyệt design 14/11 +
// [PLAN] weaver 14/11 duyệt bởi Captain): wire decideTick vào tick plugin host.
// Module thuần DI (pattern captain-reprompt.test.mjs) — mock hết seams, KHÔNG
// DB thật, KHÔNG process. Ghi chú duyệt Captain: guard spawn-in-flight chỉ
// CHẶN SPAWN MỚI, không giết session claude đang chạy (loop không có quyền
// kill — test khẳng định không đường kill).
import { describe, expect, it, vi } from 'vitest'
import { createAutonomyCronLoop, buildCronSpawnCommand } from './autonomy-cron-loop.mjs'

const S = (over = {}) => ({
  enabled: true,
  taskSource: { kind: 'linear', projectId: 'proj', stateIds: ['Todo'], ...over },
  maxConcurrent: 1,
})

const T = (over = {}) => ({ id: 't1', room: 'orca', identifier: 'HOI-25', status: 'queued', attempts: 0, created_at: 1, updated_at: 100, ...over })

// Seam set chuẩn — mỗi test override cái cần.
function makeSeams(over = {}) {
  const seams = {
    decideTick: undefined, // inject thật ở helper dưới (mặc định loop tự import)
    readSettings: vi.fn(async () => S()),
    readTickets: vi.fn(async () => [T()]),
    getEmpty: vi.fn(async () => 0),
    setEmpty: vi.fn(async () => {}),
    claimSpawn: vi.fn(async () => true),
    readInFlight: vi.fn(async () => null),
    markInFlight: vi.fn(async () => {}),
    runCaptain: vi.fn(async () => {}),
    markBlocked: vi.fn(async () => {}),
    postRoom: vi.fn(async () => {}),
    clearCronState: vi.fn(async () => {}),
    log: vi.fn(),
    now: () => 1_000_000,
    cronIntervalMs: 7 * 60_000,
    inFlightMs: 25 * 60_000,
    maxEmpty: 3,
    maxAttempts: 2,
    ...over,
  }
  return seams
}

describe('HOI-25 slice 1 — throttle 7 phút/room', () => {
  it('tick thứ 2 trong cửa sổ interval → throttled, KHÔNG gọi decideTick seams', async () => {
    const seams = makeSeams()
    const loop = createAutonomyCronLoop(seams)
    const first = await loop.cronTick('orca')
    expect(first.action).not.toBe('throttled')
    const second = await loop.cronTick('orca')
    expect(second.action).toBe('throttled')
    // readSettings chỉ tick đầu đọc (tick 2 chặn trước khi đụng seams)
    expect(seams.readSettings).toHaveBeenCalledTimes(1)
  })
  it('room khác throttle độc lập', async () => {
    const loop = createAutonomyCronLoop(makeSeams())
    await loop.cronTick('orca')
    const r = await loop.cronTick('orca-dev')
    expect(r.action).not.toBe('throttled')
  })
  it('hết interval → decide chạy lại', async () => {
    let t = 1_000_000
    const loop = createAutonomyCronLoop(makeSeams({ now: () => t }))
    await loop.cronTick('orca')
    t += 7 * 60_000 + 1
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('spawn')
  })
})

describe('HOI-25 slice 1 — kill switch kép', () => {
  it('off (enabled=false) → clearCronState + 1 tin tổng kết room, KHÔNG spawn', async () => {
    const seams = makeSeams({ readSettings: vi.fn(async () => ({ enabled: false })) })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('off')
    expect(seams.clearCronState).toHaveBeenCalledWith('orca')
    expect(seams.postRoom).toHaveBeenCalledTimes(1)
    expect(seams.postRoom.mock.calls[0][0]).toBe('orca')
    expect(seams.runCaptain).not.toHaveBeenCalled()
  })
  it('disband (empty≥3) → markBlocked (nếu có) + clearCronState + 1 tin tổng kết', async () => {
    const seams = makeSeams({
      readTickets: vi.fn(async () => []),
      getEmpty: vi.fn(async () => 2), // +1 = 3 → disband
    })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('disband')
    expect(seams.clearCronState).toHaveBeenCalledWith('orca')
    expect(seams.postRoom).toHaveBeenCalledTimes(1)
    expect(seams.runCaptain).not.toHaveBeenCalled()
  })
  it('disband có blockedIds → markBlocked trước khi dọn state', async () => {
    const seams = makeSeams({
      readTickets: vi.fn(async () => [T({ attempts: 2 })]), // cap → blockedIds
      getEmpty: vi.fn(async () => 2),
    })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('disband')
    expect(seams.markBlocked).toHaveBeenCalledWith('orca', ['t1'])
  })
  it('scope-empty → giữ nguyên state, KHÔNG đếm vòng trống, KHÔNG post', async () => {
    const seams = makeSeams({ readSettings: vi.fn(async () => S({ projectId: '', stateIds: [] })) })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('scope-empty')
    expect(seams.setEmpty).not.toHaveBeenCalled()
    expect(seams.postRoom).not.toHaveBeenCalled()
    expect(seams.clearCronState).not.toHaveBeenCalled()
  })
})

describe('HOI-25 slice 1 — spawn headless + guard double-run', () => {
  it('spawn thắng claim → runCaptain(ticket) + markInFlight + reset empty về 0', async () => {
    const seams = makeSeams({ getEmpty: vi.fn(async () => 2) })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('spawn')
    expect(seams.runCaptain).toHaveBeenCalledWith('orca', expect.objectContaining({ id: 't1' }))
    expect(seams.markInFlight).toHaveBeenCalledWith('orca', expect.objectContaining({ id: 't1' }), 1_000_000)
    expect(seams.setEmpty).toHaveBeenCalledWith('orca', 0)
    expect(seams.postRoom).not.toHaveBeenCalled() // tin mốc do session headless tự post, loop không post
  })
  it('spawn-in-flight CÒN TƯƠI (<25 phút) → busy, KHÔNG claim KHÔNG spawn MỚI (session đang chạy không bị đụng)', async () => {
    const seams = makeSeams({ readInFlight: vi.fn(async () => ({ at: 1_000_000 - 60_000 })) })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('busy')
    expect(seams.claimSpawn).not.toHaveBeenCalled()
    expect(seams.runCaptain).not.toHaveBeenCalled()
    // duyệt Captain: guard chỉ chặn spawn mới — không có seam kill nào được gọi
    expect(Object.values(seams).filter((f) => f && f.mock && /kill/i.test(f.mock.calls.map(String).join()))).toHaveLength(0)
  })
  it('spawn-in-flight QUÁ HẠN (≥25 phút) → cho spawn mới (không kẹt vĩnh viễn khi session chết im)', async () => {
    const seams = makeSeams({ readInFlight: vi.fn(async () => ({ at: 1_000_000 - 26 * 60_000 })) })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('spawn')
    expect(seams.runCaptain).toHaveBeenCalled()
  })
  it('thua claim kv (host khác vừa thắng) → busy, KHÔNG spawn trùng', async () => {
    const seams = makeSeams({ claimSpawn: vi.fn(async () => false) })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('busy')
    expect(seams.runCaptain).not.toHaveBeenCalled()
    expect(seams.markInFlight).not.toHaveBeenCalled()
  })
  it('blockedIds chạm cap attempts → markBlocked, ticket đó KHÔNG retry', async () => {
    const seams = makeSeams({
      readTickets: vi.fn(async () => [T({ id: 't1', attempts: 2 }), T({ id: 't2', attempts: 0, created_at: 2 })]),
    })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('spawn')
    expect(seams.markBlocked).toHaveBeenCalledWith('orca', ['t1'])
    expect(seams.runCaptain.mock.calls[0][1].id).toBe('t2') // pick eligible
  })
})

describe('HOI-25 slice 1 — idle đếm vòng trống', () => {
  it('idle → setEmpty(emptyCount tăng dần), KHÔNG spawn KHÔNG post', async () => {
    const seams = makeSeams({ readTickets: vi.fn(async () => []), getEmpty: vi.fn(async () => 0) })
    const loop = createAutonomyCronLoop(seams)
    const r = await loop.cronTick('orca')
    expect(r.action).toBe('idle')
    expect(seams.setEmpty).toHaveBeenCalledWith('orca', 1)
    expect(seams.postRoom).not.toHaveBeenCalled()
  })
})

describe('HOI-25 — caffeinate wrap job nền dài (luật đứng idle sleep)', () => {
  it('darwin → caffeinate -is bọc claude -p', () => {
    const r = buildCronSpawnCommand('/usr/local/bin/claude', ['-p', 'brief', '--dangerously-skip-permissions'], 'darwin')
    expect(r.cmd).toBe('caffeinate')
    expect(r.args).toEqual(['-is', '/usr/local/bin/claude', '-p', 'brief', '--dangerously-skip-permissions'])
  })
  it('platform khác → giữ nguyên command', () => {
    const r = buildCronSpawnCommand('claude', ['-p', 'brief'], 'linux')
    expect(r).toEqual({ cmd: 'claude', args: ['-p', 'brief'] })
  })
})

describe('HOI-25 slice 1 — decideTick inject (dev pilot seam)', () => {
  it('inject decideTick thuần được dùng thay vì bản tự import', async () => {
    const decide = vi.fn(() => ({ action: 'idle', emptyCount: 1 }))
    const seams = makeSeams({ readTickets: vi.fn(async () => []) })
    const loop = createAutonomyCronLoop({ ...seams, decideTick: decide })
    await loop.cronTick('orca')
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({
      settings: expect.objectContaining({ enabled: true }),
      tickets: [],
      emptyCount: 0,
      maxEmpty: 3,
      maxAttempts: 2,
    }))
  })
})
