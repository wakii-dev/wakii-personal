import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import { BOT_HANDLERS } from './bot'

afterEach(() => {
  vi.restoreAllMocks()
})

function clientCapturingSeatCalls() {
  const call = vi.fn(async (method: string) => ({
    id: 'r',
    ok: true as const,
    result:
      method === 'bots.list'
        ? { bots: [{ id: 'bot-1', name: 'Forge', agent: 'claude', paused: false }] }
        : method === 'bots.seat.list'
          ? {
              seats: [
                { room: 'orca', seatId: 'seat-1', botId: 'bot-1' },
                { room: 'forge', seatId: 'seat-2', botId: 'bot-1' }
              ]
            }
          : { room: 'orca', seatId: 'seat-1', botId: 'bot-1' },
    _meta: { runtimeId: 'rt' }
  }))
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only client.call.
  return { call, client: { call } as unknown as RuntimeClient }
}

describe('orca bot seat list', () => {
  it('lists every bot seat without --room', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { call, client } = clientCapturingSeatCalls()

    await BOT_HANDLERS['bot seat list']!({ flags: new Map(), client, cwd: '/', json: false })

    expect(call.mock.calls.filter(([method]) => method === 'bots.seat.list')).toEqual([
      ['bots.seat.list', {}]
    ])
  })

  it('narrows to one room with --room', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { call, client } = clientCapturingSeatCalls()

    await BOT_HANDLERS['bot seat list']!({
      flags: new Map([['room', 'orca']]),
      client,
      cwd: '/',
      json: false
    })

    expect(call.mock.calls.filter(([method]) => method === 'bots.seat.list')).toEqual([
      ['bots.seat.list', { room: 'orca' }]
    ])
  })
})

describe('orca bot seat assign', () => {
  it('resolves --bot by name and assigns the seat', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { call, client } = clientCapturingSeatCalls()

    await BOT_HANDLERS['bot seat assign']!({
      flags: new Map<string, string | boolean>([
        ['room', 'orca'],
        ['seat', 'seat-1'],
        ['bot', 'forge']
      ]),
      client,
      cwd: '/',
      json: false
    })

    expect(call.mock.calls.filter(([method]) => method === 'bots.seat.assign')).toEqual([
      ['bots.seat.assign', { room: 'orca', seatId: 'seat-1', botId: 'bot-1' }]
    ])
  })

  it('refuses to assign without --seat', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { client } = clientCapturingSeatCalls()

    await expect(
      BOT_HANDLERS['bot seat assign']!({
        flags: new Map<string, string | boolean>([
          ['room', 'orca'],
          ['bot', 'forge']
        ]),
        client,
        cwd: '/',
        json: false
      })
    ).rejects.toThrow(RuntimeClientError)
  })
})
