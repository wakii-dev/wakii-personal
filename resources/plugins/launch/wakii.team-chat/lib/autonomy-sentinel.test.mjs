// HOI-46 TASK B2 — test sentinel: runSmoke inject (mock runner, KHÔNG chạy
// vitest thật) — xanh/đỏ/runner nổ + text 🔴 regression đề xuất revert.
import { describe, expect, it } from 'vitest'
import { runSentinel, buildRegressionText } from './autonomy-sentinel.mjs'

const T1 = { identifier: 'WAK-101', prUrl: 'https://github.com/x/pr/1' }
const T2 = { identifier: 'WAK-102', prUrl: 'https://github.com/x/pr/2' }

describe('runSentinel — smoke sau merge', () => {
  it('smoke xanh → passed, không failed', async () => {
    const calls = []
    const r = await runSentinel([T1], { runSmoke: async (t) => { calls.push(t.identifier); return { ok: true, output: 'ok' } } })
    expect(calls).toEqual(['WAK-101'])
    expect(r.passed).toEqual([T1])
    expect(r.failed).toEqual([])
  })

  it('smoke đỏ → failed kèm output', async () => {
    const r = await runSentinel([T1], { runSmoke: async () => ({ ok: false, output: '1 fail' }) })
    expect(r.passed).toEqual([])
    expect(r.failed).toHaveLength(1)
    expect(r.failed[0].ticket).toEqual(T1)
    expect(r.failed[0].output).toBe('1 fail')
  })

  it('runner nổ → coi là fail, KHÔNG crash', async () => {
    const r = await runSentinel([T1], { runSmoke: async () => { throw new Error('vitest kill') } })
    expect(r.failed).toHaveLength(1)
    expect(r.failed[0].output).toContain('vitest kill')
  })

  it('nhiều ticket lần lượt — mixed xanh/đỏ', async () => {
    const r = await runSentinel([T1, T2], { runSmoke: async (t) => ({ ok: t.identifier === 'WAK-101', output: '' }) })
    expect(r.passed.map((t) => t.identifier)).toEqual(['WAK-101'])
    expect(r.failed.map((f) => f.ticket.identifier)).toEqual(['WAK-102'])
  })
})

describe('buildRegressionText — tin 🔴 + đề xuất revert', () => {
  it('đủ identifier + prUrl + output đuôi + đề xuất revert', () => {
    const text = buildRegressionText(T1, 'line1\nline2\nFAIL x.test.mjs')
    expect(text).toContain('🔴')
    expect(text).toContain('WAK-101')
    expect(text).toContain('pr/1')
    expect(text).toContain('FAIL x.test.mjs')
    expect(text).toContain('git revert -m 1')
  })

  it('output rỗng → vẫn hiện (không có output)', () => {
    const text = buildRegressionText(T1, '')
    expect(text).toContain('(không có output)')
  })
})
