// HOI-59 SF-1 — teamChat:* IPC handler tests (invoke + broadcast, pattern workspace-ports).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map<string, (event: unknown, args?: unknown) => unknown>()
const sent: { channel: string; payload: unknown }[] = []

vi.mock('electron', () => ({
  app: {
    getPath: () => '/tmp/wakii-tc-ipc-home'
  },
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

vi.mock('../plugins/discovery/plugin-discovery', () => ({
  getPluginsDataDir: (userDataPath: string) => `${userDataPath}/plugins-data`
}))

vi.mock('../team-chat/lib/team-db.mjs', () => ({
  withTeamDbVal: vi.fn((fn: (db: unknown) => unknown, fallback: unknown) => {
    try {
      return fn({})
    } catch {
      return fallback
    }
  }),
  listTicketsHistory: vi.fn(() => [])
}))

vi.mock('../plugins/storage/plugin-storage-store', () => ({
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
    const slot = kvStore['team.chat.send'] as {
      text: string
      channel: string
      from: string
      at: number
    }
    expect(slot.text).toBe('hello')
    expect(slot.channel).toBe('orca')
    expect(slot.from).toBe('owner')
    expect(typeof slot.at).toBe('number')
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
    const result = handlers.get('teamChat:pollNow')?.(undefined, { room: 'orca' }) as {
      ok: boolean
    }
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

  // HOI-59 SF-2 — projects snapshot (plugin parity slot).
  it('teamChat:getProjects trả slot team.chat.projects (rỗng → null)', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getProjects')?.(undefined)).toBe(null)
    kvStore['team.chat.projects'] = { value: { current: 'orca', currentPath: '/p/orca' } }
    expect(handlers.get('teamChat:getProjects')?.(undefined)).toEqual({
      current: 'orca',
      currentPath: '/p/orca'
    })
  })

  it('broadcastTeamChatTailChanged gửi teamChat:tail tới mọi window', async () => {
    const { broadcastTeamChatTailChanged } = await import('./team-chat')
    broadcastTeamChatTailChanged()
    expect(sent).toEqual([{ channel: 'teamChat:tail', payload: undefined }])
  })
})

// #8 — wire getTickets (team-chat.db bảng tickets) + getProviders (slot plugin)
describe('teamChat:getTickets + getProviders', () => {
  beforeEach(() => {
    handlers.clear()
    for (const key of Object.keys(kvStore)) {
      delete kvStore[key]
    }
  })

  it('getTickets thiếu room → {ok:false, reason}', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const handler = handlers.get('teamChat:getTickets')
    expect(handler).toBeTruthy()
    expect(handler?.(undefined, undefined)).toEqual({ ok: false, reason: expect.any(String) })
    expect(handler?.(undefined, {})).toEqual({ ok: false, reason: expect.any(String) })
  })

  it('getTickets(room) đọc bảng tickets qua listTicketsHistory → {ok, tickets}', async () => {
    const dbMod = await import('../team-chat/lib/team-db.mjs')
    const rows = [{ identifier: 'HOI-11', status: 'queued' }]
    vi.mocked(dbMod.listTicketsHistory).mockReturnValue(rows as never)
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const result = handlers.get('teamChat:getTickets')?.(undefined, { room: 'orca' }) as {
      ok: boolean
      tickets: unknown[]
    }
    expect(result.ok).toBe(true)
    expect(result.tickets).toEqual(rows)
    expect(dbMod.listTicketsHistory).toHaveBeenCalled()
  })

  it('getProviders trả slot team.chat.providers (unwrap envelope; rỗng → {})', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getProviders')?.(undefined)).toEqual({
      ok: true,
      providers: {}
    })
    kvStore['team.chat.providers'] = {
      value: { config: { claude: { cli: 'claude' } }, availability: { claude: true } }
    }
    expect(handlers.get('teamChat:getProviders')?.(undefined)).toEqual({
      ok: true,
      providers: { config: { claude: { cli: 'claude' } }, availability: { claude: true } }
    })
  })
})
