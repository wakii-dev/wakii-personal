// HOI-59 SF-3 — builtin autonomy consumer tests on a tmp DB (pattern SF-1 tick
// test + plugin team-db.test.mjs). Contract under test:
//   1. kv claim keys byte-identical to the plugin host (main.mjs:940/1132/1133)
//   2. 2-host race: plugin-side SQL helpers vs builtin helpers on the SAME DB
//      → exactly one winner per claimSpawn / in-flight / respawn bucket
//   3. cron-loop + watchdog + wake slot run from the builtin worker (mock bridge)
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import {
  builtinAutonomyKey,
  migratePluginAutonomyToBuiltin,
  setBuiltinAutonomySettings
} from './builtin-autonomy-settings'
import { afterAll, describe, expect, it, vi } from 'vitest'

// Spam 🛑 18/11: suite này post qua appendLine (bus.mjs mkdir chatDir lúc
// load) — phải đặt ORCA_APP_DATA + WAKII_CLAUDE_HOME TRƯỚC module eval,
// không thì real-agent-home guard nuốt post → assert 0 tin (6 đỏ baseline).
afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

function fakeBridge(seed: Record<string, unknown> = {}): {
  store: Map<string, unknown>
  get: (key: string) => Promise<unknown>
  set: (key: string, value: unknown) => Promise<void>
  deleteKey: (key: string) => Promise<void>
  keys: () => Promise<string[]>
} {
  const store = new Map<string, unknown>(Object.entries(seed))
  return {
    store,
    get: async (key: string) => (store.has(key) ? { value: store.get(key) } : { value: null }),
    set: async (key: string, value: unknown) => {
      store.set(key, value)
    },
    deleteKey: async (key: string) => {
      store.delete(key)
    },
    keys: async () => [...store.keys()]
  }
}

type TestDbRow = Record<string, unknown>
type TestDbStatement = {
  run: (...params: unknown[]) => { changes: number }
  get: (...params: unknown[]) => TestDbRow | undefined
  all: (...params: unknown[]) => TestDbRow[]
}
type TestDb = { prepare: (sql: string) => TestDbStatement }

type TeamDbModule = {
  withTeamDb: (fn: (db: TestDb) => void) => void
  upsertRoom: (db: TestDb, r: { id: string; worktree?: string; status?: string }) => void
}

async function seedRoom(id: string, worktree = '/tmp/wt'): Promise<void> {
  const teamDb: TeamDbModule = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db) => {
    teamDb.upsertRoom(db, { id, worktree, status: 'open' })
  })
}

async function dbAll(sql: string, params: unknown[] = []): Promise<TestDbRow[]> {
  const teamDb = await import('./lib/team-db.mjs')
  let rows: TestDbRow[] = []
  teamDb.withTeamDb((db) => {
    rows = db.prepare(sql).all(...params)
  })
  return rows
}

async function insertTicketRow(
  room: string,
  id: number,
  identifier: string,
  status = 'queued',
  updatedAt = Date.now()
): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db) => {
    db.prepare(
      'INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, attempts, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
    ).run(
      id,
      room,
      'linear',
      `ISS-${id}`,
      identifier,
      `ticket ${identifier}`,
      status,
      0,
      Date.now(),
      updatedAt
    )
  })
}

/** Host A = plugin worker kv helpers — SQL verbatim from plugin main.mjs:831-860. */
async function makePluginHostKv(): Promise<{
  kvGet: (key: string) => Promise<string | null>
  kvSet: (key: string, val: unknown) => Promise<void>
  kvClaim: (key: string) => Promise<boolean>
}> {
  const teamDb = await import('./lib/team-db.mjs')
  return {
    kvGet: (key) =>
      new Promise((res) => {
        teamDb.withTeamDb((db: TestDb) => {
          const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
          res(row ? (row.value as string) : null)
        })
      }),
    kvSet: (key, val) =>
      new Promise((res) => {
        teamDb.withTeamDb((db: TestDb) => {
          db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
            key,
            String(val),
            Date.now()
          )
          res()
        })
      }),
    kvClaim: (key) =>
      new Promise((res) => {
        teamDb.withTeamDb((db: TestDb) => {
          const claimed =
            db
              .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
              .run(key, '1', Date.now()).changes > 0
          res(claimed)
        })
      })
  }
}

