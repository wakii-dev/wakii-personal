// HOI-46 B3 — test linear done sync: mock runner, KHÔNG gọi CLI thật.
import { describe, expect, it } from 'vitest'
import { buildDoneSyncText, createLinearDoneSync } from './autonomy-linear-sync.mjs'

describe('buildDoneSyncText', () => {
  it('chứa identifier + timestamp ISO', () => {
    const t = buildDoneSyncText({ identifier: 'HOI-46' }, { ts: 1_700_000_000_000 })
    expect(t).toContain('HOI-46')
    expect(t).toMatch(/2023-11-14T22:13:20\.000Z/)
  })
  it('ticket thiếu identifier → placeholder, không crash', () => {
    expect(buildDoneSyncText(null)).toContain('(không rõ)')
  })
})

describe('createLinearDoneSync — syncTicketDone', () => {
  it('gọi status set <identifier> Done rồi comment mốc', async () => {
    const calls = { status: [], comment: [] }
    const sync = createLinearDoneSync({
      runStatusSet: async (id, state) => { calls.status.push([id, state]) },
      runComment: async (id, text) => { calls.comment.push([id, text]) },
    })
    await sync({ identifier: 'HOI-46', title: 'Linear sync' })
    expect(calls.status).toEqual([['HOI-46', 'Done']])
    expect(calls.comment).toHaveLength(1)
    expect(calls.comment[0][0]).toBe('HOI-46')
    expect(calls.comment[0][1]).toContain('HOI-46')
  })

  it('status set fail → throw sớm, comment KHÔNG chạy', async () => {
    const calls = { comment: 0 }
    const sync = createLinearDoneSync({
      runStatusSet: async () => { throw new Error('linear down') },
      runComment: async () => { calls.comment++ },
    })
    await expect(sync({ identifier: 'HOI-46' })).rejects.toThrow('linear down')
    expect(calls.comment).toBe(0)
  })

  it('ticket thiếu identifier → throw trước khi gọi runner', async () => {
    const calls = { status: 0 }
    const sync = createLinearDoneSync({ runStatusSet: async () => { calls.status++ } })
    await expect(sync({})).rejects.toThrow('identifier')
    expect(calls.status).toBe(0)
  })
})
