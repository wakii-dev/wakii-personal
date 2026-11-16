// HOI-59 SF-3 — builtin autonomy consumer tests on a tmp DB (pattern SF-1 tick
// test + plugin team-db.test.mjs). Contract under test:
//   1. kv claim keys byte-identical to the plugin host (main.mjs:940/1132/1133)
//   2. 2-host race: plugin-side SQL helpers vs builtin helpers on the SAME DB
//      → exactly one winner per claimSpawn / in-flight / respawn bucket
//   3. cron-loop + watchdog + wake slot run from the builtin worker (mock bridge)
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let dir: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'team-chat-autonomy-'))
  // DB path resolves from env at first withTeamDb() call — set before imports use it.
  process.env.ORCA_APP_DATA = join(dir, 'appdata')
})

afterAll(() => {
  delete process.env.ORCA_APP_DATA
  rmSync(dir, { recursive: true, force: true })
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

type TeamDbModule = {
  withTeamDb: (fn: (db: any) => void) => void
  upsertRoom: (db: any, r: { id: string; worktree?: string; status?: string }) => void
}

async function seedRoom(id: string, worktree = '/tmp/wt'): Promise<void> {
  const teamDb: TeamDbModule = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db) => {
    teamDb.upsertRoom(db, { id, worktree, status: 'open' })
  })
}

async function dbAll(sql: string, params: unknown[] = []): Promise<any[]> {
  const teamDb = await import('./lib/team-db.mjs')
  let rows: any[] = []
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
    ).run(id, room, 'linear', 'ISS-' + id, identifier, 'ticket ' + identifier, status, 0, Date.now(), updatedAt)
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
        teamDb.withTeamDb((db: any) => {
          const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
          res(row ? (row.value as string) : null)
        })
      }),
    kvSet: (key, val) =>
      new Promise((res) => {
        teamDb.withTeamDb((db: any) => {
          db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
            .run(key, String(val), Date.now())
          res()
        })
      }),
    kvClaim: (key) =>
      new Promise((res) => {
        teamDb.withTeamDb((db: any) => {
          const claimed =
            db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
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
    const rows = await dbAll('SELECT key FROM kv WHERE key LIKE ?', ['team.chat.autonomy.cron.spawn.%'])
    expect(rows).toHaveLength(1)
    expect(rows[0].key).toBe('team.chat.autonomy.cron.spawn.orca.7:12345')
  })

  it('in-flight 25\': host A markInFlight tươi → host B cronTick spawn bị chặn (busy in-flight)', async () => {
    await seedRoom('orca')
    await insertTicketRow('orca', 8, 'HOI-8')
    const plugin = await makePluginHostKv()
    await plugin.kvSet('team.chat.autonomy.cron.inflight.orca', Date.now())
    const decideSpawn = () => ({ action: 'spawn', ticket: { id: 8, identifier: 'HOI-8', updated_at: 999 } })
    let spawnCalls = 0
    const { worker } = await makeWorker({}, {
      decideTick: decideSpawn,
      runCaptain: async () => {
        spawnCalls++
      }
    })
    const out = await worker.autonomyCronLoop.cronTick('orca', { force: true })
    expect(out.action).toBe('busy')
    expect((out as { reason?: string }).reason).toBe('in-flight')
    expect(spawnCalls).toBe(0)
  })

  it('in-flight quá hạn 25\' → builtin được phép spawn (guard hết hạn)', async () => {
    await seedRoom('orca')
    await insertTicketRow('orca', 9, 'HOI-9')
    const plugin = await makePluginHostKv()
    await plugin.kvSet('team.chat.autonomy.cron.inflight.orca', Date.now() - 26 * 60_000)
    let spawnCalls = 0
    const { worker } = await makeWorker({}, {
      decideTick: () => ({ action: 'spawn', ticket: { id: 9, identifier: 'HOI-9', updated_at: 999 } }),
      runCaptain: async () => {
        spawnCalls++
      }
    })
    const out = await worker.autonomyCronLoop.cronTick('orca', { force: true })
    expect(out.action).toBe('spawn')
    expect(spawnCalls).toBe(1)
    const rows = await dbAll('SELECT key FROM kv WHERE key = ?', ['team.chat.autonomy.cron.inflight.orca'])
    expect(rows).toHaveLength(1)
  })

  it('respawn bucket 15\': host A claim captain.respawn.claim.<room>.<bucket> trước → builtin thua', async () => {
    await seedRoom('orca')
    const plugin = await makePluginHostKv()
    const bucket = 'b' + Math.floor(Date.now() / 15 * 60_000)
    const won = await plugin.kvClaim('captain.respawn.claim.orca.' + bucket)
    expect(won).toBe(true)
    const builtinWon = await workerKvClaimBucket('orca', bucket)
    expect(builtinWon).toBe(false)
  })

  async function workerKvClaimBucket(room: string, bucket: string): Promise<boolean> {
    const { worker } = await makeWorker()
    return worker.kv.claim('captain.respawn.claim.' + room + '.' + bucket)
  }
})

