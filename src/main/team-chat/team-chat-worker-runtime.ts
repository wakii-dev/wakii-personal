// HOI-59 SF-3 — runtime context for the builtin autonomy worker: logging/CLI
// seams, plugin host shim, cron kv helpers (SQL VERBATIM from plugin
// main.mjs:831-860, 2-host guard), registry seams (livePanes/captainEntries/
// resolveRoomWorktree), autonomy-sets persist + wake. Split from
// team-chat-worker-autonomy.ts (max-lines) — move only, no behavior change.
import { execFile as execFileCb } from 'node:child_process'
import {
  withTeamDb,
  withTeamDbVal,
  loadRoomsDb,
  loadWorkersDb,
  listActiveTickets
} from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { readBuiltinAutonomySettings } from './builtin-autonomy-settings'
import { loadAutonomySets, saveAutonomySets, freshWakeRooms } from './lib/autonomy-persist.mjs'
import { createWake } from './lib/wake.mjs'
import { maybePostSessionReport, buildSessionReport } from './lib/session-report.mjs'
import type {
  AutonomyCliRun,
  AutonomyWorkerDeps,
  TeamDbRow,
  TeamDb
} from './team-chat-worker-autonomy-shared'

const TICK_PUBLISH_LOG_PREFIX = '[team-chat-builtin] '