const noopLog = () => {}
const noopNotify = async () => {}
const noopCliRun = async () => ''

async function makeWorker(
  seed: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}
) {
  const mod = await import('./team-chat-worker-autonomy')
  const bridge = fakeBridge(seed)
  const worker = mod.createAutonomyWorker({
    bridge,
    log: noopLog,
    notify: noopNotify,
    cliRun: noopCliRun,
    ...overrides
  })
  return { mod, bridge, worker }
}

describe('HOI-59 SF-3 builtin autonomy — kv claim 2-host guard', () => {
  it('claimSpawn: plugin host + builtin host đua cùng ticket → đúng 1 host thắng', async () => {
    await seedRoom('orca')
    const plugin = await makePluginHostKv()
    const { worker } = await makeWorker()
    const ticket = { id: 7, identifier: 'HOI-7', updated_at: 12345 }
    const a = await plugin.kvClaim('team.chat.autonomy.cron.spawn.orca.7:12345')
    const b = await worker.kv.claimSpawn('orca', ticket)
    expect(a !== b).toBe(true)
    const rows = await dbAll('SELECT key FROM kv WHERE key LIKE ?', [
      'team.chat.autonomy.cron.spawn.%'
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].key).toBe('team.chat.autonomy.cron.spawn.orca.7:12345')
  })

  it("in-flight 25': host A markInFlight tươi → host B cronTick spawn bị chặn (busy in-flight)", async () => {
    await seedRoom('orca')
    await insertTicketRow('orca', 8, 'HOI-8')
    const plugin = await makePluginHostKv()
    await plugin.kvSet('team.chat.autonomy.cron.inflight.orca', Date.now())
    const decideSpawn = () => ({
      action: 'spawn',
      ticket: { id: 8, identifier: 'HOI-8', updated_at: 999 }
    })
    let spawnCalls = 0
    const { worker } = await makeWorker(
      {},
      {
        decideTick: decideSpawn,
        runCaptain: async () => {
          spawnCalls++
        }
      }
    )
    const out = await worker.autonomyCronLoop.cronTick('orca', { force: true })
    expect(out.action).toBe('busy')
    expect((out as { reason?: string }).reason).toBe('in-flight')
    expect(spawnCalls).toBe(0)
  })

  it("in-flight quá hạn 25' → builtin được phép spawn (guard hết hạn)", async () => {
    await seedRoom('orca')
    await insertTicketRow('orca', 9, 'HOI-9')
    const plugin = await makePluginHostKv()
    await plugin.kvSet('team.chat.autonomy.cron.inflight.orca', Date.now() - 26 * 60_000)
    let spawnCalls = 0
    const { worker } = await makeWorker(
      {},
      {
        decideTick: () => ({
          action: 'spawn',
          ticket: { id: 9, identifier: 'HOI-9', updated_at: 999 }
        }),
        runCaptain: async () => {
          spawnCalls++
        }
      }
    )
    const out = await worker.autonomyCronLoop.cronTick('orca', { force: true })
    expect(out.action).toBe('spawn')
    expect(spawnCalls).toBe(1)
    const rows = await dbAll('SELECT key FROM kv WHERE key = ?', [
      'team.chat.autonomy.cron.inflight.orca'
    ])
    expect(rows).toHaveLength(1)
  })

  it("respawn bucket 15': host A claim captain.respawn.claim.<room>.<bucket> trước → builtin thua", async () => {
    await seedRoom('orca')
    const plugin = await makePluginHostKv()
    const bucket = `b${Math.floor((Date.now() / 15) * 60_000)}`
    const won = await plugin.kvClaim(`captain.respawn.claim.orca.${bucket}`)
    expect(won).toBe(true)
    const builtinWon = await workerKvClaimBucket('orca', bucket)
    expect(builtinWon).toBe(false)
  })

  async function workerKvClaimBucket(room: string, bucket: string): Promise<boolean> {
    const { worker } = await makeWorker()
    return worker.kv.claim(`captain.respawn.claim.${room}.${bucket}`)
  }
})

