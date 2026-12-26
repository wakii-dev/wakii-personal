// (tk_3e9655ac47) Bootstrap Brain Bot tests — idempotent 2-lần-seed, staffing
// atomic (room + captain seat + brief cùng tick), bot_id stamp từ ORCA_BOT_ID.
// Pattern seam fake Bots theo ceo-bot-bootstrap.test.ts.
import { setAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { bootstrapBrainBot } from './ceo-bot-bootstrap'
import {
  cleanupArgs,
  epicTicketStatus,
  escalationText,
  releaseCaptainSeat,
  workerOutcomes
} from '../../../config/team-chat-kit/kit/lib/brain-route.mjs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import type { BotController } from '../bots/bot-controller'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

const botsOnList: Bot[] = []
const created: { name: string; seed?: unknown }[] = []

function fakeBots(): Pick<BotController, 'list' | 'create'> {
  return {
    list: () => botsOnList,
    create: async (input) => {
      created.push({ name: input.name, seed: input.seed })
      const bot = {
        id: `bot-${created.length}`,
        name: input.name,
        folder: `folder-${created.length}`
      } as Bot
      botsOnList.push(bot)
      return bot
    }
  }
}

function makeDb(): DatabaseSync {
  const dir = mkdtempSync(join(tmpdir(), 'brain-seed-'))
  const db = new DatabaseSync(join(dir, 'team-chat.db'))
  db.exec(
    `CREATE TABLE rooms (id TEXT PRIMARY KEY, worktree TEXT, status TEXT, created_at INTEGER)`
  )
  db.exec(
    `CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, sender TEXT, role TEXT, kind TEXT, payload TEXT, ts INTEGER)`
  )
  db.exec(
    `CREATE TABLE workers (pane TEXT, name TEXT, room TEXT, provider TEXT, agent TEXT, worktree TEXT, task TEXT, run TEXT, dispatch TEXT, hired_at INTEGER, ended_at INTEGER, meta TEXT)`
  )
  db.exec(
    `CREATE TABLE tickets (id TEXT PRIMARY KEY, room TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued')`
  )
  return db
}

const spawned: { epicRoom: string; worktree: string; brief: string }[] = []

async function bootstrap(db: DatabaseSync, worktree: string, log?: (l: string) => void) {
  return bootstrapBrainBot(
    { bots: fakeBots(), botsRoot },
    {
      db,
      worktree,
      botStamp: 'test-stamp',
      spawnRunner: async (args) => {
        spawned.push(args)
      },
      log
    }
  )
}

const appData = mkdtempSync(join(tmpdir(), 'brain-appdata-'))
let botsRoot = ''

beforeAll(() => {
  // (tk_3e9655ac47) ORCA_APP_DATA + appData/userData → temp: không pollution
  // userData/bots trong worktree (coordinator review finding)
  process.env.ORCA_APP_DATA = appData
  setAppEnvironment({
    getPath: (name) => (name === 'appData' || name === 'userData' ? appData : name),
    getAppPath: () => appData,
    getVersion: () => 'test',
    isPackaged: () => false,
    onWillQuit: () => {},
    exit: () => {},
    getAppMetrics: () => []
  })
})

describe('bootstrapBrainBot (tk_3e9655ac47)', () => {
  beforeEach(() => {
    botsOnList.length = 0
    created.length = 0
  })

  it('seed 2 lần: lần 1 seed đầy đủ (seat + brief + stamp), lần 2 idempotent không nhân bản', async () => {
    const db = makeDb()
    const wt = mkdtempSync(join(tmpdir(), 'brain-wt-'))

    const first = await bootstrap(db, wt, () => {})
    expect(first.registry).toBe('registered')
    expect(first.botIdentity).toBe('created')
    // charter 'written' khi botsRoot tươi; 'present' nếu SOUL còn từ run trước
    expect(['written', 'present']).toContain(first.charter)
    expect(first.staffing).not.toBe('skipped')

    console.log(
      'DBG report:',
      JSON.stringify(first),
      'bots:',
      JSON.stringify(botsOnList),
      'botsRoot:',
      botsRoot
    )
    const soul = readFileSync(join(botsRoot, botsOnList[0].folder, 'SOUL.md'), 'utf8')
    expect(soul).toContain('KHÔNG có quyền bỏ fence/plan-gate')
    expect(soul).toContain('captain TRỰC (live) quá 10')

    const seat = db
      .prepare(
        "SELECT meta FROM workers WHERE name='captain' AND room='epic-brain' AND ended_at IS NULL"
      )
      .get() as { meta: string } | undefined
    expect(seat).toBeDefined()
    expect(JSON.parse(seat!.meta).bot_id).toBe('test-stamp')
    const brief1 = db
      .prepare("SELECT payload FROM messages WHERE room='epic-brain' AND sender='brain-bootstrap'")
      .all() as { payload: string }[]
    expect(brief1.length).toBe(1)

    const second = await bootstrap(db, wt, () => {})
    expect(second.registry).toBe('exists')
    expect(second.botIdentity).toBe('kept')
    expect(second.charter).toBe('skipped')
    const staffing2 = second.staffing as { captainSeat: string; brief: string }
    expect(staffing2.captainSeat).toBe('present')
    expect(staffing2.brief).toBe('skipped')

    const seats = db
      .prepare(
        "SELECT count(*) AS c FROM workers WHERE name='captain' AND room='epic-brain' AND ended_at IS NULL"
      )
      .get() as { c: number }
    expect(seats.c).toBe(1)
    expect(created.length).toBe(1)

    const briefs = db
      .prepare("SELECT payload FROM messages WHERE room='epic-brain' AND sender='brain-bootstrap'")
      .all() as { payload: string }[]
    expect(briefs.length).toBe(1)
    expect(JSON.parse(briefs[0].payload).text).toContain('[BRIEF]')
  })

  it('(tk_f451626066/V2) vòng đời đầy đủ create→staff→work→done→cleanup — không ghost', async () => {
    const db = makeDb()
    const wt = mkdtempSync(join(tmpdir(), 'brain-lc-'))
    const room = 'epic-brain'

    // CREATE + STAFF: bootstrap idempotent — captain seat + brief + worker cùng tick
    const spawnBefore = spawned.length
    const report = await bootstrap(db, wt, () => {})
    expect(report.staffing).not.toBe('skipped')
    const seat0 = db
      .prepare(`SELECT pane FROM workers WHERE name='captain' AND room=? AND ended_at IS NULL`)
      .get(room)
    expect(seat0).toBeDefined() // seat claim (room-flip guard: seed idempotent)
    expect(spawned.length).toBe(spawnBefore + 1) // worker spawn cùng tick (V1 routing)

    // WORK: worker đăng ký + báo [BLOCKED] rồi [DONE] sau mốc
    const since = Date.now() - 1000
    const insertMsg = db.prepare(
      `INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?,?,?,?,?,?)`
    )
    insertMsg.run(
      room,
      'w-worker',
      'worker',
      'text',
      JSON.stringify({ text: '[BLOCKED] thiếu access key — cần B cấp' }),
      Date.now()
    )
    db.prepare(
      `INSERT INTO workers (pane, name, room, provider, worktree, hired_at, ended_at, meta)
       VALUES ('term_worker1', 'worker', ?, 'claude', ?, ?, NULL, '{}')`
    ).run(room, wt, Date.now())

    const outcomes = workerOutcomes(db, room, since)
    expect(outcomes.map((o) => o.kind)).toEqual(['blocked'])
    const esc = escalationText({ room, ticketId: 'tk_f451626066', outcomes })
    expect(esc).toContain('[ASK] [TICKET:tk_f451626066]')
    expect(esc).toContain('#epic-brain')

    insertMsg.run(
      room,
      'w-worker',
      'worker',
      'text',
      JSON.stringify({ text: '[DONE] slice xong — MR mở' }),
      Date.now() + 1
    )
    expect(workerOutcomes(db, room, since).map((o) => o.kind)).toEqual(['blocked', 'done'])

    // DONE: epic đóng — ticket status done; cleanup CHỈ khi epic đóng
    db.prepare(`INSERT INTO tickets (id, room, status) VALUES (?,?,?)`).run(
      'tk_f451626066',
      room,
      'done'
    )
    expect(epicTicketStatus(db, room)).toBe('done')
    const argv = cleanupArgs({ worktree: wt, room })
    expect(argv).toEqual(['cleanup', '--worktree', wt, '--room', room]) // mutation qua bin fence

    // CLEANUP: team-orch cleanup --room = dọn worker pane + release captain seat
    // (cùng SQL điều kiện không-ghost như bin: chỉ khi không còn worker term_ active)
    db.prepare(`DELETE FROM workers WHERE pane='term_worker1'`).run() // bin pop registration sau close
    const released = releaseCaptainSeat(db, room)
    expect(released).toBe(true)

    // KHÔNG GHOST: room hết mọi registration active (worker + captain)
    const ghosts = db
      .prepare(`SELECT pane FROM workers WHERE room=? AND ended_at IS NULL`)
      .all(room)
    expect(ghosts).toEqual([])

    // idempotent: cleanup lần 2 không văng, không ghost mới
    expect(releaseCaptainSeat(db, room)).toBe(false)
    expect(
      db.prepare(`SELECT pane FROM workers WHERE room=? AND ended_at IS NULL`).all(room)
    ).toEqual([])
  })

  it('không db/worktree → staffing skipped (không văng)', async () => {
    const report = await bootstrapBrainBot({ bots: fakeBots(), botsRoot }, {})
    expect(report.staffing).toBe('skipped')
  })
})
