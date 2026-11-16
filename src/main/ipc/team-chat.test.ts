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

  it('broadcastTeamChatTailChanged gửi teamChat:tail tới mọi window', async () => {
    const { broadcastTeamChatTailChanged } = await import('./team-chat')
    broadcastTeamChatTailChanged()
    expect(sent).toEqual([{ channel: 'teamChat:tail', payload: undefined }])
  })
})

// ===== HOI-59 SF-4 — autonomy settings / tickets / providers / pollNow(room) =====
const kvDb: Record<string, unknown> = {}
let fakeTickets: Array<Record<string, unknown>> = []

vi.mock('../team-chat/lib/team-db.mjs', () => ({
  withTeamDbVal: (fn: (db: unknown) => unknown, fallback: unknown) => {
    const v = fn({}) as unknown
    return v === undefined ? fallback : v
  },
  withTeamDb: (fn: (db: unknown) => unknown) => {
    fn({})
  },
  getTeamKv: (_db: unknown, key: string) => kvDb[key] ?? null,
  setTeamKv: (_db: unknown, key: string, value: unknown) => {
    kvDb[key] = value
  },
  listActiveTickets: (_db: unknown, room: string) =>
    fakeTickets.filter((t) => t.room === room)
}))

describe('SF-4 — teamChat autonomy/tickets/providers IPC', () => {
  beforeEach(() => {
    for (const key of Object.keys(kvDb)) delete kvDb[key]
    fakeTickets = []
  })

  it('pollNow nhận {room, at} — slot có room', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const result = handlers.get('teamChat:pollNow')?.(undefined, { room: 'orca' }) as { ok: boolean }
    expect(result.ok).toBe(true)
    const slot = kvStore['team.chat.autonomy.pollNow'] as { room?: string; at: number }
    expect(slot.room).toBe('orca')
    expect(typeof slot.at).toBe('number')
    // backward-compat: không room → slot không có room field
    handlers.get('teamChat:pollNow')?.(undefined)
    const slot2 = kvStore['team.chat.autonomy.pollNow'] as { room?: string }
    expect(slot2.room).toBeUndefined()
  })

  it('getAutonomySettings: thiếu room → lỗi; room hợp lệ → default settings', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getAutonomySettings')?.(undefined)).toEqual({ ok: false, reason: 'room is required' })
    const r = handlers.get('teamChat:getAutonomySettings')?.(undefined, { room: 'orca' }) as {
      ok: boolean
      settings: { enabled: boolean; maxConcurrent: number; taskSource: { kind: string; stateIds: string[] } }
    }
    expect(r.ok).toBe(true)
    expect(r.settings.enabled).toBe(false)
    expect(r.settings.maxConcurrent).toBe(6)
    expect(r.settings.taskSource.kind).toBe('linear')
    expect(r.settings.taskSource.stateIds).toEqual([])
  })

  it('setAutonomySettings: merge + giữ lastSeenIssueAt từ prev + clamp maxConcurrent', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const set = handlers.get('teamChat:setAutonomySettings')
    expect(set?.(undefined, { room: 'orca' })).toEqual({ ok: false, reason: 'patch object is required' })
    expect(set?.(undefined, { room: 'orca', patch: { enabled: true } })).toMatchObject({ ok: true })
    // patch có lastSeenIssueAt → ghi đè
    set?.(undefined, { room: 'orca', patch: { lastSeenIssueAt: '2026-11-16T10:00:00Z' } })
    // patch không có lastSeenIssueAt → giữ từ prev
    const r = set?.(undefined, { room: 'orca', patch: { enabled: true, maxConcurrent: 99, taskSource: { kind: 'linear', projectId: 'p1', stateIds: ['Todo', 'In Progress'] } } }) as {
      ok: boolean
      settings: { enabled: boolean; maxConcurrent: number; lastSeenIssueAt: string | null; taskSource: { stateIds: string[] } }
    }
    expect(r.ok).toBe(true)
    expect(r.settings.enabled).toBe(true)
    expect(r.settings.maxConcurrent).toBe(6) // clamp 1..6
    expect(r.settings.lastSeenIssueAt).toBe('2026-11-16T10:00:00Z')
    expect(r.settings.taskSource.stateIds).toEqual(['Todo', 'In Progress'])
    // persistence: get trả lại merged
    const g = handlers.get('teamChat:getAutonomySettings')?.(undefined, { room: 'orca' }) as {
      settings: { enabled: boolean }
    }
    expect(g.settings.enabled).toBe(true)
    // key builtin riêng, không đụng key plugin
    expect(Object.keys(kvDb).some((k) => k.startsWith('teamChat.builtin.autonomy.'))).toBe(true)
    expect(Object.keys(kvStore).some((k) => k.startsWith('team.chat.autonomy.orca'))).toBe(false)
  })

  it('getTickets: thiếu room → lỗi; có room → tickets từ DB', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getTickets')?.(undefined)).toEqual({ ok: false, reason: 'room is required' })
    fakeTickets = [{ identifier: 'HOI-59', room: 'orca', status: 'building' }, { identifier: 'HOI-58', room: 'other', status: 'done' }]
    const r = handlers.get('teamChat:getTickets')?.(undefined, { room: 'orca' }) as {
      ok: boolean
      tickets: Array<{ identifier: string }>
    }
    expect(r.ok).toBe(true)
    expect(r.tickets).toHaveLength(1)
    expect(r.tickets[0].identifier).toBe('HOI-59')
  })

  it('getProviders: slot rỗng → shape mặc định; slot có dữ liệu → passthrough', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const empty = handlers.get('teamChat:getProviders')?.(undefined) as {
      ok: boolean
      providers: { config: Record<string, never>; availability: Record<string, never>; roomAgent: Record<string, never> }
    }
    expect(empty.ok).toBe(true)
    expect(empty.providers).toEqual({ config: {}, availability: {}, roomAgent: {} })
    kvStore['team.chat.providers'] = {
      config: { claude: { cli: 'claude' } },
      availability: { claude: true },
      roomAgent: { orca: 'claude' }
    }
    const full = handlers.get('teamChat:getProviders')?.(undefined) as {
      providers: { roomAgent: Record<string, string> }
    }
    expect(full.providers.roomAgent.orca).toBe('claude')
  })
})