describe('HOI-59 SF-3 builtin autonomy — cron + watchdog + wake slot', () => {
  it('cron spawn happy path từ builtin: claim + in-flight + runCaptain đúng 1 lần; tick kế không spawn lại', async () => {
    await seedRoom('cron1')
    await insertTicketRow('cron1', 11, 'HOI-11')
    setBuiltinAutonomySettings('cron1', {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s1'] }
    } as never)
    const bridge = fakeBridge({})
    const spawnCalls: { room: string; id: number }[] = []
    const mod = await import('./team-chat-worker-autonomy')
    const worker = mod.createAutonomyWorker({
      bridge,
      log: noopLog,
      notify: noopNotify,
      cliRun: noopCliRun,
      decideTick: () => ({
        action: 'spawn',
        ticket: { id: 11, identifier: 'HOI-11', updated_at: 555 }
      }),
      runCaptain: async (room, ticket) => {
        spawnCalls.push({ room, id: ticket.id as number })
      }
    })
    const out1 = await worker.autonomyCronLoop.cronTick('cron1', { force: true })
    expect(out1.action).toBe('spawn')
    expect(spawnCalls).toHaveLength(1)
    const out2 = await worker.autonomyCronLoop.cronTick('cron1', { force: true })
    expect(out2.action).toBe('busy')
    expect(spawnCalls).toHaveLength(1)
    const rows = await dbAll('SELECT key FROM kv WHERE key LIKE ? ORDER BY key', [
      'team.chat.autonomy.cron.%'
    ])
    const keys = rows.map((r) => r.key as string)
    expect(keys).toContain('team.chat.autonomy.cron.spawn.cron1.11:555')
    expect(keys).toContain('team.chat.autonomy.cron.inflight.cron1')
  })

  it('watchdog tick từ builtin: captain pane chết + room còn ticket → post ⚠️ vào DB + không double-warn trong bucket', async () => {
    await seedRoom('orca')
    await insertTicketRow('orca', 12, 'HOI-12', 'building')
    // hired captain, pane chết (livePanes rỗng), tin cuối > 45'
    const teamDb = await import('./lib/team-db.mjs')
    teamDb.withTeamDb((db) => {
      db.prepare(
        "INSERT INTO workers (pane, name, room, worktree, dispatch, hired_at, ended_at) VALUES ('term_cap1', 'captain', 'orca', '/tmp/wt', '', ?, NULL)"
      ).run(Date.now() - 60 * 60_000)
      db.prepare(
        "INSERT INTO messages (room, sender, role, payload, ts) VALUES ('orca', 'captain', 'captain', '{}', ?)"
      ).run(Date.now() - 60 * 60_000)
    })
    const { worker } = await makeWorker()
    const out = await worker.watchdog.checkTick('orca')
    expect(out.warned).toBeGreaterThan(0)
    const msgs = await dbAll(
      "SELECT sender, role, payload FROM messages WHERE room = 'orca' AND payload LIKE '%⚠️%'"
    )
    expect(msgs.length).toBeGreaterThan(0)
    // tick kế cùng bucket → không warn lần 2 (claim kv 15')
    const out2 = await worker.watchdog.checkTick('orca')
    expect(out2.warned ?? 0).toBe(0)
  })

  it('wake slot: action=wake builtin consume + clear slot', async () => {
    await seedRoom('orca')
    const { worker: w2, bridge: b2 } = await makeWorker({
      'team.chat.captainCmd': { at: 1002, action: 'wake', room: 'orca' }
    })
    await w2.consumeWakeSlot()
    const cleared = b2.store.get('team.chat.captainCmd')
    expect(cleared === null || cleared === undefined).toBe(true)
  })
})

