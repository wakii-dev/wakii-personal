// HOI-59 SF-1 — tick consumer tests on a tmp DB (pattern: plugin team-db.test.mjs).
// The builtin worker tick must keep the plugin's slot contract identical:
// send consume inserts to DB + clears the slot; tail/rooms publish plugin shapes.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
// buildRoomSet/buildRoomsList: tick.ts xoá re-export compat (max-lines 300,
// HOI-71) — test import thẳng module nguồn.
import { buildRoomSet } from './team-chat-worker-publishers'
import { buildRoomsList } from './team-chat-worker-rooms'
import type { TeamChatStorageBridge } from './team-chat-protocol'
import { afterAll, describe, expect, it } from 'vitest'
import { rmSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Publishers must never hit the real orca CLI in tests: terminal list exposes
// a live captain pane, worktree list one workspace entry.
const { setOrcaRunner } = await import('./team-chat-worker-publishers')
setOrcaRunner(async (args) =>
  args[0] === 'worktree'
    ? JSON.stringify({ result: { worktrees: [{ path: '/workspaces/repo/wt/a' }] } })
    : JSON.stringify({ result: { terminals: [{ handle: 'cap1' }] } })
)

const tmpBase = mkdtempSync(join(tmpdir(), 'team-chat-tick-'))

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
  rmSync(tmpBase, { recursive: true, force: true })
})

type FakeBridge = {
  store: Map<string, unknown>
  tailChangedCount: number
}

function fakeBridge(seed: Record<string, unknown> = {}): FakeBridge & TeamChatStorageBridge {
  const store = new Map<string, unknown>(Object.entries(seed))
  const bridge = {
    store,
    tailChangedCount: 0,
    get: async (key: string) => (store.has(key) ? { value: store.get(key) } : { value: null }),
    set: async (key: string, value: unknown) => {
      store.set(key, value)
    },
    deleteKey: async (key: string) => {
      store.delete(key)
    },
    keys: async () => [...store.keys()],
    onTailChanged: () => {
      bridge.tailChangedCount++
    }
  }
  return bridge
}

async function importTick() {
  return await import('./team-chat-worker-tick')
}

/** Seed an open room so FK-ON message inserts succeed (plugin contract: unknown rooms drop sends). */
async function seedRoom(channel: string): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db) => {
    teamDb.upsertRoom(db, { id: channel, worktree: '/tmp/wt', status: 'open' })
  })
}

// SF-2b — pageReq/searchReq consumers (plugin main.mjs:1755-1782 parity).
describe('HOI-59 SF-2b tick — older-page + search consumers', () => {
  it('pageReq {sig,channel,before} → pageRes {req, lines} từ DB, sig cũ không re-answer', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    await seedRoom('orca')
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, {
        room: 'orca',
        from: 'captain',
        role: 'captain',
        text: 'tin cũ hơn',
        at: 900
      })
      teamDb.insertMessage(db, {
        room: 'orca',
        from: 'captain',
        role: 'captain',
        text: 'tin mới',
        at: 2000
      })
    })
    const state = createTeamChatTickState()
    const bridge = fakeBridge({
      'team.chat.pageReq': { sig: 'pg1', channel: 'orca', before: 2000 }
    })
    await runTeamChatTick(bridge, state)
    const res = bridge.store.get('team.chat.pageRes') as { req: string; lines: string[] }
    expect(res.req).toBe('pg1')
    const lines = res.lines.map((l) => JSON.parse(l) as { text: string })
    expect(lines.some((m) => m.text === 'tin cũ hơn')).toBe(true)
    expect(lines.some((m) => m.text === 'tin mới')).toBe(false)
    // sig đã trả → tick kế không ghi lại
    bridge.store.delete('team.chat.pageRes')
    await runTeamChatTick(bridge, state)
    expect(bridge.store.get('team.chat.pageRes')).toBeUndefined()
  })

  it('searchReq {sig,channel,query} → searchRes {sig,rows} chỉ tin khớp text', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    await seedRoom('orca')
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, {
        room: 'orca',
        from: 'captain',
        role: 'captain',
        text: 'SF-2b port widgets',
        at: 100
      })
      teamDb.insertMessage(db, {
        room: 'orca',
        from: 'weaver',
        role: 'worker',
        text: 'việc khác',
        at: 200
      })
    })
    const state = createTeamChatTickState()
    const bridge = fakeBridge({
      'team.chat.searchReq': { sig: 'sr1', channel: 'orca', query: 'widgets' }
    })
    await runTeamChatTick(bridge, state)
    const res = bridge.store.get('team.chat.searchRes') as { sig: string; rows: { text: string }[] }
    expect(res.sig).toBe('sr1')
    expect(res.rows.length).toBe(1)
    expect(res.rows[0].text).toBe('SF-2b port widgets')
  })
})