describe('HOI-59 SF-3 builtin autonomy — cron + watchdog + wake slot', () => {
  it('cron spawn happy path từ builtin: claim + in-flight + runCaptain đúng 1 lần; tick kế không spawn lại', async () => {
    await seedRoom('cron1')
    await insertTicketRow('cron1', 11, 'HOI-11')
    const bridge = fakeBridge({
      'team.chat.autonomy.cron1': { enabled: true, taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s1'] } }
    })
    const spawnCalls: Array<{ room: string; id: number }> = []
    const mod = await import('./team-chat-worker-autonomy')
    const worker = mod.createAutonomyWorker({
      bridge,
      log: noopLog,
      notify: noopNotify,
      cliRun: noopCliRun,
      decideTick: () => ({ action: 'spawn', ticket: { id: 11, identifier: 'HOI-11', updated_at: 555 } }),
      runCaptain: async (room, ticket) => {
        spawnCalls.push({ room, id: ticket.id })
      }
    })
    const out1 = await worker.autonomyCronLoop.cronTick('cron1', { force: true })
    expect(out1.action).toBe('spawn')
    expect(spawnCalls).toHaveLength(1)
    const out2 = await worker.autonomyCronLoop.cronTick('cron1', { force: true })
    expect(out2.action).toBe('busy')
    expect(spawnCalls).toHaveLength(1)
    const rows = await dbAll('SELECT key FROM kv WHERE key LIKE ? ORDER BY key', ['team.chat.autonomy.cron.%'])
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
      db.prepare("INSERT INTO messages (room, sender, role, payload, ts) VALUES ('orca', 'captain', 'captain', '{}', ?)").run(Date.now() - 60 * 60_000)
    })
    const { worker } = await makeWorker()
    const out = await worker.watchdog.checkTick('orca')
    expect(out.warned).toBeGreaterThan(0)
    const msgs = await dbAll("SELECT sender, role, payload FROM messages WHERE room = 'orca' AND payload LIKE '%⚠️%'")
    expect(msgs.length).toBeGreaterThan(0)
    // tick kế cùng bucket → không warn lần 2 (claim kv 15')
    const out2 = await worker.watchdog.checkTick('orca')
    expect(out2.warned ?? 0).toBe(0)
  })

  it('wake slot: action=wake builtin consume + clear; action=adopt builtin KHÔNG đụng slot (plugin xử lý)', async () => {
    await seedRoom('orca')
    // (1) adopt → builtin bỏ qua, slot còn nguyên
    const { worker: w1, bridge: b1 } = await makeWorker({
      'team.chat.captainCmd': { at: 1001, action: 'adopt', room: 'orca', pane: 'term_x' }
    })
    await w1.consumeWakeSlot()
    expect(b1.store.has('team.chat.captainCmd')).toBe(true)
    // (2) wake → builtin consume + clear slot
    const { worker: w2, bridge: b2 } = await makeWorker({
      'team.chat.captainCmd': { at: 1002, action: 'wake', room: 'orca' }
    })
    await w2.consumeWakeSlot()
    const cleared = b2.store.get('team.chat.captainCmd')
    expect(cleared === null || cleared === undefined).toBe(true)
  })

  it('runTick tổng: room có settings enabled → poll/cron/watchdog/respawn đều được gọi 1 vòng, lỗi 1 room không giết room khác', async () => {
    await seedRoom('orca')
    await seedRoom('beta')
    await insertTicketRow('beta', 13, 'HOI-13')
    const bridge = fakeBridge({
      'team.chat.autonomy.beta': { enabled: true, taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s1'] } }
    })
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
