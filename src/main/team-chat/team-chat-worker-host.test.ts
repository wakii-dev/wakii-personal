// HOI-59 P1-a fix — worker thread must receive the app's resolved data dir as
// ORCA_APP_DATA: dev instances run with a separate userData dir (orca-dev via
// ORCA_DEV_USER_DATA_PATH) and the worker inherits GUI env, so without the
// override the tick resolves team-chat.db under the packaged default dir.
// Pattern: plugin-worker-env.ts dev mapping.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { spawnWorkerThreadMock } = vi.hoisted(() => ({ spawnWorkerThreadMock: vi.fn() }))

vi.mock('../worker-threads/worker-thread-spawn', () => ({
  spawnWorkerThread: spawnWorkerThreadMock
}))

const fakeWorker = () => {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>()
  return {
    on: (event: string, handler: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? []
      list.push(handler)
      listeners.set(event, list)
    },
    postMessage: vi.fn(),
    unref: vi.fn(),
    removeAllListeners: () => listeners.clear(),
    terminate: async () => undefined
  }
}

describe('TeamChatWorkerHost — spawn env', () => {
  let builtinEnv: string | undefined

  beforeEach(() => {
    spawnWorkerThreadMock.mockReset()
    spawnWorkerThreadMock.mockImplementation(() => fakeWorker())
    builtinEnv = process.env.ORCA_TEAM_CHAT_BUILTIN
    process.env.ORCA_TEAM_CHAT_BUILTIN = '1'
  })

  afterEach(() => {
    if (builtinEnv === undefined) {
      delete process.env.ORCA_TEAM_CHAT_BUILTIN
    } else {
      process.env.ORCA_TEAM_CHAT_BUILTIN = builtinEnv
    }
  })

  it('spawn truyền env.ORCA_APP_DATA = userDataPath (dev DB resolve đúng instance)', async () => {
    const { TeamChatWorkerHost } = await import('./team-chat-worker-host')
    const host = new TeamChatWorkerHost({ userDataPath: '/tmp/instance-dev' })
    expect(host.start()).toBe(true)
    expect(spawnWorkerThreadMock).toHaveBeenCalledTimes(1)
    const options = spawnWorkerThreadMock.mock.calls[0][1] as { env: Record<string, string> }
    expect(options?.env?.ORCA_APP_DATA).toBe('/tmp/instance-dev')
  })

  it('env gate off → không spawn', async () => {
    process.env.ORCA_TEAM_CHAT_BUILTIN = '0'
    const { TeamChatWorkerHost } = await import('./team-chat-worker-host')
    const host = new TeamChatWorkerHost({ userDataPath: '/tmp/instance-dev' })
    expect(host.start()).toBe(false)
    expect(spawnWorkerThreadMock).not.toHaveBeenCalled()
  })
})

// HOI-59 SF-3 — boot helper register-core-handlers gọi: gate on → host chạy 1
// worker; gate off → null, không spawn (không double-host với plugin tick).
describe('startTeamChatBuiltinHost — boot helper', () => {
  let builtinEnv: string | undefined

  beforeEach(() => {
    spawnWorkerThreadMock.mockReset()
    spawnWorkerThreadMock.mockImplementation(() => fakeWorker())
    builtinEnv = process.env.ORCA_TEAM_CHAT_BUILTIN
    process.env.ORCA_TEAM_CHAT_BUILTIN = '1'
  })

  afterEach(() => {
    if (builtinEnv === undefined) {
      delete process.env.ORCA_TEAM_CHAT_BUILTIN
    } else {
      process.env.ORCA_TEAM_CHAT_BUILTIN = builtinEnv
    }
  })

  it('gate on → trả host running, spawn đúng 1 worker', async () => {
    const { startTeamChatBuiltinHost } = await import('./team-chat-worker-host')
    const host = startTeamChatBuiltinHost('/tmp/instance-dev')
    expect(host).not.toBeNull()
    expect(host?.running).toBe(true)
    expect(spawnWorkerThreadMock).toHaveBeenCalledTimes(1)
    host?.stop()
    expect(host?.running).toBe(false)
  })

  it('gate off → null, không spawn', async () => {
    process.env.ORCA_TEAM_CHAT_BUILTIN = '0'
    const { startTeamChatBuiltinHost } = await import('./team-chat-worker-host')
    expect(startTeamChatBuiltinHost('/tmp/instance-dev')).toBeNull()
    expect(spawnWorkerThreadMock).not.toHaveBeenCalled()
  })
})