describe('HOI-59 SF-1 builtin tick — slot shim contract', () => {
  it('consumeOwnerSlot: send slot → DB message + slot cleared (plugin send-gate semantics)', async () => {
    const { runTeamChatTick } = await importTick()
    await seedRoom('orca')
    const bridge = fakeBridge({
      'team.chat.send': { at: 1700, from: 'owner', text: 'xin lỗi team', channel: 'orca' }
    })
    await runTeamChatTick(bridge)
    expect(bridge.store.get('team.chat.send')).toBeNull()
    const tail = bridge.store.get('team.chat.tail') as string[]
    const parsed = tail.map(
      (line) => JSON.parse(line) as { channel: string; text: string; from: string }
    )
    const inserted = parsed.find((m) => m.text === 'xin lỗi team')
    expect(inserted).toBeTruthy()
    expect(inserted?.channel).toBe('orca')
    expect(inserted?.from).toBe('owner')
  })

  it('HOI-59 fix: send vào room chưa có row → skip + slot cleared, không FK fail', async () => {
    const { runTeamChatTick } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    const bridge = fakeBridge({
      'team.chat.send': { at: 1800, from: 'owner', text: 'room ma', channel: 'ghost-room' }
    })
    await expect(runTeamChatTick(bridge)).resolves.toBeUndefined()
    expect(bridge.store.get('team.chat.send')).toBeNull()
    const tail = (bridge.store.get('team.chat.tail') as string[]) || []
    expect(
      tail.map((l) => JSON.parse(l) as { text: string }).some((m) => m.text === 'room ma')
    ).toBe(false)
    teamDb.withTeamDb((db) => {
      const rows = db
        .prepare('SELECT COUNT(*) AS n FROM messages WHERE room = ?')
        .get('ghost-room') as { n: number }
      expect(rows.n).toBe(0)
    })
    expect(teamDb.getRoomWorktree(teamDb.getTeamDb(), 'ghost-room')).toBeNull()
  })

  it('send vào room có row nhưng worktree null → vẫn insert (room tạo từ panel repo không path-like)', async () => {
    const { runTeamChatTick } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    teamDb.withTeamDb((db) => {
      teamDb.upsertRoom(db, { id: 'wt-null-room', worktree: null, status: 'open' })
    })
    const bridge = fakeBridge({
      'team.chat.send': {
        at: 1900,
        from: 'owner',
        text: 'tin room không worktree',
        channel: 'wt-null-room'
      }
    })
    await expect(runTeamChatTick(bridge)).resolves.toBeUndefined()
    expect(bridge.store.get('team.chat.send')).toBeNull()
    teamDb.withTeamDb((db) => {
      const rows = db
        .prepare('SELECT COUNT(*) AS n FROM messages WHERE room = ?')
        .get('wt-null-room') as { n: number }
      expect(rows.n).toBe(1)
    })
  })

  it('dedupe window: cùng text/at trong 3s không INSERT lần 2', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const state = createTeamChatTickState()
    await seedRoom('orca')
    const bridge = fakeBridge({
      'team.chat.send': { at: 1700, from: 'owner', text: 'dup', channel: 'orca' }
    })
    await runTeamChatTick(bridge, state)
    const first = (bridge.store.get('team.chat.tail') as string[]).length
    bridge.store.set('team.chat.send', { at: 1701, from: 'owner', text: 'dup', channel: 'orca' })
    await runTeamChatTick(bridge, state)
    const second = bridge.store.get('team.chat.tail') as string[]
    expect(second.length).toBe(first)
  })

  it('tail publish theo last-line sig + fires tail-changed', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    await seedRoom('orca')
    const state = createTeamChatTickState()
    const bridge = fakeBridge()
    await runTeamChatTick(bridge, state)
    const afterFirst = bridge.tailChangedCount
    // New message → tail published once more.
    bridge.store.set('team.chat.send', { at: 1800, from: 'owner', text: 'msg 1', channel: 'orca' })
    await runTeamChatTick(bridge, state)
    expect(bridge.tailChangedCount).toBe(afterFirst + 1)
    // Nothing changed → no re-publish.
    await runTeamChatTick(bridge, state)
    expect(bridge.tailChangedCount).toBe(afterFirst + 1)
  })

  it('rooms list shape khớp plugin contract (id/status/feature/run/meta/msgs/lastAt, general ưu tiên)', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const bridge = fakeBridge()
    await runTeamChatTick(bridge, createTeamChatTickState())
    const rooms = bridge.store.get('team.chat.rooms') as Record<string, unknown>[]
    expect(Array.isArray(rooms)).toBe(true)
    for (const room of rooms) {
      expect(Object.keys(room).sort()).toEqual(
        ['feature', 'id', 'lastAt', 'meta', 'msgs', 'run', 'status'].sort()
      )
    }
    // general đứng đầu khi có mặt.
    const list = buildRoomsList({ general: { status: 'open' }, zzz: { status: 'open' } }, [])
    expect(list[0].id).toBe('general')
  })

  it('deleted room không tạo tab; room đóng không vào list', async () => {
    const list = buildRoomsList(
      {
        general: { status: 'deleted' },
        closed1: { status: 'closed' },
        open1: { status: 'open' }
      },
      []
    )
    expect(list.map((r) => r.id)).toEqual(['open1'])
  })
})

