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

// SF-2 REDO — builtin settings store đụng team-chat.db thật; handler tests mock seam.
vi.mock('../team-chat/builtin-autonomy-settings', () => {
  const base = {
    enabled: false,
    taskSource: { kind: 'linear', projectId: 'proj-1', stateIds: ['Todo'] },
    maxConcurrent: 6,
    lastSeenIssueAt: null,
    stallMs: null
  }
  return {
    getBuiltinAutonomySettings: vi.fn(() => ({ ...base })),
    setBuiltinAutonomySettings: vi.fn((_room: string, patch: Record<string, unknown>) => ({
      ...base,
      ...patch
    }))
  }
})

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

  // HOI-59 SF-2 — projects snapshot + roomCmd (plugin parity slots).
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

  it('teamChat:roomCmd validate + ghi slot team.chat.roomCmd đúng shape', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlerRoomCmd()?.(undefined, { action: 'create', room: '' })).toEqual({
      ok: false,
      reason: 'action create|close and room are required'
    })
    expect((handlerRoomCmd()?.(undefined, { action: 'reap', room: 'x' }) as { ok: boolean }).ok).toBe(false)
    const result = handlerRoomCmd()?.(undefined, {
      action: 'create',
      room: 'wakii-site',
      repo: 'wakii-site'
    }) as { ok: boolean }
    expect(result.ok).toBe(true)
    expect(kvStore['team.chat.roomCmd']).toEqual({
      at: expect.any(Number),
      action: 'create',
      room: 'wakii-site',
      repo: 'wakii-site'
    })
  })

  function handlerRoomCmd(): ((event: unknown, args?: unknown) => unknown) | undefined {
    return handlers.get('teamChat:roomCmd')
  }

  it('teamChat:getRoomStatus trả entry theo room (slot map room→status)', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getRoomStatus')?.(undefined, { room: 'orca' })).toBe(null)
    kvStore['team.chat.roomStatus'] = {
      value: { orca: { captain: 'captain', state: 'adopt' } }
    }
    expect(handlers.get('teamChat:getRoomStatus')?.(undefined, { room: 'orca' })).toEqual({
      captain: 'captain',
      state: 'adopt'
    })
    expect(handlers.get('teamChat:getRoomStatus')?.(undefined, { room: 'ghost' })).toBe(null)
    expect(handlers.get('teamChat:getRoomStatus')?.(undefined, undefined)).toBe(null)
  })

  it('broadcastTeamChatTailChanged gửi teamChat:tail tới mọi window', async () => {
    const { broadcastTeamChatTailChanged } = await import('./team-chat')
    broadcastTeamChatTailChanged()
    expect(sent).toEqual([{ channel: 'teamChat:tail', payload: undefined }])
  })

  // SF-2 REDO — settings drawer + providers + tickets IPC.
  it('teamChat:getAutonomySettings validate room + trả settings builtin', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    const store = await import('../team-chat/builtin-autonomy-settings')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getAutonomySettings')?.(undefined, undefined)).toEqual({
      ok: false,
      reason: 'room is required'
    })
    const result = handlers.get('teamChat:getAutonomySettings')?.(undefined, {
      room: 'orca'
    }) as { ok: boolean; settings: { enabled: boolean } }
    expect(result.ok).toBe(true)
    expect(result.settings.enabled).toBe(false)
    expect(vi.mocked(store.getBuiltinAutonomySettings)).toHaveBeenCalledWith('orca')
  })

  it('teamChat:setAutonomySettings validate patch + gọi setBuiltinAutonomySettings', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    const store = await import('../team-chat/builtin-autonomy-settings')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(
      handlers.get('teamChat:setAutonomySettings')?.(undefined, { room: 'orca' })
    ).toEqual({ ok: false, reason: 'patch object is required' })
    expect(
      handlers.get('teamChat:setAutonomySettings')?.(undefined, {
        room: 'orca',
        patch: [1, 2]
      })
    ).toEqual({ ok: false, reason: 'patch object is required' })
    const result = handlers.get('teamChat:setAutonomySettings')?.(undefined, {
      room: 'orca',
      patch: { enabled: true }
    }) as { ok: boolean; settings: { enabled: boolean } }
    expect(result.ok).toBe(true)
    expect(result.settings.enabled).toBe(true)
    expect(vi.mocked(store.setBuiltinAutonomySettings)).toHaveBeenCalledWith('orca', {
      enabled: true
    })
  })

  it('teamChat:getProviders unwrap slot team.chat.providers (rỗng → {})', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getProviders')?.(undefined)).toEqual({
      ok: true,
      providers: {}
    })
    kvStore['team.chat.providers'] = {
      value: { config: { claude: {} }, availability: { claude: true }, roomAgent: { orca: 'claude' } }
    }
    expect(handlers.get('teamChat:getProviders')?.(undefined)).toEqual({
      ok: true,
      providers: {
        config: { claude: {} },
        availability: { claude: true },
        roomAgent: { orca: 'claude' }
      }
    })
  })

  it('teamChat:getTickets derive roomStatus[room].autonomy.tickets (thiếu → [])', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getTickets')?.(undefined, undefined)).toEqual({
      ok: false,
      reason: 'room is required'
    })
    expect(handlers.get('teamChat:getTickets')?.(undefined, { room: 'orca' })).toEqual({
      ok: true,
      tickets: []
    })
    kvStore['team.chat.roomStatus'] = {
      value: { orca: { autonomy: { tickets: [{ identifier: 'HOI-59', status: 'In Progress' }] } } }
    }
    expect(handlers.get('teamChat:getTickets')?.(undefined, { room: 'orca' })).toEqual({
      ok: true,
      tickets: [{ identifier: 'HOI-59', status: 'In Progress' }]
    })
  })
})
