// HOI-59 SF-3 — watchdog + captain respawn section of the builtin autonomy
// worker (plugin main.mjs:712-822 / 1033-1158 parity). Split from
// team-chat-worker-autonomy.ts (max-lines) — move only, no behavior change.
import { execFile as execFileCb } from 'node:child_process'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { mergeOrchestrationWorkers, createWatchdog } from './lib/watchdog.mjs'
import { withTeamDb, withTeamDbVal } from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { createCaptainRespawnSection } from './team-chat-worker-captain-respawn-section'
import { readBuiltinAutonomySettings } from './builtin-autonomy-settings'
import type { TeamDbRow, TeamDb } from './team-chat-worker-autonomy-shared'

export type WatchdogSectionCtx = {
  log: (m: string) => void
  cliRun: (args: string[], timeoutMs?: number) => Promise<string>
  execCli: (args: string[], timeoutMs?: number) => Promise<string>
  hostShim: { call: (method: string, params?: unknown) => Promise<unknown> }
  livePanes: () => Promise<Set<string>>
  wakeCaptainFor: (room: string) => Promise<unknown>
  roomWorktreeOf: (room: string) => Promise<string>
  cronKvGet: (key: string) => Promise<string | null>
  cronKvSet: (key: string, val: unknown) => Promise<void>
  cronKvClaim: (key: string) => Promise<boolean>
}

export function createWatchdogSection(ctx: WatchdogSectionCtx) {
  const { log, execCli, livePanes, wakeCaptainFor, cronKvGet, cronKvSet } = ctx
  // ── watchdog (plugin main.mjs:712-822) ──
  const watchdog = createWatchdog({
    listWorkers: async (room: string) => {
      let out: TeamDbRow[] = []
      withTeamDb((db: TeamDb) => {
        out = db
          .prepare(
            'SELECT pane, name, dispatch, hired_at FROM workers WHERE room = ? AND ended_at IS NULL'
          )
          .all(room)
          .map((r: TeamDbRow) => ({
            pane: r.pane,
            name: r.name,
            dispatch: r.dispatch,
            hiredAt: r.hired_at
          }))
      })
      const orchOut = await execCli(['orchestration', 'worker-list', '--json'])
      let orch: TeamDbRow[] = []
      if (orchOut) {
        try {
          orch = JSON.parse(orchOut).result.workers || []
        } catch {
          /* JSON hỏng → nguồn (a) thôi */
        }
      }
      return mergeOrchestrationWorkers(out, orch)
    },
    livePanes,
    lastMessageAt: (room: string, sender: string | null, opts: { since?: number } = {}) =>
      new Promise<number>((res) => {
        withTeamDb((db: TeamDb) => {
          const since =
            Number.isFinite(opts.since) && (opts.since as number) > 0 ? (opts.since as number) : 0
          const row = sender
            ? db
                .prepare(
                  'SELECT MAX(ts) AS t FROM messages WHERE room = ? AND sender = ? AND ts > ?'
                )
                .get(room, sender, since)
            : db.prepare('SELECT MAX(ts) AS t FROM messages WHERE room = ?').get(room)
          res(Number((row && row.t) || 0))
        })
      }),
    listBuildingTickets: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "SELECT identifier FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'building'"
            )
            .all(room),
        [] as TeamDbRow[]
      ),
    listStallTickets: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "SELECT id, identifier, status, dispatch_id AS dispatch, pr_url AS prUrl, updated_at AS updatedAt FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('building','review')"
            )
            .all(room),
        [] as TeamDbRow[]
      ),
    stallMsFor: async (room: string) => {
      const s = await readBuiltinAutonomySettings(room)
      const stall = Number(s?.stallMs)
      return Number.isFinite(stall) && stall >= 60_000 ? stall : 45 * 60_000
    },
    orchWorkers: (_room: string) =>
      new Promise<TeamDbRow[]>((res) => {
        execCli(['orchestration', 'worker-list', '--json']).then((o) => {
          try {
            res(JSON.parse(o).result.workers || [])
          } catch {
            res([])
          }
        })
      }),
    actDone: async (room: string, text: string, ticket: TeamDbRow) => {
      await appendLine({ from: 'system', role: 'system', channel: room, text })
      withTeamDb((db: TeamDb) => {
        db.prepare(
          "UPDATE tickets SET status = 'review', updated_at = ? WHERE id = ? AND status = 'building'"
        ).run(Date.now(), ticket.id)
      })
    },
    respawnWorker: (_room: string, _ticket: TeamDbRow, w: { dispatchId?: string }) =>
      new Promise<{ ok: boolean; detail?: string }>((res) => {
        execCli([
          'orchestration',
          'worker-show',
          '--dispatch',
          w.dispatchId as string,
          '--json'
        ]).then((oShow) => {
          let runId = ''
          if (oShow) {
            try {
              runId = JSON.parse(oShow).result.runId || ''
            } catch {
              /* JSON hỏng */
            }
          }
          if (!runId) {
            return res({ ok: false, detail: 'worker-show không có runId (dispatch rác/hết hạn)' })
          }
          execCli(
            [
              'orchestration',
              'worker-start',
              '--retry-of',
              w.dispatchId as string,
              '--run',
              runId,
              '--json'
            ],
            60000
          ).then((oStart) => {
            let started: {
              ok?: boolean
              error?: { message?: string }
              result?: { dispatchId?: string; terminal?: string }
            } | null = null
            try {
              started = JSON.parse(oStart)
            } catch {
              return res({ ok: false, detail: 'worker-start JSON hỏng' })
            }
            if (!started || started.ok !== true) {
              return res({
                ok: false,
                detail:
                  (started && started.error && started.error.message) || 'worker-start từ chối'
              })
            }
            res({
              ok: true,
              detail:
                (started.result && (started.result.dispatchId || started.result.terminal)) || ''
            })
          })
        })
      }),
    listDispatchTickets: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              'SELECT dispatch_id AS dispatch, identifier FROM tickets WHERE room = ? AND archived_at = 0 AND dispatch_id IS NOT NULL'
            )
            .all(room),
        [] as TeamDbRow[]
      ),
    warn: (room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    wake: (room: string) => wakeCaptainFor(room),
    kvGet: (key: string) => cronKvGet(key),
    kvSet: (key: string, value: unknown) => cronKvSet(key, value),
    kvClaim: (key: string, value: unknown) =>
      new Promise<boolean>((res) => {
        withTeamDb((db: TeamDb) => {
          const info = db
            .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
            .run(key, String(value), Date.now())
          res(info.changes === 1)
        })
      }),
    preflightLinear: () =>
      new Promise<boolean>((resolve) => {
        execFileCb(
          orcaBin(),
          ['linear', 'list', '--limit', '1'],
          { timeout: 20_000, env: orcaCliEnv() },
          (e) => resolve(!e)
        )
      }),
    log: (m: string) => log(`[watchdog] ${m}`)
  })

  // ── captain respawn (plugin main.mjs:1033-1158) — section riêng (max-lines):
  const captainRespawn = createCaptainRespawnSection(ctx)
  return { watchdog, captainRespawn }
}