describe('HOI-59 SF-1 Phase-B publishers', () => {
  it('publishWorkers: DB workers → slot list shape, captain bị lọc; live theo terminal list', async () => {
    const teamDb = await import('./lib/team-db.mjs')
    teamDb.withTeamDb((db) => {
      teamDb.upsertWorker(db, { pane: 'p1', name: 'weaver-1', room: 'orca', worktree: '/wt/a' })
      teamDb.upsertWorker(db, { pane: 'cap1', name: 'captain', room: 'orca', worktree: '/wt/c' })
    })
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const bridge = fakeBridge()
    await runTeamChatTick(bridge, createTeamChatTickState())
    const workers = bridge.store.get('team.chat.workers') as Record<string, unknown>[]
    expect(workers.some((w) => w.pane === 'p1' && w.live === false)).toBe(true)
    expect(workers.some((w) => w.name === 'captain')).toBe(false)
    const captain = bridge.store.get('team.chat.captain') as Record<string, Record<string, unknown>>
    // cap1 sống theo fake terminal list → room orca online qua captain entry.
    expect(captain.orca).toEqual({ online: true, pane: 'cap1', worktree: '/wt/c' })
  })

  it('publishProjects: worktree list → slot shape {current,currentPath,root,items}', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const bridge = fakeBridge()
    await runTeamChatTick(bridge, createTeamChatTickState())
    const projects = bridge.store.get('team.chat.projects') as Record<string, unknown>
    expect(Object.keys(projects).sort()).toEqual(['current', 'currentPath', 'items', 'root'].sort())
    expect((projects.items as { name: string }[]).some((i) => i.name === 'repo')).toBe(true)
  })

  it('buildRoomSet: DB rooms + tail channels, deleted room bị loại', async () => {
    const tail = [
      JSON.stringify({ at: 1, channel: 'orca' }),
      JSON.stringify({ at: 2, channel: 'dead' })
    ]
    const roomSet = buildRoomSet({ orca: { status: 'open' }, dead: { status: 'deleted' } }, tail)
    expect([...roomSet].sort()).toEqual(['orca'])
  })
})

describe('HOI-59 SF-1 — 2 instance env resolve đúng DB (U3/env)', () => {
  it('resolveDbPath theo ORCA_APP_DATA khác nhau → 2 DB khác nhau', async () => {
    const teamDb = await import('./lib/team-db.mjs')
    const a = teamDb.resolveDbPath('/tmp/instance-a', 'darwin', '/h')
    const b = teamDb.resolveDbPath('/tmp/instance-b', 'darwin', '/h')
    expect(a).toBe(join('/tmp/instance-a', 'team-chat', 'team-chat.db'))
    expect(b).toBe(join('/tmp/instance-b', 'team-chat', 'team-chat.db'))
    expect(a).not.toBe(b)
  })

  it('env gate: builtin default ON — opt-out bằng ORCA_TEAM_CHAT_BUILTIN=0', async () => {
    const { isTeamChatBuiltinEnabled } = await import('./team-chat-worker-host')
    expect(isTeamChatBuiltinEnabled({ ORCA_TEAM_CHAT_BUILTIN: '1' })).toBe(true)
    expect(isTeamChatBuiltinEnabled({})).toBe(true)
    expect(isTeamChatBuiltinEnabled({ ORCA_TEAM_CHAT_BUILTIN: '' })).toBe(true)
    expect(isTeamChatBuiltinEnabled({ ORCA_TEAM_CHAT_BUILTIN: '0' })).toBe(false)
  })
})