// Bug 18/11 — CEO bấm 🤝 Adopt trên card captain "chưa có online" không có gì
// xảy ra: consumeWakeSlot bỏ qua adopt/release ("plugin xử lý") nhưng plugin
// tick đã chết từ SF-3 → slot kẹt. Builtin xử lý HẾT các action (plugin
// main.mjs:1447-1497 parity).
describe('captainCmd adopt/release — builtin consume (plugin parity)', () => {
  const termList = (panes: string[]) =>
    JSON.stringify({ result: { terminals: panes.map((h) => ({ handle: h })) } })

  it('captainCmd action=adopt → workers row captain + slot cleared + tin ACK trong room', async () => {
    await seedRoom('orca', '/tmp/wt-ad')
    const cliCalls: string[][] = []
    const { worker: w, bridge: b } = await makeWorker(
      {
        'team.chat.captainCmd': { at: 2001, action: 'adopt', room: 'orca', pane: 'term_adopt1' }
      },
      {
        cliRun: async (args: string[]) => {
          cliCalls.push(args)
          return termList(['term_adopt1'])
        }
      }
    )
    await w.consumeWakeSlot()
    const cleared = b.store.get('team.chat.captainCmd')
    expect(cleared === null || cleared === undefined).toBe(true)
    const rows = await dbAll(
      "SELECT pane, room, worktree FROM workers WHERE name = 'captain' AND room = 'orca' AND ended_at IS NULL"
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].pane).toBe('term_adopt1')
    expect(rows[0].worktree).toBe('/tmp/wt-ad')
    const ack = await dbAll(
      "SELECT payload FROM messages WHERE room = 'orca' AND payload LIKE '%Captain mới%'"
    )
    expect(ack.length).toBeGreaterThan(0)
    // plugin bug 3/11 parity — brief vai captain phải được gửi vào terminal
    const brief = cliCalls.find((a) => a[0] === 'terminal' && a[1] === 'send')
    expect(brief).toBeTruthy()
  })

  it('pane chết → tin ⚠ không adopt được (không row, slot vẫn clear)', async () => {
    await seedRoom('orcad')
    const { worker: w, bridge: b } = await makeWorker(
      {
        'team.chat.captainCmd': { at: 2002, action: 'adopt', room: 'orcad', pane: 'term_dead9' }
      },
      { cliRun: async () => termList(['term_other']) }
    )
    await w.consumeWakeSlot()
    const rows = await dbAll(
      "SELECT pane FROM workers WHERE name = 'captain' AND room = 'orcad' AND ended_at IS NULL"
    )
    expect(rows).toHaveLength(0)
    const warn = await dbAll(
      "SELECT payload FROM messages WHERE room = 'orcad' AND payload LIKE '%⚠%'"
    )
    expect(warn.length).toBeGreaterThan(0)
    const cleared = b.store.get('team.chat.captainCmd')
    expect(cleared === null || cleared === undefined).toBe(true)
  })

  it('release → row captain của room end hết + tin 🔓 + slot clear', async () => {
    await seedRoom('orca')
    const teamDb = await import('./lib/team-db.mjs')
    teamDb.withTeamDb((db) => {
      db.prepare(
        "INSERT INTO workers (pane, name, room, worktree, hired_at, ended_at) VALUES ('term_cap9', 'captain', 'orca', '/tmp/wt', ?, NULL)"
      ).run(Date.now())
    })
    const { worker: w, bridge: b } = await makeWorker({
      'team.chat.captainCmd': { at: 2003, action: 'release', room: 'orca' }
    })
    await w.consumeWakeSlot()
    const rows = await dbAll(
      "SELECT ended_at FROM workers WHERE name = 'captain' AND room = 'orca'"
    )
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) {
      expect(r.ended_at).not.toBeNull()
    }
    const ack = await dbAll(
      "SELECT payload FROM messages WHERE room = 'orca' AND payload LIKE '%Released Captain%'"
    )
    expect(ack.length).toBeGreaterThan(0)
    const cleared = b.store.get('team.chat.captainCmd')
    expect(cleared === null || cleared === undefined).toBe(true)
  })

  it('list fail 1 lần không cache set rỗng — adopt lại trong 20s vẫn thành công', async () => {
    await seedRoom('orca', '/tmp/wt-live')
    let calls = 0
    const { worker: w, bridge: b } = await makeWorker(
      {},
      {
        cliRun: async (args: string[]) => {
          if (args[0] !== 'terminal') {
            return ''
          }
          calls++
          // lần 1 CLI fail (out rỗng như cliRun default nuốt lỗi), lần 2 list thật
          return calls === 1 ? '' : termList(['term_live7'])
        }
      }
    )
    // lượt 1: list fail → tin ⚠, không row
    await b.set('team.chat.captainCmd', {
      at: 2004,
      action: 'adopt',
      room: 'orca',
      pane: 'term_live7'
    })
    await w.consumeWakeSlot()
    // lượt 2 trong 20s: bản cũ cache set rỗng → vẫn từ chối sai lý do
    // bản mới: fail không cache → call list lại → row + ACK đầy đủ
    await b.set('team.chat.captainCmd', {
      at: 2005,
      action: 'adopt',
      room: 'orca',
      pane: 'term_live7'
    })
    await w.consumeWakeSlot()
    expect(calls).toBeGreaterThanOrEqual(2)
    const rows = await dbAll(
      "SELECT pane FROM workers WHERE name = 'captain' AND room = 'orca' AND ended_at IS NULL"
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].pane).toBe('term_live7')
    const ack = await dbAll(
      "SELECT payload FROM messages WHERE room = 'orca' AND payload LIKE '%Captain mới%'"
    )
    expect(ack.length).toBeGreaterThan(0)
  })

  it('runTick tổng: room có settings enabled → poll/cron/watchdog/respawn đều được gọi 1 vòng, lỗi 1 room không giết room khác', async () => {
    await seedRoom('orca')
    await seedRoom('beta')
    await insertTicketRow('beta', 13, 'HOI-13')
    setBuiltinAutonomySettings('beta', {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s1'] }
    } as never)
    const bridge = fakeBridge({})
    const called: string[] = []
    const mod = await import('./team-chat-worker-autonomy')
    const worker = mod.createAutonomyWorker({
      bridge,
      log: noopLog,
      notify: noopNotify,
      cliRun: noopCliRun,
      decideTick: () => ({ action: 'idle', emptyCount: 1 }),
      fetchIssues: async () => {
        called.push('poll')
        return []
      }
    })
    await worker.runTick()
    expect(called.length).toBeGreaterThan(0)
  })
})

