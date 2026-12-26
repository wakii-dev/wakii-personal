// HOI-53 mục 3 — session report tự động: captain spawn/vào room lần đầu →
// plugin post 1 tin tóm tắt phiên (tickets active, PR đang mở, quả chốt gần
// nhất — nguồn tickets DB, không bịa). buildSessionReport thuần (DB mock);
// maybePostSessionReport kv mốc chống spam repeated spawn. KHÔNG network.
import { describe, expect, it } from 'vitest'
import { buildSessionReport, maybePostSessionReport } from './session-report.mjs'

const activeRow = (id, identifier, status, extra = {}) => ({ id, identifier, status, prUrl: null, prState: null, title: `t ${  identifier}`, ...extra })

describe('buildSessionReport — tóm tắt từ dữ liệu DB truyền vào (không bịa)', () => {
  it('đủ 3 phần: active theo state, pr_open kèm pr_url, last done', () => {
    const text = buildSessionReport({
      active: [
        activeRow('1', 'HOI-51', 'building'),
        activeRow('2', 'HOI-52', 'pr_open', { prUrl: 'https://github.com/wakii-dev/wakii/pull/184', prState: 'open' }),
      ],
      lastDone: activeRow('3', 'HOI-50', 'done'),
      room: 'orca',
    })
    expect(text).toContain('building:1 (HOI-51)')
    expect(text).toContain('HOI-52')
    expect(text).toContain('pull/184')
    expect(text).toContain('HOI-50')
    expect(text).toContain('#orca')
  })

  it('room trống việc — không bịa số liệu, nói rõ rỗng', () => {
    const text = buildSessionReport({ active: [], lastDone: null, room: 'x' })
    expect(text).toContain('#x')
    expect(text).not.toContain('undefined')
    expect(text).not.toContain('NaN')
  })

  it('pr_open thiếu pr_url → không crash, ghi (chưa có link)', () => {
    const text = buildSessionReport({ active: [activeRow('1', 'HOI-53', 'pr_open')], lastDone: null, room: 'x' })
    expect(text).toContain('HOI-53')
    expect(text).toContain('chưa có link')
  })
})

describe('maybePostSessionReport — 1 tin/spawn, kv mốc chống spam repeated spawn', () => {
  const mkDeps = ({ st = null, now = 1_000_000 } = {}) => {
    const calls = { announced: [], set: null }
    return {
      deps: {
        room: 'orca',
        buildReport: () => '📋 report #orca',
        getReportAt: async () => st,
        setReportAt: async (_room, at) => { calls.set = at },
        announce: async (_room, text) => { calls.announced.push(text) },
        now: () => now,
        throttleMs: 30 * 60_000,
        log: () => {},
      },
      calls,
    }
  }

  it('lần đầu (kv trống) → post + set mốc', async () => {
    const { deps, calls } = mkDeps()
    const out = await maybePostSessionReport(deps)
    expect(out.posted).toBe(true)
    expect(calls.announced).toEqual(['📋 report #orca'])
    expect(calls.set).toBe(1_000_000)
  })

  it('re-spawn trong cửa sổ throttle → không spam (no-op)', async () => {
    const { deps, calls } = mkDeps({ st: 1_000_000, now: 1_000_000 + 60_000 })
    const out = await maybePostSessionReport(deps)
    expect(out.posted).toBe(false)
    expect(calls.announced).toEqual([])
    expect(calls.set).toBe(null)
  })

  it('spawn sau khi hết cửa sổ → post lại + mốc tiến', async () => {
    const { deps, calls } = mkDeps({ st: 1_000_000, now: 1_000_000 + 31 * 60_000 })
    const out = await maybePostSessionReport(deps)
    expect(out.posted).toBe(true)
    expect(calls.set).toBe(1_000_000 + 31 * 60_000)
  })

  it('announce lỗi → không set mốc (tick/spawn kế thử lại)', async () => {
    const { deps, calls } = mkDeps()
    const out = await maybePostSessionReport({ ...deps, announce: async () => { throw new Error('room down') } })
    expect(out.posted).toBe(false)
    expect(calls.set).toBe(null)
  })
})