// Bug 18/11 — tin owner trong room KHÔNG được ACK/route: router Captain chỉ
// tồn tại trong plugin main.mjs (plugin tick chết khi builtin flip SF-3) —
// builtin tick phải tự route: owner luôn ACK + forward khi captain sống.
describe('builtin router — tin owner luôn ACK + forward khi captain sống', () => {
  it("owner 'hello' trong tail → ACK 📡 vào room + forward vào pane captain sống, tick kế không kép", async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    const router = await import('./team-chat-worker-router')
    await seedRoom('orca')
    const sent: string[][] = []
    router.setRouterCliRunner(async (args) => {
      sent.push(args)
      if (args[0] === 'terminal' && args[1] === 'list') {
        return JSON.stringify({ result: { terminals: [{ handle: 'cap1' }] } })
      }
      return ''
    })
    const now = Date.now()
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, {
        room: 'orca',
        from: 'captain',
        role: 'captain',
        text: 'on-duty',
        at: now + 1000
      })
      teamDb.insertMessage(db, {
        room: 'orca',
        from: 'owner',
        role: 'owner',
        text: 'hello',
        at: now + 2000
      })
    })
    const state = createTeamChatTickState()
    state.captainSeenAt = now
    const bridge = fakeBridge()
    await runTeamChatTick(bridge, state)
    const send = sent.find((a) => a[0] === 'terminal' && a[1] === 'send')
    expect(send).toBeTruthy()
    expect(send?.join(' ')).toContain('hello')
    // tick kế: tail slot publish trước router trong cùng tick → ACK thấy ở tick kế;
    // seenAt đã qua tin owner → không ACK/forward kép
    sent.length = 0
    await runTeamChatTick(bridge, state)
    const tail = (bridge.store.get('team.chat.tail') as string[]).map(
      (l) => JSON.parse(l) as { from: string; text: string; channel?: string }
    )
    expect(
      tail.some(
        (m) =>
          m.channel === 'orca' &&
          m.from === 'captain' &&
          String(m.text).startsWith('📡 Captain ACK')
      )
    ).toBe(true)
    expect(sent.filter((a) => a[0] === 'terminal' && a[1] === 'send').length).toBe(0)
    router.setRouterCliRunner(null)
  })

  it('kill switch: owner nhắn "dừng" → KHÔNG forward xuống captain, chỉ báo 🛑', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    const router = await import('./team-chat-worker-router')
    await seedRoom('route2')
    const sent: string[][] = []
    router.setRouterCliRunner(async (args) => {
      sent.push(args)
      if (args[0] === 'terminal' && args[1] === 'list') {
        return JSON.stringify({ result: { terminals: [{ handle: 'cap1' }] } })
      }
      return ''
    })
    const now = Date.now() + 10_000 // sau tin 'hello' của test trước → chỉ route tin mới
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, {
        room: 'route2',
        from: 'owner',
        role: 'owner',
        text: 'dừng',
        at: now + 1000
      })
    })
    const state = createTeamChatTickState()
    state.captainSeenAt = now
    const bridge = fakeBridge()
    await runTeamChatTick(bridge, state)
    await runTeamChatTick(bridge, state) // tail slot publish trước router → 🛑 thấy ở tick kế
    const tail = (bridge.store.get('team.chat.tail') as string[]).map(
      (l) => JSON.parse(l) as { from: string; text: string; channel?: string }
    )
    expect(
      tail.some(
        (m) =>
          m.channel === 'route2' &&
          m.from === 'captain' &&
          String(m.text).startsWith('📡 Captain ACK')
      )
    ).toBe(false)
    expect(
      tail.some(
        (m) => m.channel === 'route2' && m.from === 'system' && String(m.text).startsWith('🛑')
      )
    ).toBe(true)
    expect(sent.filter((a) => a[0] === 'terminal' && a[1] === 'send').length).toBe(0)
    router.setRouterCliRunner(null)
  })
})

