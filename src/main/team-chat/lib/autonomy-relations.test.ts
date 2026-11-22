// Autonomy v2 SLICE 3 — relations DAG nạp tại caller qua orca CLI (pattern
// linear-state.mjs): blockers từ result.relations relationship 'blockedBy',
// blocker active khi state.type chưa completed/canceled; cache TTL 5';
// fail-open lỗi bất kỳ → {} (không chặn claim oan).
import { describe, expect, it } from 'vitest'
import {
  createRelationsReader,
  blockersFromIssueJson,
  blockerIsActiveState
} from './autonomy-relations.mjs'

const TICKETS = [
  { id: 'tick-1', identifier: 'HOI-73', status: 'queued', attempts: 0, created_at: 1 },
  { id: 'tick-2', identifier: 'HOI-72', status: 'queued', attempts: 0, created_at: 2 }
]

const RELATIONS_JSON = {
  ok: true,
  result: {
    issue: { identifier: 'HOI-73', state: { type: 'started' } },
    relations: [
      {
        id: 'rel-1',
        direction: 'inbound',
        relationship: 'blockedBy',
        relatedIssue: { id: 'r1', identifier: 'HOI-70', title: 'chặn', url: 'u' }
      },
      {
        id: 'rel-2',
        direction: 'outbound',
        relationship: 'blocks',
        relatedIssue: { id: 'r2', identifier: 'HOI-99', title: 'bị chặn', url: 'u' }
      },
      {
        id: 'rel-3',
        direction: 'inbound',
        relationship: 'relatedTo',
        relatedIssue: { id: 'r3', identifier: 'HOI-98', title: 'liên quan', url: 'u' }
      }
    ]
  }
}

const BLOCKER_STARTED = {
  ok: true,
  result: { issue: { identifier: 'HOI-70', state: { type: 'started' } } }
}
const BLOCKER_DONE = {
  ok: true,
  result: { issue: { identifier: 'HOI-70', state: { type: 'completed' } } }
}

describe('blockersFromIssueJson', () => {
  it('lấy đúng inbound blockedBy identifiers, bỏ blocks/relatedTo', () => {
    expect(blockersFromIssueJson(RELATIONS_JSON)).toEqual(['HOI-70'])
  })
  it('JSON hỏng / relations rỗng → []', () => {
    expect(blockersFromIssueJson({})).toEqual([])
    expect(blockersFromIssueJson(null)).toEqual([])
    expect(blockersFromIssueJson({ ok: true, result: { relations: [] } })).toEqual([])
  })
})

describe('blockerIsActiveState', () => {
  it('backlog/unstarted/started → active; completed/canceled → không', () => {
    expect(blockerIsActiveState('started')).toBe(true)
    expect(blockerIsActiveState('backlog')).toBe(true)
    expect(blockerIsActiveState('completed')).toBe(false)
    expect(blockerIsActiveState('canceled')).toBe(false)
    expect(blockerIsActiveState(null)).toBe(true) // không biết state → an toàn chặn
  })
})

describe('createRelationsReader', () => {
  // exec fake: chỉ HOI-73 có relations; issue khác trả đúng state theo fixture.
  const execWith = (blockerJson: unknown) => async (args: string[]) => {
    if (args.includes('HOI-73')) {
      return JSON.stringify(RELATIONS_JSON)
    }
    if (args.includes('HOI-72')) {
      return JSON.stringify({
        ok: true,
        result: { issue: { identifier: 'HOI-72', state: { type: 'queued' } } }
      })
    }
    return JSON.stringify(blockerJson)
  }

  it('ticket có blocker active → blockedBy map ticketId→[blockerIdent]', async () => {
    const calls: string[][] = []
    const read = createRelationsReader({
      exec: async (args: string[]) => {
        calls.push(args)
        return await execWith(BLOCKER_STARTED)(args)
      }
    })
    const blockedBy = await read(TICKETS)
    expect(blockedBy).toEqual({ 'tick-1': ['HOI-70'] })
    expect(calls.length).toBe(3) // HOI-73 relations + HOI-70 state + HOI-72 relations
  })

  it('blocker đã completed → không chặn', async () => {
    const read = createRelationsReader({ exec: execWith(BLOCKER_DONE) })
    expect(await read(TICKETS)).toEqual({})
  })

  it("TTL cache 5' — relations gọi lần 2 trong TTL không exec lại", async () => {
    let execs = 0
    const read = createRelationsReader({
      exec: async (args: string[]) => {
        execs += 1
        return await execWith(BLOCKER_STARTED)(args)
      }
    })
    await read(TICKETS)
    await read(TICKETS)
    expect(execs).toBe(3)
  })

  it('exec fail bất kỳ → fail-open {} (không crash, không chặn claim)', async () => {
    const read = createRelationsReader({ exec: async () => '' })
    expect(await read(TICKETS)).toEqual({})
  })
})