export function createWorkerRuntime(deps: AutonomyWorkerDeps) {
  const log = deps.log || ((m: string) => console.log(TICK_PUBLISH_LOG_PREFIX + m))
  const notify = deps.notify || (async () => undefined)
  const cliRun: AutonomyCliRun =
    deps.cliRun ||
    ((args, timeoutMs = 15000) =>
      new Promise((res) => {
        execFileCb(orcaBin(), args, { timeout: timeoutMs, env: orcaCliEnv() }, (e, o) =>
          res(e ? '' : o || '')
        )
      }))
  const execCli = (args: string[], timeoutMs = 15000): Promise<string> =>
    new Promise((res) => {
      execFileCb(orcaBin(), args, { timeout: timeoutMs, env: orcaCliEnv() }, (e, o) =>
        res(e ? '' : o || '')
      )
    })

  // ── host shim: the plugin's `orca.host.call('storage.get'|'storage.set'|'storage.keys'|'notifications.show'|'agent.launchFloating')` ──
  const hostShim = {
    call: async (method: string, rawParams?: unknown) => {
      const params = (rawParams ?? {}) as Record<string, unknown>
      if (method === 'storage.get') {
        return deps.bridge.get(String(params.key))
      }
      if (method === 'storage.set') {
        return deps.bridge.set(String(params.key), params.value)
      }
      if (method === 'storage.keys') {
        return deps.bridge.keys()
      }
      if (method === 'notifications.show') {
        return notify({ title: String(params.title ?? ''), body: String(params.body ?? '') })
      }
      // agent.launchFloating (floating captain wake path) needs the app main
      // process — not reachable from the worker thread. Declared trade-off
      // (SF-3): rooms without a worktree lose the floating wake path; the
      // error surfaces in wake's own try/catch as a logged failure.
      throw new Error(`builtin host shim không hỗ trợ: ${method}`)
    }
  }
  const orcaShim = { log, host: hostShim }

  // ── cron kv helpers — SQL VERBATIM from plugin main.mjs:831-860 (2-host guard) ──
  const cronKvGet = (key: string): Promise<string | null> =>
    new Promise((res) => {
      withTeamDb((db: TeamDb) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
        res(row ? (row.value as string) : null)
      })
    })
  const cronKvSet = (key: string, val: unknown): Promise<void> =>
    new Promise((res) => {
      withTeamDb((db: TeamDb) => {
        db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
          key,
          String(val),
          Date.now()
        )
        res()
      })
    })
  const cronKvDel = (key: string): Promise<void> =>
    new Promise((res) => {
      withTeamDb((db: TeamDb) => {
        db.prepare('DELETE FROM kv WHERE key = ?').run(key)
        res()
      })
    })
  const cronKvClaim = (key: string): Promise<boolean> =>
    new Promise((res) => {
      withTeamDb((db: TeamDb) => {
        res(
          db
            .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
            .run(key, '1', Date.now()).changes > 0
        )
      })
    })
  const cronInFlightRead = async (room: string) => {
    const at = Number(await cronKvGet(`team.chat.autonomy.cron.inflight.${room}`))
    return Number.isFinite(at) && at > 0 ? { at } : null
  }
  const cronInFlightClear = (room: string) => cronKvDel(`team.chat.autonomy.cron.inflight.${room}`)
  // syncLinearTicketState claims synchronously (plugin parity: kvClaim(key, ts)
  // trả boolean) — withTeamDb là sync nên claim không cần wrapper async.
  const cronKvClaimSync = (key: string): boolean =>
    withTeamDbVal((db: TeamDb) => {
      return (
        db
          .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
          .run(key, String(Date.now()), Date.now()).changes > 0
      )
    }, false)

  const roomWorktreeOf = (room: string): Promise<string> =>
    new Promise((res) => {
      withTeamDb((db: TeamDb) => {
        const r = db.prepare('SELECT worktree FROM rooms WHERE id = ?').get(room)
        res(String((r && r.worktree) || ''))
      })
    })

  // ── registry seams (registry.mjs livePanes/captainEntries/resolveRoomWorktree, publishing stripped) ──
  let aliveCache: { at: number; panes: Set<string> } = { at: 0, panes: new Set() }
  const livePanes = async (): Promise<Set<string>> => {
    if (Date.now() - aliveCache.at < 20000) {
      return aliveCache.panes
    }
    let panes = new Set<string>()
    try {
      const out = await cliRun(['terminal', 'list', '--json'])
      if (out) {
        for (const t of JSON.parse(out).result.terminals) {
          panes.add(t.handle)
        }
      }
    } catch {
      /* list fail → rỗng để wake */
    }
    aliveCache = { at: Date.now(), panes }
    return panes
  }
  const invalidateAliveCache = () => {
    aliveCache = { at: 0, panes: new Set() }
  }
  const captainEntries = async () => {
    try {
      let reg: Record<string, TeamDbRow> = {}
      withTeamDb((db: TeamDb) => {
        reg = loadWorkersDb(db)
      })
      return Object.entries(reg)
        .filter(([, e]) => e && e.name === 'captain')
        .map(([pane, e]) => ({ pane, room: e.room || null, worktree: e.worktree || '' }))
    } catch {
      return []
    }
  }
  const resolveRoomWorktree = async (room: string): Promise<string> => {
    try {
      let rooms: Record<string, TeamDbRow> = {}
      withTeamDb((db: TeamDb) => {
        rooms = loadRoomsDb(db)
      })
      const meta = (rooms[room] && rooms[room].worktree) as string | undefined
      if (meta) {
        return meta
      }
    } catch {
      /* DB chưa có */
    }
    try {
      let reg: Record<string, TeamDbRow> = {}
      withTeamDb((db: TeamDb) => {
        reg = loadWorkersDb(db)
      })
      const wt = Object.values(reg).find(
        (e: TeamDbRow) => e && e.room === room && e.worktree && e.name !== 'captain'
      )?.worktree as string | undefined
      if (wt) {
        return wt
      }
    } catch {
      /* registration chưa có */
    }
    try {
      let repo = ''
      withTeamDb((db: TeamDb) => {
        const rooms = loadRoomsDb(db)
        repo = String(rooms[room]?.repo ?? '')
      })
      const out = await cliRun(['worktree', 'list', '--json'])
      if (!out) {
        return ''
      }
      const wts = JSON.parse(out).result.worktrees.map(
        (w: { path?: string; isMainWorktree?: boolean }) => String(w.path || '').replace(/\\/g, '/')
      )
      return (
        wts.find((p: string) => repo && p.endsWith(`/${repo}`)) ||
        wts.find((p: string) => repo && p.includes(repo)) ||
        ''
      )
    } catch {
      return ''
    }
  }

  // ── autonomy sets persist (plugin main.mjs:265-266/327-331) ──
  let autonomySetsSeed: { policyPosted: string[]; wakingRooms: [string, number][] } = {
    policyPosted: [],
    wakingRooms: []
  }
  try {
    withTeamDb((db: TeamDb) => {
      autonomySetsSeed = loadAutonomySets(db)
    })
  } catch {
    /* DB chưa init → seed rỗng */
  }
  const autonomyPolicyPosted = new Set<string>(autonomySetsSeed.policyPosted)
  const persistAutonomySets = () => {
    try {
      withTeamDb((db: TeamDb) =>
        saveAutonomySets(db, {
          policyPosted: [...autonomyPolicyPosted],
          wakingRooms: [...wakingRooms]
        })
      )
    } catch {
      /* DB lỗi → in-memory giữ fallback phiên này */
    }
  }

  // ── wake (plugin main.mjs:267-311) ──
  const { wakeCaptainFor, wakingRooms } = createWake(orcaShim, {
    resolveRoomWorktree,
    invalidateAliveCache,
    readAutonomy: (room: string) => readBuiltinAutonomySettings(room),
    findCaptainPane: async (room: string) => {
      const entries = await captainEntries()
      const live = await livePanes()
      const hit = entries.find((c) => c.room === room && live.has(c.pane))
      return hit ? hit.pane : ''
    },
    announce: (room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    seedWakingRooms: freshWakeRooms(autonomySetsSeed.wakingRooms),
    onWakeChange: () => persistAutonomySets(),
    onCaptainWake: (room: string) =>
      maybePostSessionReport({
        room,
        buildReport: () => {
          let active: TeamDbRow[] = []
          let lastDone: { identifier: string; title: string } | null = null
          withTeamDb((db: TeamDb) => {
            active = listActiveTickets(db, room)
            const row = db
              .prepare(
                "SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'done' ORDER BY updated_at DESC LIMIT 1"
              )
              .get(room)
            if (row) {
              lastDone = { identifier: row.identifier as string, title: row.title as string }
            }
          })
          return buildSessionReport({ active, lastDone, room })
        },
        getReportAt: (r: string) =>
          withTeamDbVal((db: TeamDb) => {
            const row = db
              .prepare('SELECT value FROM kv WHERE key = ?')
              .get(`team.chat.session_report.${r}`)
            if (!row) {
              return 0
            }
            const n = Number(JSON.parse(String(row.value)))
            return Number.isFinite(n) ? n : 0
          }, 0),
        setReportAt: (r: string, at: number) =>
          withTeamDb((db: TeamDb) => {
            db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
              `team.chat.session_report.${r}`,
              JSON.stringify(at),
              Date.now()
            )
          }),
        announce: (r: string, text: string) =>
          appendLine({ from: 'system', role: 'system', channel: r, text }),
        log: (m: string) => log(`[session-report] ${m}`)
      })
  })
  return {
    log,
    notify,
    cliRun,
    execCli,
    hostShim,
    cronKvGet,
    cronKvSet,
    cronKvDel,
    cronKvClaim,
    cronInFlightRead,
    cronInFlightClear,
    cronKvClaimSync,
    roomWorktreeOf,
    livePanes,
    invalidateAliveCache,
    captainEntries,
    resolveRoomWorktree,
    autonomyPolicyPosted,
    persistAutonomySets,
    autonomySetsSeed,
    wakeCaptainFor,
    wakingRooms
  }
}