// CEO 'hello' 19:48:37 18/11 rơi giữa app cũ tắt & worker builtin mới start —
// routeOwnerMessages init captainSeenAt=Date.now() lúc worker load nuốt tin
// vĩnh viễn. Fix: persist captainSeenAt vào kv team-chat.db sau mỗi lần
// advance; worker mới restore mốc cũ → tin giữa 2 restart có at > mốc → route;
// tin đã route trước restart (≤ mốc) không lặp.
describe('captainSeenAt persist — restart giữa chừng vẫn route tin mới', () => {
  it('route tin → kv seenAt persist; worker mới restore mốc cũ; tin giữa restart route 1 lần, tin đã route không lặp', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    const router = await import('./team-chat-worker-router')
    await seedRoom('seen1')
    // liveCaptainPane đọc workers DB reg — seed captain pane sống (test khác
    // phụ thuộc seed rò rỉ từ describe publishWorkers; tự chủ để không lệch -t)
    teamDb.withTeamDb((db) => {
      teamDb.upsertWorker(db, { pane: 'cap1', name: 'captain', room: 'seen1', worktree: '/wt/c' })
    })
    // C toàn DB message + mốc kv — tail là toàn cục, test trước để tin at > a1
    // sẽ khiến state1 route hộ → kv cuối ≠ a1 → test lệch thứ tự chạy.
    teamDb.withTeamDb((db) => {
      db.prepare('DELETE FROM messages').run()
      db.prepare('DELETE FROM kv WHERE key = ?').run('team.chat.captain.seenAt')
    })
    const sent: string[][] = []
    router.setRouterCliRunner(async (args) => {
      sent.push(args)
      if (args[0] === 'terminal' && args[1] === 'list') {
        return JSON.stringify({ result: { terminals: [{ handle: 'cap1' }] } })
      }
      return ''
    })
    const a1 = Date.now() - 10_000 // tin 1: worker cũ sống TRƯỚC tin này
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, {
        room: 'seen1',
        from: 'owner',
        role: 'owner',
        text: 'hello-1',
        at: a1
      })
    })
    // Worker cũ (start trước a1 → mốc a1-1000): route hello-1
    const state1 = createTeamChatTickState()
    state1.captainSeenAt = a1 - 1000
    await runTeamChatTick(fakeBridge(), state1)
    expect(sent.filter((a) => a.join(' ').includes('hello-1')).length).toBe(1)
    // mốc persist kv === a1 (advance cuối của tick này)
    const kvRow = teamDb.withTeamDbVal(
      (db) =>
        db.prepare('SELECT value FROM kv WHERE key = ?').get('team.chat.captain.seenAt') as
          | { value: unknown }
          | undefined,
      undefined
    )
    expect(kvRow && Number(kvRow.value)).toBe(a1)
    // CEO gửi tin 2 trong window chết — at SAU ACK của tick cũ (ACK cũng là tin
    // captain trong DB và advance seenAt) nhưng TRƯỚC thời điểm worker mới
    // load: init Date.now() của worker mới nuốt nó nếu KHÔNG restore kv.
    await new Promise((r) => setTimeout(r, 5))
    const a2 = Date.now()
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, {
        room: 'seen1',
        from: 'owner',
        role: 'owner',
        text: 'hello-2',
        at: a2
      })
    })
    sent.length = 0
    // Worker mới: init Date.now() nuốt a2 nếu KHÔNG restore kv
    const state2 = createTeamChatTickState()
    await runTeamChatTick(fakeBridge(), state2)
    expect(state2.captainSeenAt).toBe(a2)
    expect(sent.filter((a) => a.join(' ').includes('hello-2')).length).toBe(1)
    expect(sent.filter((a) => a.join(' ').includes('hello-1')).length).toBe(0)
    // tick kế: seenAt đã qua a2 → không forward kép
    await runTeamChatTick(fakeBridge(), state2)
    expect(sent.filter((a) => a.join(' ').includes('hello-2')).length).toBe(1)
    router.setRouterCliRunner(null)
  })
})

