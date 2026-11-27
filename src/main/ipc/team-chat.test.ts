// HOI-59 SF-1 — teamChat:* IPC handler tests (invoke + broadcast, pattern workspace-ports).
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map<string, (event: unknown, args?: unknown) => unknown>()
const sent: { channel: string; payload: unknown }[] = []
// Home dir cho app.getPath('home') — mirror roster.json ghi vào <home>/.claude/chat/.
const electronHome = vi.hoisted(() => ({ dir: '/tmp/wakii-tc-ipc-home' }))

vi.mock('electron', () => ({
  app: {
    getPath: () => electronHome.dir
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
let lastKvDir: string | null = null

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

vi.mock('../team-chat/builtin-autonomy-settings', () => ({
  getBuiltinAutonomySettings: vi.fn(() => ({ enabled: false })),
  setBuiltinAutonomySettings: vi.fn(() => ({ enabled: true }))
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
      reason: 'action create|close|open|delete|update and room are required'
    })
    const reap = handlerRoomCmd()?.(undefined, { action: 'reap', room: 'x' }) as
      | { ok: boolean }
      | undefined
    expect(reap?.ok).toBe(false)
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

  // HOI-59 SF-4 — wire get/setAutonomySettings tới builtin-autonomy-settings (tab autonomy).
  it('teamChat:getAutonomySettings trả {ok, settings} từ builtin store', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    const settingsMod = await import('../team-chat/builtin-autonomy-settings')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const handler = handlers.get('teamChat:getAutonomySettings')
    expect(handler).toBeTruthy()
    const result = handler?.(undefined, { room: 'orca' }) as {
      ok: boolean
      settings: unknown
    }
    expect(result.ok).toBe(true)
    expect(result.settings).toEqual({ enabled: false })
    expect(settingsMod.getBuiltinAutonomySettings).toHaveBeenCalledWith('orca')
  })

  it('teamChat:getAutonomySettings thiếu room → {ok:false, reason}', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:getAutonomySettings')?.(undefined, undefined)).toEqual({
      ok: false,
      reason: expect.any(String)
    })
  })

  it('teamChat:setAutonomySettings merge patch + trả {ok, settings}', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    const settingsMod = await import('../team-chat/builtin-autonomy-settings')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const handler = handlers.get('teamChat:setAutonomySettings')
    expect(handler).toBeTruthy()
    const result = handler?.(undefined, {
      room: 'orca',
      patch: { enabled: true, maxConcurrent: 3 }
    }) as { ok: boolean; settings: unknown }
    expect(result.ok).toBe(true)
    expect(result.settings).toEqual({ enabled: true })
    expect(settingsMod.setBuiltinAutonomySettings).toHaveBeenCalledWith('orca', {
      enabled: true,
      maxConcurrent: 3
    })
  })

  it('teamChat:setAutonomySettings thiếu room/patch → {ok:false, reason}', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(handlers.get('teamChat:setAutonomySettings')?.(undefined, { room: 'orca' })).toEqual({
      ok: false,
      reason: expect.any(String)
    })
    expect(handlers.get('teamChat:setAutonomySettings')?.(undefined, undefined)).toEqual({
      ok: false,
      reason: expect.any(String)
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

  // Parity settings drawer (CEO 18/11) — slots name/roster/settings/workers.
  it('teamChat:getAppSettings đọc slots name/roster/settings/workers (rỗng → defaults)', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const empty = handlers.get('teamChat:getAppSettings')?.(undefined) as {
      ok: boolean
      name?: string
      roster?: unknown[]
      settings?: Record<string, unknown>
      workers?: unknown[]
    }
    expect(empty.ok).toBe(true)
    expect(empty.name).toBe('')
    expect(empty.roster).toEqual([])
    expect(empty.settings).toEqual({})
    expect(empty.workers).toEqual([])
    kvStore['team.chat.name'] = { value: 'Hoi' }
    kvStore['team.chat.roster'] = { value: [{ av: '🔨', nm: 'smith', ti: 'BE' }] }
    kvStore['team.chat.settings'] = { value: { concurrency: 4, defaultProvider: 'claude' } }
    kvStore['team.chat.workers'] = { value: [{ pane: 'term_x', provider: 'claude' }] }
    const full = handlers.get('teamChat:getAppSettings')?.(undefined) as {
      name?: string
      roster?: unknown[]
      settings?: Record<string, unknown>
      workers?: unknown[]
    }
    expect(full.name).toBe('Hoi')
    expect(full.roster).toEqual([{ av: '🔨', nm: 'smith', ti: 'BE' }])
    expect(full.settings).toEqual({ concurrency: 4, defaultProvider: 'claude' })
    expect(full.workers).toEqual([{ pane: 'term_x', provider: 'claude' }])
  })

  it('teamChat:setAppSettings ghi name/roster/settings; concurrency clamp 1-8; rác bỏ qua', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const res = handlers.get('teamChat:setAppSettings')?.(undefined, {
      name: 'Hoi',
      roster: [{ av: '🔨', nm: 'smith', ti: 'BE' }],
      settings: { concurrency: 99, defaultProvider: 'codex', autoFollowWorktree: false, junk: 1 }
    }) as { ok: boolean }
    expect(res.ok).toBe(true)
    expect(kvStore['team.chat.name']).toEqual('Hoi')
    expect(kvStore['team.chat.roster']).toEqual([{ av: '🔨', nm: 'smith', ti: 'BE' }])
    const st = kvStore['team.chat.settings'] as Record<string, unknown>
    expect(st.concurrency).toBe(8)
    expect(st.defaultProvider).toBe('codex')
    expect(st.autoFollowWorktree).toBe(false)
    expect(st.junk).toBeUndefined()
    const bad = handlers.get('teamChat:setAppSettings')?.(undefined, {
      name: 42,
      roster: 'nope',
      settings: 'nope'
    }) as { ok: boolean }
    expect(bad.ok).toBe(true) // trường rác bỏ qua, không nổ
  })

  // Feature Member Card (CEO 19/11) — slot team.chat.agents map key nm
  // {provider?, brief?, role?}: getAppSettings trả agents; setAppSettings
  // merge-upsert (KHÔNG xoá key cũ); rác (không phải object) bỏ qua.
  it('teamChat:getAppSettings trả agents từ slot team.chat.agents (rỗng → {})', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const empty = handlers.get('teamChat:getAppSettings')?.(undefined) as {
      ok?: boolean
      agents?: unknown
    }
    expect(empty.ok).toBe(true)
    expect(empty.agents).toEqual({})
    kvStore['team.chat.agents'] = {
      value: { smith: { provider: 'codex', brief: '.claude/agents/be-dev.md' } }
    }
    const full = handlers.get('teamChat:getAppSettings')?.(undefined) as { agents?: unknown }
    expect(full.agents).toEqual({
      smith: { provider: 'codex', brief: '.claude/agents/be-dev.md' }
    })
  })

  it('teamChat:setAppSettings merge-upsert agents vào slot; giữ key cũ; rác bỏ qua', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const res = handlers.get('teamChat:setAppSettings')?.(undefined, {
      agents: { smith: { provider: 'codex', role: 'BE' } }
    }) as { ok: boolean }
    expect(res.ok).toBe(true)
    expect(kvStore['team.chat.agents']).toEqual({
      smith: { provider: 'codex', role: 'BE' }
    })
    // lần 2: thêm weaver — smith phải còn nguyên (merge, không ghi đè cả map)
    const res2 = handlers.get('teamChat:setAppSettings')?.(undefined, {
      agents: { weaver: { brief: '.claude/agents/fe-dev.md' } }
    }) as { ok: boolean }
    expect(res2.ok).toBe(true)
    expect(kvStore['team.chat.agents']).toEqual({
      smith: { provider: 'codex', role: 'BE' },
      weaver: { brief: '.claude/agents/fe-dev.md' }
    })
    // rác: agents không phải object → bỏ qua, slot giữ nguyên; entry rác bỏ
    const res3 = handlers.get('teamChat:setAppSettings')?.(undefined, {
      agents: 'nope'
    }) as { ok: boolean }
    expect(res3.ok).toBe(true)
    expect(kvStore['team.chat.agents']).toEqual({
      smith: { provider: 'codex', role: 'BE' },
      weaver: { brief: '.claude/agents/fe-dev.md' }
    })
  })

  // FIX-2 P1 (warden 19/11): reset = entry rỗng {} THAY THẾ entry cũ qua
  // merge-upsert (không còn provider cũ) — không phải skip.
  it('teamChat:setAppSettings entry rỗng {} đè entry cũ (reset về inherit)', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    kvStore['team.chat.agents'] = { value: { smith: { provider: 'codex', role: 'BE' } } }
    const res = handlers.get('teamChat:setAppSettings')?.(undefined, {
      agents: { smith: {} }
    }) as { ok: boolean }
    expect(res.ok).toBe(true)
    expect(kvStore['team.chat.agents']).toEqual({ smith: {} })
  })

  it('teamChat:captainCmd validate + ghi slot team.chat.captainCmd (wake/adopt/release)', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    expect(
      handlers.get('teamChat:captainCmd')?.(undefined, { action: 'fly', room: 'orca' })
    ).toEqual({ ok: false, reason: 'action wake|adopt|release and room are required' })
    expect(handlers.get('teamChat:captainCmd')?.(undefined, { action: 'wake' })).toEqual({
      ok: false,
      reason: 'action wake|adopt|release and room are required'
    })
    const ok = handlers.get('teamChat:captainCmd')?.(undefined, {
      action: 'adopt',
      room: 'orca',
      pane: 'term_abc'
    }) as { ok: boolean }
    expect(ok.ok).toBe(true)
    const slot = kvStore['team.chat.captainCmd'] as {
      at: number
      action: string
      room: string
      pane?: string
    }
    expect(slot.action).toBe('adopt')
    expect(slot.room).toBe('orca')
    expect(slot.pane).toBe('term_abc')
    expect(typeof slot.at).toBe('number')
  })

  it('teamChat:roomCmd chấp nhận update (meta) + open + delete — parity plugin', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const upd = handlers.get('teamChat:roomCmd')?.(undefined, {
      action: 'update',
      room: 'orca',
      meta: { name: 'Orca', linearIssue: 'HOI-99' }
    }) as { ok: boolean }
    expect(upd.ok).toBe(true)
    const slot = kvStore['team.chat.roomCmd'] as {
      action: string
      room: string
      meta?: Record<string, unknown>
    }
    expect(slot.action).toBe('update')
    expect(slot.meta).toEqual({ name: 'Orca', linearIssue: 'HOI-99' })
    for (const action of ['open', 'delete']) {
      const res = handlers.get('teamChat:roomCmd')?.(undefined, {
        action,
        room: 'orca'
      }) as { ok: boolean } | undefined
      expect(res?.ok).toBe(true)
    }
    expect(handlers.get('teamChat:roomCmd')?.(undefined, { action: 'purge', room: 'x' })).toEqual({
      ok: false,
      reason: 'action create|close|open|delete|update and room are required'
    })
  })
})