describe('HOI-20 seam pollNow — slot IPC ép poll thật (force)', () => {
  it('slot pollNow at mới → consumePollNowSlot true + clear slot; at cũ/lặp → false', async () => {
    const { worker: w1, bridge: b1 } = await makeWorker({
      'team.chat.autonomy.pollNow': { at: 5555, room: 'orca' }
    })
    const w1Cast = w1 as { consumePollNowSlot: () => Promise<boolean> }
    await expect(w1Cast.consumePollNowSlot()).resolves.toBe(true)
    const cleared = b1.store.get('team.chat.autonomy.pollNow')
    expect(cleared === null || cleared === undefined).toBe(true)
    // cùng at lần 2 → đã tiêu, không force lại
    b1.store.set('team.chat.autonomy.pollNow', { value: { at: 5555, room: 'orca' } })
    await expect(w1Cast.consumePollNowSlot()).resolves.toBe(false)
  })

  it('runTick có slot pollNow mới → pollTick nhận signals.force=true', async () => {
    await seedRoom('orca')
    const bridge = fakeBridge({
      'team.chat.autonomy.orca': {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s1'] }
      },
      'team.chat.autonomy.pollNow': { at: 7777, room: 'orca' }
    })
    const mod = await import('./team-chat-worker-autonomy')
    const worker = mod.createAutonomyWorker({
      bridge,
      log: noopLog,
      notify: noopNotify,
      cliRun: noopCliRun
    })
    const seen: unknown[] = []
    const poll = worker.autonomyPoll as { pollTick: (...args: unknown[]) => Promise<unknown> }
    const origPoll = poll.pollTick.bind(poll)
    poll.pollTick = async (...args: unknown[]) => {
      seen.push(args[1])
      return origPoll(...args)
    }
    await worker.runTick()
    expect(seen.length).toBeGreaterThan(0)
    expect((seen[0] as { force?: boolean }).force).toBe(true)
  })

  it('runTick không có slot pollNow → signals.force không true', async () => {
    await seedRoom('beta')
    const bridge = fakeBridge({
      'team.chat.autonomy.beta': {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s1'] }
      }
    })
    const mod = await import('./team-chat-worker-autonomy')
    const worker = mod.createAutonomyWorker({
      bridge,
      log: noopLog,
      notify: noopNotify,
      cliRun: noopCliRun
    })
    const seen: unknown[] = []
    const poll = worker.autonomyPoll as { pollTick: (...args: unknown[]) => Promise<unknown> }
    const origPoll = poll.pollTick.bind(poll)
    poll.pollTick = async (...args: unknown[]) => {
      seen.push(args[1])
      return origPoll(...args)
    }
    await worker.runTick()
    expect((seen[0] as { force?: boolean } | undefined)?.force).not.toBe(true)
  })
})

