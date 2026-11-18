// HOI-59 SF-3 — watchdog + captain respawn section of the builtin autonomy
// worker (plugin main.mjs:712-822 / 1033-1158 parity). Split from
// team-chat-worker-autonomy.ts (max-lines) — move only, no behavior change.
import { execFile as execFileCb } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { withTeamDb, withTeamDbVal, upsertCaptainRow } from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { homeDir } from './lib/claude-root.mjs'
import { mergeOrchestrationWorkers, createWatchdog } from './lib/watchdog.mjs'
import { createCaptainRespawn, encodeCwdProject } from './lib/captain-respawn.mjs'
import { readAutonomySettings } from './lib/autonomy-settings.mjs'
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
  const {
    log,
    cliRun,
    execCli,
    hostShim,
    livePanes,
    wakeCaptainFor,
    roomWorktreeOf,
    cronKvGet,
    cronKvSet,
    cronKvClaim
  } = ctx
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
      const s = await readAutonomySettings(hostShim, room)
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

  // ── captain respawn (plugin main.mjs:1033-1158) ──
  const claudeProjectsDir = join(
    process.env.CLAUDE_CONFIG_DIR || join(homeDir(), '.claude'),
    'projects'
  )
  const digTerminalHandle = (out: string): string => {
    const dig = (o: unknown): string | null => {
      if (typeof o === 'string') {
        return o.startsWith('term_') ? o : null
      }
      if (Array.isArray(o)) {
        for (const v of o) {
          const r = dig(v)
          if (r) {
            return r
          }
        }
        return null
      }
      if (o && typeof o === 'object') {
        for (const v of Object.values(o)) {
          const r = dig(v)
          if (r) {
            return r
          }
        }
      }
      return null
    }
    try {
      return dig(JSON.parse(out)) || ''
    } catch {
      return ''
    }
  }
  const respawnExec = (args: string[], timeout = 30000) => cliRun(args, timeout)
  const spawnResumeCaptain = async (
    room: string,
    cwd: string,
    sessionId: string
  ): Promise<string> => {
    const out = await respawnExec([
      'terminal',
      'create',
      '--worktree',
      `path:${cwd}`,
      '--command',
      `claude --resume ${sessionId}`,
      '--json'
    ])
    const pane = digTerminalHandle(out)
    if (!pane) {
      return ''
    }
    void (async () => {
      const TUI_RE = /Claude Code|✻|╭|⏺|Esc to interrupt|no auto-accept/
      let ready = false
      for (let i = 0; i < 20 && !ready; i++) {
        const buf = await respawnExec(['terminal', 'read', '--terminal', pane], 15000)
        if (TUI_RE.test(buf.slice(-2000))) {
          ready = true
        } else {
          await new Promise((r) => setTimeout(r, 3000))
        }
      }
      const ack =
        `Bạn vừa được RESPAWN sau crash — session cũ đã resume (claude --resume). ` +
        `ACK room #${room} bằng 1 tin team-chat, rồi tiếp tục xử lý tickets room theo HEARTBEAT rule (20-30 phút 1 tin). KHÔNG chờ lệnh CEO.`
      await respawnExec(['terminal', 'send', '--terminal', pane, '--text', ack, '--enter'], 15000)
      log(
        `[respawn] room #${room} resume ${pane}${ready ? ' (TUI ready)' : ' (TUI chưa lên 60s — prompt có thể trượt)'}`
      )
    })()
    return pane
  }
  const captainRespawn = createCaptainRespawn({
    listCaptains: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "SELECT pane, worktree FROM workers WHERE name = 'captain' AND room = ? AND ended_at IS NULL"
            )
            .all(room),
        [] as TeamDbRow[]
      ),
    livePanes,
    hasActiveTickets: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')"
              )
              .get(room) || { n: 0 }
          ).n as number,
        0
      ) > 0,
    cronBusy: (room: string) =>
      withTeamDbVal((db: TeamDb) => {
        const cutoff = Date.now() - 25 * 60_000
        const fl = db
          .prepare('SELECT value FROM kv WHERE key = ?')
          .get(`team.chat.autonomy.cron.inflight.${room}`)
        if (fl && Number(fl.value) > cutoff) {
          return true
        }
        const claim = db
          .prepare(
            "SELECT 1 FROM kv WHERE key LIKE 'team.chat.autonomy.cron.spawn.' || ? || '.%' AND updated_at > ? LIMIT 1"
          )
          .get(room, cutoff)
        return Boolean(claim)
      }, false),
    readRoomSession: (room: string) =>
      withTeamDbVal((db: TeamDb) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(`captain.session.${room}`)
        if (!row) {
          return null
        }
        try {
          return JSON.parse(String(row.value))
        } catch {
          return null
        }
      }, null),
    writeRoomSession: (room: string, sess: unknown) =>
      withTeamDb((db: TeamDb) => {
        db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
          `captain.session.${room}`,
          JSON.stringify(sess),
          Date.now()
        )
      }),
    readPaneSession: (paneKey: string) =>
      withTeamDbVal((db: TeamDb) => {
        const row = db
          .prepare('SELECT value FROM kv WHERE key = ?')
          .get(`captain.session.pane.${paneKey}`)
        if (!row) {
          return null
        }
        try {
          return JSON.parse(String(row.value))
        } catch {
          return null
        }
      }, null),
    paneIdentity: async (handle: string) => {
      const out = await respawnExec(['terminal', 'list', '--json'], 15000)
      try {
        const terms = JSON.parse(out).result.terminals || []
        const hit = terms.find(
          (t: { handle?: string; tabId?: string; leafId?: string }) =>
            t.handle === handle ||
            (handle && t.handle && (handle.startsWith(t.handle) || t.handle.startsWith(handle)))
        )
        return hit && hit.tabId && hit.leafId ? `${hit.tabId}:${hit.leafId}` : null
      } catch {
        return null
      }
    },
    sessionValid: (sessionId: string, cwd: string) => {
      try {
        return existsSync(join(claudeProjectsDir, encodeCwdProject(cwd), `${sessionId}.jsonl`))
      } catch {
        return false
      }
    },
    resolveWorktree: (room: string) => roomWorktreeOf(room),
    claimRespawn: (room: string, bucket: string) =>
      cronKvClaim(`captain.respawn.claim.${room}.${bucket}`),
    claimEscalate: (room: string, bucket: string) =>
      cronKvClaim(`captain.respawn.escalate.${room}.${bucket}`),
    endCaptainRows: (room: string, keepPane: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "UPDATE workers SET ended_at = ? WHERE name = 'captain' AND room = ? AND ended_at IS NULL AND pane <> ?"
            )
            .run(Date.now(), room, keepPane).changes,
        0
      ),
    putCaptainRow: (pane: string, room: string, worktree: string) =>
      withTeamDb((db: TeamDb) => {
        const r = upsertCaptainRow(db, pane, room, worktree)
        if (!r.ok) {
          log(`[respawn] chặn flip captain ${pane}: #${r.currentRoom} → #${room} (khoá room gốc)`)
        }
      }),
    spawnResume: (room: string, cwd: string, sessionId: string) =>
      spawnResumeCaptain(room, cwd, sessionId),
    spawnFresh: async (room: string) => {
      try {
        const r = (await wakeCaptainFor(room)) as { terminalId?: string; wt?: string } | null
        return (r && r.terminalId) || (r && r.wt ? 'registered' : '')
      } catch (e: unknown) {
        log(`[respawn] spawn fresh #${room} lỗi: ${(e as { message?: unknown })?.message || e}`)
        return ''
      }
    },
    warn: (room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    postRoom: (room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    log: (m: string) => log(`[respawn] ${m}`)
  })
  return { watchdog, captainRespawn }
}
