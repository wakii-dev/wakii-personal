// Team-chat worker test bootstrap phải là static import ĐẦU — env tmp phải set
// trước khi chain team-db evaluate (xem header team-chat-worker-test-env.ts).
import '../dispatch/testing/unused-default-rpc-methods.test-fixture'
import '../../../team-chat/team-chat-worker-test-env'
import { cleanupTeamChatWorkerTestEnv } from '../../../team-chat/team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { RpcDispatcher } from '../dispatcher'
import { getTeamKv, withTeamDbVal } from '../../../team-chat/lib/team-db.mjs'

const FORGE_BOTS = [{ id: 'bot-1', name: 'Forge', agent: 'claude', paused: false }]

function seatDispatcher() {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: seat methods read only bots.list off the runtime.
  const runtime = {
    getRuntimeId: () => 'test-runtime',
    bots: { list: () => FORGE_BOTS, enabled: () => true }
  } as unknown as OrcaRuntimeService
  return async () => {
    const { BOT_SEAT_METHODS } = await import('./bots-seats')
    return new RpcDispatcher({ runtime, methods: BOT_SEAT_METHODS, callerScope: { kind: 'owner' } })
  }
}

function readSeatKv(room: string, seatId: string): unknown {
  return withTeamDbVal((db) => getTeamKv(db, `team.chat.botseat.${room}.${seatId}`), null)
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('bots.seat.assign', () => {
  it('writes the kv seat pointer for an existing bot named by id or name', async () => {
    const make = seatDispatcher()
    const dispatcher = await make()

    const reply = await dispatcher.dispatch({
      id: 'req-1',
      authToken: 'token',
      method: 'bots.seat.assign',
      params: { room: 'orca', seatId: 'seat-1', botId: 'forge' }
    })

    expect(reply.ok).toBe(true)
    expect(reply).toMatchObject({
      result: { room: 'orca', seatId: 'seat-1', botId: 'bot-1' }
    })
    expect(readSeatKv('orca', 'seat-1')).toBe('bot-1')
  })

  it('refuses a bot the host does not have', async () => {
    const make = seatDispatcher()
    const dispatcher = await make()

    // room riêng — suite không reset DB per test, orca/seat-1 do test trước ghi
    const reply = await dispatcher.dispatch({
      id: 'req-2',
      authToken: 'token',
      method: 'bots.seat.assign',
      params: { room: 'ghost-room', seatId: 'seat-g', botId: 'ghost' }
    })

    expect(reply.ok).toBe(false)
    expect(reply).toMatchObject({ error: { code: 'invalid_argument' } })
    expect(readSeatKv('ghost-room', 'seat-g')).toBeNull()
  })

  it.each(['seat.dot', 'SEAT-UPPER', 'seat space'])(
    'refuses seatId %s outside ^[a-z0-9-]+$ (kv key is string-concatenated)',
    async (seatId) => {
      const make = seatDispatcher()
      const dispatcher = await make()

      const reply = await dispatcher.dispatch({
        id: 'req-3',
        authToken: 'token',
        method: 'bots.seat.assign',
        params: { room: 'orca', seatId, botId: 'bot-1' }
      })

      expect(reply.ok).toBe(false)
      expect(reply).toMatchObject({ error: { code: 'invalid_argument' } })
    }
  )
})

describe('bots.seat.list', () => {
  it('lists every seat, or narrows to one room', async () => {
    const make = seatDispatcher()
    const dispatcher = await make()

    await dispatcher.dispatch({
      id: 'req-4',
      authToken: 'token',
      method: 'bots.seat.assign',
      params: { room: 'orca', seatId: 'seat-1', botId: 'bot-1' }
    })
    await dispatcher.dispatch({
      id: 'req-5',
      authToken: 'token',
      method: 'bots.seat.assign',
      params: { room: 'forge', seatId: 'seat-2', botId: 'bot-1' }
    })

    const all = await dispatcher.dispatch({
      id: 'req-6',
      authToken: 'token',
      method: 'bots.seat.list'
    })
    expect(all.ok).toBe(true)
    expect(all).toMatchObject({
      result: {
        seats: expect.arrayContaining([
          { room: 'orca', seatId: 'seat-1', botId: 'bot-1', botName: 'Forge' },
          { room: 'forge', seatId: 'seat-2', botId: 'bot-1', botName: 'Forge' }
        ])
      }
    })

    const narrowed = await dispatcher.dispatch({
      id: 'req-7',
      authToken: 'token',
      method: 'bots.seat.list',
      params: { room: 'orca' }
    })
    expect(narrowed).toMatchObject({
      result: { seats: [{ room: 'orca', seatId: 'seat-1', botId: 'bot-1' }] }
    })
  })
})
