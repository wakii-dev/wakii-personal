// HOI-59 SF-1 — teamChat:* IPC handler tests (invoke + broadcast, pattern workspace-ports).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map<string, (event: unknown, args?: unknown) => unknown>()
const sent: Array<{ channel: string; payload: unknown }> = []

vi.mock('electron', () => ({
  ipcMain: {
    removeHandler: vi.fn((channel: string) => handlers.delete(channel)),
    handle: vi.fn((channel: string, handler: (event: unknown, args?: unknown) => unknown) =>
      handlers.set(channel, handler)
    )
  },
  BrowserWindow: {
    getAllWindows: () => [
      {
        isDestroyed: () => false,
        webContents: {
          isDestroyed: () => false,
          send: (channel: string, payload: unknown) => sent.push({ channel, payload })
        }
      }
    ]
  }
}))

type KvStoreLike = {
  set: (key: string, value: unknown) => { ok: true } | { ok: false; error: string }
  get: (key: string) => unknown
}

const kvStore: Record<string, unknown> = {}
let lastKvDir: string | null = null

vi.mock('../plugins/plugin-discovery', () => ({
  getPluginsDataDir: (userDataPath: string) => `${userDataPath}/plugins-data`
}))

vi.mock('../plugins/plugin-storage-store', () => ({
  PluginKvStore: class implements KvStoreLike {
    set(key: string, value: unknown): { ok: true } | { ok: false; error: string } {
      kvStore[key] = value
      return { ok: true }
    }
    get(key: string): unknown {
      return kvStore[key] ?? null
    }
  }
}))

describe('registerTeamChatHandlers — teamChat:* IPC', () => {
  beforeEach(() => {
    handlers.clear()
    sent.length = 0
    for (const key of Object.keys(kvStore)) {
      delete kvStore[key]
    }
    lastKvDir = null
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('teamChat:send validate + ghi slot team.chat.send đúng shape', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const handler = handlers.get('teamChat:send')
    expect(handler).toBeTruthy()
    expect(handler?.(undefined, { text: '' })).toEqual({ ok: false, reason: 'text is required' })
    expect(handler?.(undefined, undefined)).toEqual({ ok: false, reason: 'text is required' })
    const result = handler?.(undefined, { text: 'hello', channel: 'orca' }) as { ok: boolean }
    expect(result.ok).toBe(true)
    const slot = kvStore['team.chat.send'] as { text: string; channel: string; from: string; at: number }
    expect(slot.text).toBe('hello')
    expect(slot.channel).toBe('orca')
    expect(slot.from).toBe('owner')
    expect(typeof slot.at).toBe('number')
    void lastKvDir
  })

  it('teamChat:pollNow ghi slot pollNow {at}', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const result = handlers.get('teamChat:pollNow')?.(undefined) as { ok: boolean }
    expect(result.ok).toBe(true)
    expect(typeof (kvStore['team.chat.autonomy.pollNow'] as { at: number }).at).toBe('number')
  })

  it('teamChat:pollNow({room}) ghi slot kèm room (autonomy poll biết room)', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const result = handlers.get('teamChat:pollNow')?.(undefined, { room: 'orca' }) as { ok: boolean }
    expect(result.ok).toBe(true)
    const slot = kvStore['team.chat.autonomy.pollNow'] as { at: number; room?: string }
    expect(slot.room).toBe('orca')
    expect(typeof slot.at).toBe('number')
  })

  it('teamChat:pollNow room non-string → bỏ qua room, slot chỉ {at}', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const result = handlers.get('teamChat:pollNow')?.(undefined, { room: 42 }) as { ok: boolean }
    expect(result.ok).toBe(true)
    expect(kvStore['team.chat.autonomy.pollNow']).toEqual({ at: expect.any(Number) })
  })

  it('broadcastTeamChatTailChanged gửi teamChat:tail tới mọi window', async () => {
    const { broadcastTeamChatTailChanged } = await import('./team-chat')
    broadcastTeamChatTailChanged()
    expect(sent).toEqual([{ channel: 'teamChat:tail', payload: undefined }])
  })
})
