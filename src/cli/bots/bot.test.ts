import { afterEach, describe, expect, it, vi } from 'vitest'
import { ORCA_AGENT_SESSION_ID_ENV } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { RuntimeClient } from '../runtime/client'
import { BOT_HANDLERS } from './bot'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('orca bot new-chat', () => {
  it('from a bot’s chat, names that chat so the host can tell whose it is', async () => {
    vi.stubEnv(ORCA_AGENT_SESSION_ID_ENV, 'home-1')
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const call = vi.fn(async () => ({
      id: 'r',
      ok: true as const,
      result: { sessionId: 'home-2' },
      _meta: { runtimeId: 'rt' }
    }))
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only client.call.
    const client = { call } as unknown as RuntimeClient

    await BOT_HANDLERS['bot new-chat']!({
      flags: new Map(),
      client,
      cwd: '/',
      json: false
    })

    expect(call.mock.calls).toEqual([['bots.chat.reset', { callerSessionId: 'home-1' }]])
  })
})

describe('orca bot delete', () => {
  function clientCapturingBotsDelete() {
    const call = vi.fn(async (method: string) => ({
      id: 'r',
      ok: true as const,
      result:
        method === 'bots.list'
          ? { bots: [{ id: 'bot-1', name: 'Forge', agent: 'claude', paused: false }] }
          : { deleted: true },
      _meta: { runtimeId: 'rt' }
    }))
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only client.call.
    return { call, client: { call } as unknown as RuntimeClient }
  }

  it('deletes the bot named by --bot, home folder included by default', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { call, client } = clientCapturingBotsDelete()

    await BOT_HANDLERS['bot delete']!({
      flags: new Map([['bot', 'Forge']]),
      client,
      cwd: '/',
      json: false
    })

    expect(call.mock.calls.filter(([method]) => method === 'bots.delete')).toEqual([
      ['bots.delete', { botId: 'bot-1', deleteFolder: true }]
    ])
  })

  it('keeps the home folder with --keep-home', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { call, client } = clientCapturingBotsDelete()

    await BOT_HANDLERS['bot delete']!({
      flags: new Map<string, string | boolean>([
        ['bot', 'forge'],
        ['keep-home', true]
      ]),
      client,
      cwd: '/',
      json: false
    })

    expect(call.mock.calls.filter(([method]) => method === 'bots.delete')).toEqual([
      ['bots.delete', { botId: 'bot-1' }]
    ])
  })

  it('refuses without --bot', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const { call, client } = clientCapturingBotsDelete()

    await expect(
      BOT_HANDLERS['bot delete']!({ flags: new Map(), client, cwd: '/', json: false })
    ).rejects.toThrow('Missing --bot')
    expect(call.mock.calls).toEqual([])
  })
})
