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

  it('teamChat:getTail parse tail slot → messages, bỏ dòng hỏng, unwrap envelope', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const handler = handlers.get('teamChat:getTail')
    expect(handler).toBeTruthy()
    // slot rỗng → []
    expect(handler?.(undefined)).toEqual([])
    const good = { at: 100, from: 'captain', role: 'captain', channel: 'orca', text: 'hello' }
    kvStore['team.chat.tail'] = [JSON.stringify(good), '{broken json']
    expect(handler?.(undefined)).toEqual([good])
    // envelope plugin-host shape {value: data} unwrap
    kvStore['team.chat.tail'] = { value: [JSON.stringify(good)] }
    expect(handler?.(undefined)).toEqual([good])
  })

  it('teamChat:getRooms trả rooms slot, mặc định []', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const handler = handlers.get('teamChat:getRooms')
    expect(handler).toBeTruthy()
    expect(handler?.(undefined)).toEqual([])
    const rooms = [
      { id: 'general', status: 'open', feature: null, run: null, meta: null, msgs: 3, lastAt: 10 },
      { id: 'orca', status: 'open', feature: null, run: null, meta: null, msgs: 5, lastAt: 20 }
    ]
    kvStore['team.chat.rooms'] = rooms
    expect(handler?.(undefined)).toEqual(rooms)
    // envelope unwrap
    kvStore['team.chat.rooms'] = { value: rooms }
    expect(handler?.(undefined)).toEqual(rooms)
  })

  it('broadcastTeamChatTailChanged gửi teamChat:tail tới mọi window', async () => {
    const { broadcastTeamChatTailChanged } = await import('./team-chat')
    broadcastTeamChatTailChanged()
    expect(sent).toEqual([{ channel: 'teamChat:tail', payload: undefined }])
  })
})