// roomCmd consume (SF-5 parity plugin main.mjs ~1552-1655) — nút Tạo room
// vô hiệu khi builtin tick không consume slot (CEO 19/11).
describe('roomCmd consume — builtin tick tạo/đóng room thật', () => {
  it('create → rooms DB có room (worktree từ repo path) + slot clear + rooms publish', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    const state = createTeamChatTickState()
    const bridge = fakeBridge({
      'team.chat.roomCmd': {
        at: Date.now(),
        action: 'create',
        room: 'New Feature',
        repo: '/workspaces/repo/wt/new-feature'
      }
    })
    await runTeamChatTick(bridge, state)
    let rooms: Record<string, Record<string, unknown>> = {}
    teamDb.withTeamDb((db) => {
      rooms = teamDb.loadRoomsDb(db)
    })
    const room = rooms['new-feature']
    expect(room).toBeTruthy()
    expect(room.status).toBe('open')
    expect(room.worktree).toBe('/workspaces/repo/wt/new-feature')
    expect(room.feature).toBe('feature')
    // slot consume xong clear (chống re-consume)
    expect(bridge.store.get('team.chat.roomCmd')).toBeNull()
    // rooms DB đổi → publish team.chat.rooms cho panel
    const published = bridge.store.get('team.chat.rooms') as { id: string }[]
    expect(published.some((r) => r.id === 'new-feature')).toBe(true)
  })

  it('create trùng tên room đang mở → open lại, không duplicate không crash', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    await seedRoom('orca')
    const state = createTeamChatTickState()
    const bridge = fakeBridge({
      'team.chat.roomCmd': { at: Date.now() + 1, action: 'create', room: 'orca', repo: 'team' }
    })
    await expect(runTeamChatTick(bridge, state)).resolves.toBeUndefined()
    let rooms: Record<string, Record<string, unknown>> = {}
    teamDb.withTeamDb((db) => {
      rooms = teamDb.loadRoomsDb(db)
    })
    expect(Object.keys(rooms).filter((k) => k === 'orca')).toHaveLength(1)
    expect(rooms['orca'].status).toBe('open')
    // repo không phải path → giữ worktree gốc, không xoá metadata
    expect(rooms['orca'].worktree).toBe('/tmp/wt')
    expect(bridge.store.get('team.chat.roomCmd')).toBeNull()
  })

  it('close → status closed; update → merge meta; delete → xoá messages + row (CEO 10/11)', async () => {
    const { runTeamChatTick, createTeamChatTickState } = await importTick()
    const teamDb = await import('./lib/team-db.mjs')
    await seedRoom('orca')
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, { room: 'orca', from: 'x', role: 'owner', text: 'bye', at: 1 })
    })
    const state = createTeamChatTickState()
    const roomStatus = (): string => {
      let status = ''
      teamDb.withTeamDb((db) => {
        status = String(
          (
            db.prepare('SELECT status FROM rooms WHERE id = ?').get('orca') as
              | { status?: string }
              | undefined
          )?.status ?? ''
        )
      })
      return status
    }
    await runTeamChatTick(
      fakeBridge({ 'team.chat.roomCmd': { at: Date.now() + 2, action: 'close', room: 'orca' } }),
      state
    )
    expect(roomStatus()).toBe('closed')
    await runTeamChatTick(
      fakeBridge({
        'team.chat.roomCmd': {
          at: Date.now() + 3,
          action: 'update',
          room: 'orca',
          meta: { ticket: 'HOI-60' }
        }
      }),
      state
    )
    let meta = ''
    teamDb.withTeamDb((db) => {
      meta = String(
        (db.prepare('SELECT meta FROM rooms WHERE id = ?').get('orca') as { meta?: string })
          ?.meta ?? ''
      )
    })
    expect(JSON.parse(meta || '{}').ticket).toBe('HOI-60')
    await runTeamChatTick(
      fakeBridge({ 'team.chat.roomCmd': { at: Date.now() + 4, action: 'delete', room: 'orca' } }),
      state
    )
    let row: unknown
    let msgCount = -1
    teamDb.withTeamDb((db) => {
      row = db.prepare('SELECT id FROM rooms WHERE id = ?').get('orca')
      msgCount = Number(
        (
          db.prepare('SELECT COUNT(*) AS c FROM messages WHERE room = ?').get('orca') as {
            c: number
          }
        ).c
      )
    })
    expect(row).toBeUndefined()
    expect(msgCount).toBe(0)
    expect(roomStatus()).toBe('')
  })
})
