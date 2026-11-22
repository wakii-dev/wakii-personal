// HOI-25 Slice 2 — pane persistence (CEO + Wakii duyệt [PLAN] 14/11): test
// respawn captain giữ context. Module DI thuần — mock hết seams (KHÔNG DB
// thật, KHÔNG process). Ghi chú duyệt được test riêng: cron headless
// in-flight → SKIP respawn (không 2 captain cùng room).
import { describe, expect, it, vi } from 'vitest'
import { createCaptainRespawn, paneMatches, encodeCwdProject } from './captain-respawn.mjs'

const PANE = 'term_aaaa1111-0000-0000-0000-000000000000'
const PANE2 = 'term_bbbb2222-0000-0000-0000-000000000000'
const SESS = { sessionId: '6ec1960f-bd14-440b-880c-1548b874b1fd', cwd: '/repo', at: 1 }

// Seam set chuẩn — mỗi test override cái cần. Mặc định: captain CHẾT, có
// ticket active, cron rảnh, session hợp lệ → respawn resume thành công.
function makeSeams(over = {}) {
  const seams = {
    listCaptains: vi.fn(async () => [{ pane: PANE, worktree: '/repo' }]),
    livePanes: vi.fn(async () => new Set()),
    hasActiveTickets: vi.fn(async () => true),
    cronBusy: vi.fn(async () => false),
    readRoomSession: vi.fn(async () => SESS),
    writeRoomSession: vi.fn(async () => {}),
    readPaneSession: vi.fn(async () => null),
    paneIdentity: vi.fn(async () => 'tab:leaf'),
    sessionValid: vi.fn(async () => true),
    resolveWorktree: vi.fn(async () => '/repo'),
    claimRespawn: vi.fn(async () => true),
    claimEscalate: vi.fn(async () => true),
    endCaptainRows: vi.fn(async () => 1),
    putCaptainRow: vi.fn(async () => {}),
    spawnResume: vi.fn(async () => PANE2),
    spawnFresh: vi.fn(async () => PANE2),
    warn: vi.fn(async () => {}),
    postRoom: vi.fn(async () => {}),
    log: vi.fn(),
  }
  return { ...seams, ...over }
}

describe('paneMatches', () => {
  it('khớp prefix 2 chiều + rỗng không khớp gì', () => {
    expect(paneMatches(PANE.slice(0, 17), PANE)).toBe(true)
    expect(paneMatches(PANE, PANE.slice(0, 17))).toBe(true)
    expect(paneMatches(PANE, PANE)).toBe(true)
    expect(paneMatches('', PANE)).toBe(false)
    expect(paneMatches(PANE, '')).toBe(false)
    expect(paneMatches(PANE, PANE2)).toBe(false)
  })
})

describe('encodeCwdProject', () => {
  it('encode "/" và "." thành "-" như dir project claude', () => {
    expect(encodeCwdProject('/Users/hoivu/Desktop/projects/orca'))
      .toBe('-Users-hoivu-Desktop-projects-orca')
    expect(encodeCwdProject('/tmp/a.b')).toBe('-tmp-a-b')
    expect(encodeCwdProject('')).toBe('')
  })
})