// Mirror contract (plugin retire 2.3.26): setAppSettings đụng name/roster/settings
// phải ghi lại ~/.claude/chat/roster.json ngay — kit bins + ensureWorkerBots đọc file này.
describe('teamChat:setAppSettings — roster mirror propagation', () => {
  let mirrorPath: string
  let prevClaudeHome: string | undefined

  beforeEach(() => {
    handlers.clear()
    for (const key of Object.keys(kvStore)) {
      delete kvStore[key]
    }
    electronHome.dir = mkdtempSync(join(tmpdir(), 'orca-tc-ipc-home-'))
    mirrorPath = join(electronHome.dir, '.claude', 'chat', 'roster.json')
    prevClaudeHome = process.env.WAKII_CLAUDE_HOME
    delete process.env.WAKII_CLAUDE_HOME
  })

  afterEach(() => {
    vi.clearAllMocks()
    rmSync(electronHome.dir, { recursive: true, force: true })
    if (prevClaudeHome === undefined) {
      delete process.env.WAKII_CLAUDE_HOME
    } else {
      process.env.WAKII_CLAUDE_HOME = prevClaudeHome
    }
  })

  it('save roster → mirror roster.json xuất hiện ngay với members + defaults', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const res = handlers.get('teamChat:setAppSettings')?.(undefined, {
      roster: [{ av: '🔨', nm: 'smith', ti: 'BE' }]
    }) as { ok: boolean }
    expect(res.ok).toBe(true)
    expect(existsSync(mirrorPath)).toBe(true)
    expect(JSON.parse(readFileSync(mirrorPath, 'utf8'))).toEqual({
      ceo: 'CEO',
      concurrency: 3,
      defaultProvider: 'claude',
      members: [{ av: '🔨', nm: 'smith', ti: 'BE' }]
    })
  })

  it('patch chỉ agents → KHÔNG ghi mirror (agents không feed mirror)', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    const res = handlers.get('teamChat:setAppSettings')?.(undefined, {
      agents: { smith: { provider: 'codex' } }
    }) as { ok: boolean }
    expect(res.ok).toBe(true)
    expect(existsSync(mirrorPath)).toBe(false)
  })

  it('patch name → mirror ceo đổi; settings → concurrency/defaultProvider đổi', async () => {
    const { registerTeamChatHandlers } = await import('./team-chat')
    registerTeamChatHandlers({ userDataPath: '/tmp/u' })
    handlers.get('teamChat:setAppSettings')?.(undefined, { name: 'Alice' })
    expect((JSON.parse(readFileSync(mirrorPath, 'utf8')) as { ceo: string }).ceo).toBe('Alice')
    handlers.get('teamChat:setAppSettings')?.(undefined, {
      settings: { concurrency: 5, defaultProvider: 'codex' }
    })
    expect(JSON.parse(readFileSync(mirrorPath, 'utf8'))).toEqual({
      ceo: 'Alice',
      concurrency: 5,
      defaultProvider: 'codex',
      members: []
    })
  })

  it('write fail → {ok:false} và KHÔNG ghi mirror', async () => {
    const storeMod = await import('../plugins/storage/plugin-storage-store')
    const origSet = storeMod.PluginKvStore.prototype.set
    const spy = vi.spyOn(storeMod.PluginKvStore.prototype, 'set').mockImplementation(function (
      this: unknown,
      key: string,
      value: unknown
    ) {
      if (key === 'team.chat.roster') {
        return { ok: false, error: 'disk full' }
      }
      return origSet.call(this, key, value as Parameters<typeof origSet>[1])
    })
    try {
      const { registerTeamChatHandlers } = await import('./team-chat')
      registerTeamChatHandlers({ userDataPath: '/tmp/u' })
      const res = handlers.get('teamChat:setAppSettings')?.(undefined, {
        name: 'Alice',
        roster: [{ nm: 'smith' }]
      }) as { ok: boolean; reason?: string }
      expect(res.ok).toBe(false)
      expect(res.reason).toBe('disk full')
      expect(existsSync(mirrorPath)).toBe(false)
    } finally {
      spy.mockRestore()
    }
  })
})