// Spam '🛑 settings tắt' 18/11 — dedupe bền phải sống qua kv SQL thật:
// cronKvSet String() hoá object → wiring phải JSON round-trip, không thì
// readAnnounce luôn null → post 🛑 mỗi tick (đo DB 18/11: 268 tin/13 room,
// gap 420s = cronIntervalMs).
describe('spam 🛑 off — dedupe bền qua kv builtin host', () => {
  it('cronTick off 2 lần (force) → đúng 1 tin 🛑 + kv announced JSON đọc ngược được', async () => {
    await seedRoom('offroom')
    const mod = await import('./team-chat-worker-autonomy')
    const worker = mod.createAutonomyWorker({
      bridge: fakeBridge(),
      log: noopLog,
      notify: noopNotify,
      cliRun: noopCliRun,
      decideTick: () => ({ action: 'off' })
    })
    const out1 = await worker.autonomyCronLoop.cronTick('offroom', { force: true })
    const out2 = await worker.autonomyCronLoop.cronTick('offroom', { force: true })
    expect(out1.action).toBe('off')
    expect(out2.action).toBe('off')
    const posted = await dbAll(
      "SELECT payload FROM messages WHERE room = 'offroom' AND payload LIKE '%settings tắt%'"
    )
    expect(posted).toHaveLength(1)
    const raw = await dbAll('SELECT value FROM kv WHERE key = ?', [
      'team.chat.autonomy.cron.announced.offroom'
    ])
    expect(raw).toHaveLength(1)
    expect(JSON.parse(String(raw[0].value))).toMatchObject({ kind: 'off' })
  })
})