describe('createCaptainRespawn.checkTick', () => {
  it('captain sống → alive + sync session pane-level → room-level kv', async () => {
    const s = makeSeams({
      livePanes: vi.fn(async () => new Set([PANE])),
      readPaneSession: vi.fn(async () => SESS),
    })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('alive')
    expect(out.syncedSession).toBe(SESS.sessionId)
    expect(s.writeRoomSession).toHaveBeenCalledWith('orca', expect.objectContaining({ sessionId: SESS.sessionId, pane: PANE }))
    expect(s.spawnResume).not.toHaveBeenCalled()
  })

  it('captain sống + pane identity thiếu → giữ room kv cũ (không write)', async () => {
    const s = makeSeams({
      livePanes: vi.fn(async () => new Set([PANE])),
      paneIdentity: vi.fn(async () => null),
    })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('alive')
    expect(s.writeRoomSession).not.toHaveBeenCalled()
  })

  it('không ticket active → idle, không respawn', async () => {
    const s = makeSeams({ hasActiveTickets: vi.fn(async () => false) })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('idle')
    expect(s.spawnResume).not.toHaveBeenCalled()
  })

  it('GHI CHÚ DUYỆT: cron headless in-flight → skip-cron, không respawn', async () => {
    const s = makeSeams({ cronBusy: vi.fn(async () => true) })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('skip-cron')
    expect(s.spawnResume).not.toHaveBeenCalled()
    expect(s.spawnFresh).not.toHaveBeenCalled()
  })

  it('chết + session hợp lệ → respawn qua claude --resume, registry cũ end + row mới', async () => {
    const s = makeSeams()
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('respawn')
    expect(out.mode).toBe('resume')
    expect(s.spawnResume).toHaveBeenCalledWith('orca', '/repo', SESS.sessionId)
    expect(s.endCaptainRows).toHaveBeenCalledWith('orca', PANE2)
    expect(s.putCaptainRow).toHaveBeenCalledWith(PANE2, 'orca', '/repo')
    expect(s.postRoom).toHaveBeenCalledWith('orca', expect.stringContaining('--resume'))
    expect(s.spawnFresh).not.toHaveBeenCalled()
  })

  it('session rỗng / không hợp lệ → fallback spawn fresh (không resume)', async () => {
    for (const over of [
      { readRoomSession: vi.fn(async () => null) },
      { sessionValid: vi.fn(async () => false) },
    ]) {
      const s = makeSeams(over)
      const out = await createCaptainRespawn(s).checkTick('orca')
      expect(out.action).toBe('respawn')
      expect(out.mode).toBe('fresh')
      expect(s.spawnResume).not.toHaveBeenCalled()
      expect(s.spawnFresh).toHaveBeenCalledWith('orca', '/repo')
    }
  })

  it('spawn resume fail → fallback spawn fresh', async () => {
    const s = makeSeams({ spawnResume: vi.fn(async () => '') })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.mode).toBe('fresh')
    expect(s.spawnFresh).toHaveBeenCalled()
  })

  it('GUARD 15ph: claim thua → throttled + ⚠️ escalation dedupe, không respawn lần 2', async () => {
    const s = makeSeams({ claimRespawn: vi.fn(async () => false) })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('throttled')
    expect(out.warned).toBe(true)
    expect(s.warn).toHaveBeenCalledWith('orca', expect.stringContaining('RESPAWN-LOOP'))
    expect(s.spawnResume).not.toHaveBeenCalled()
    // Bucket cùng mốc → escalation dedupe claim đúng bucket đó
    const bucket = s.claimEscalate.mock.calls[0][1]
    expect(s.claimRespawn.mock.calls[0][1]).toBe(bucket)
  })

  it('escalation dedupe thua → không post ⚠️ lần 2', async () => {
    const s = makeSeams({ claimRespawn: vi.fn(async () => false), claimEscalate: vi.fn(async () => false) })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('throttled')
    expect(out.warned).toBeUndefined()
    expect(s.warn).not.toHaveBeenCalled()
  })

  it('spawn tổng thể fail (resume + fresh đều rỗng) → ⚠️ RESPAWN-FAIL, không ghi registry', async () => {
    const s = makeSeams({ spawnResume: vi.fn(async () => ''), spawnFresh: vi.fn(async () => '') })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('fail')
    expect(s.warn).toHaveBeenCalledWith('orca', expect.stringContaining('RESPAWN-FAIL'))
    expect(s.putCaptainRow).not.toHaveBeenCalled()
  })

  it('livePanes fail/rỗng + không có row captain → coi captain chết → đi tiếp guard', async () => {
    const s = makeSeams({ livePanes: vi.fn(async () => { throw new Error('cli die') }) })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('respawn') // guard còn, vẫn respawn (fail-safe ngược watchdog: chết = respawn có guard)
  })

  it('lỗi seam ném exception → action error, không ném ra ngoài (tick 2s sống)', async () => {
    const s = makeSeams({ hasActiveTickets: vi.fn(async () => { throw new Error('db lock') }) })
    const out = await createCaptainRespawn(s).checkTick('orca')
    expect(out.action).toBe('error')
    expect(out.error).toContain('db lock')
  })
})