// Bug 18/11 — 2 store settings lệch: panel đọc builtin store
// `teamChat.builtin.autonomy.<room>` (SF-4) nhưng engine worker đọc plugin
// storage `team.chat.autonomy.<room>` qua hostShim → panel unchecked mà
// autonomy vẫn chạy. Về 1 store duy nhất: engine đọc builtin store + migrate
// plugin→builtin 1 lần lúc worker start.
describe('1 store settings — engine builtin đọc builtin store + migrate 1 lần', () => {
  async function builtinKv(key: string): Promise<unknown> {
    const teamDb = await import('./lib/team-db.mjs')
    let v: unknown = null
    teamDb.withTeamDb((db: TestDb) => {
      const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
      if (row) {
        try {
          v = JSON.parse(String(row.value))
        } catch {
          v = null
        }
      }
    })
    return v
  }

  async function clearMigrateFlag(): Promise<void> {
    const teamDb = await import('./lib/team-db.mjs')
    teamDb.withTeamDb((db: TestDb) => {
      db.prepare('DELETE FROM kv WHERE key = ?').run('team.chat.autonomy.migrated')
    })
  }

  it('(a) engine đọc builtin store: seed builtin enabled → pollTick fetch thật (plugin storage rỗng)', async () => {
    await seedRoom('bstore')
    setBuiltinAutonomySettings('bstore', {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-b', stateIds: ['s1'] }
    } as never)
    let fetched = 0
    const { worker } = await makeWorker(
      {},
      {
        fetchIssues: async () => {
          fetched++
          return []
        }
      }
    )
    await worker.autonomyPoll.pollTick(new Set(['bstore']), { force: true })
    expect(fetched).toBe(1)
  })

  it('(c) enabled=false trong builtin store → poll skip room (dù plugin storage vẫn enabled=true)', async () => {
    await seedRoom('boff')
    setBuiltinAutonomySettings('boff', {
      enabled: false,
      taskSource: { kind: 'linear', projectId: 'proj-b', stateIds: ['s1'] }
    } as never)
    let fetched = 0
    const { worker } = await makeWorker(
      {
        'team.chat.autonomy.boff': {
          enabled: true,
          taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s1'] }
        }
      },
      {
        fetchIssues: async () => {
          fetched++
          return []
        }
      }
    )
    await worker.autonomyPoll.pollTick(new Set(['boff']), { force: true })
    expect(fetched).toBe(0)
  })

  it('(b) migrate plugin→builtin 1 lần: copy đúng settings CEO; flag kv chặn re-run', async () => {
    await clearMigrateFlag()
    await seedRoom('orcamig')
    const pluginSettings = {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-orca', stateIds: ['s1', 's2'] },
      maxConcurrent: 3
    }
    const store = new Map([['team.chat.autonomy.orcamig', pluginSettings]])
    const host = {
      call: async (method: string, params: unknown) => {
        expect(method).toBe('storage.get')
        const { key } = params as { key: string }
        return store.has(key) ? { value: store.get(key) } : { value: null }
      }
    }
    const copied = await migratePluginAutonomyToBuiltin(host)
    expect(copied).toBe(1)
    expect(await builtinKv(builtinAutonomyKey('orcamig'))).toMatchObject({
      enabled: true,
      maxConcurrent: 3,
      taskSource: { projectId: 'proj-orca', stateIds: ['s1', 's2'] }
    })
    // re-run: flag đã đặt → không copy lại dù plugin đổi
    store.set('team.chat.autonomy.orcamig', {
      enabled: false,
      taskSource: { kind: 'linear', projectId: '', stateIds: [] },
      maxConcurrent: 6
    })
    expect(await migratePluginAutonomyToBuiltin(host)).toBe(0)
    expect(await builtinKv(builtinAutonomyKey('orcamig'))).toMatchObject({ enabled: true })
    expect(await builtinKv('team.chat.autonomy.migrated')).not.toBeNull()
  })

  it('worker start tự migrate: createAutonomyWorker copy plugin storage sang builtin store', async () => {
    await clearMigrateFlag()
    await seedRoom('migauto')
    const bridge = fakeBridge({
      'team.chat.autonomy.migauto': {
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'p', stateIds: ['x'] }
      }
    })
    const mod = await import('./team-chat-worker-autonomy')
    mod.createAutonomyWorker({
      bridge,
      log: noopLog,
      notify: noopNotify,
      cliRun: noopCliRun
    })
    await vi.waitFor(async () => {
      expect(await builtinKv(builtinAutonomyKey('migauto'))).not.toBeNull()
    })
  })
})
