// HOI-59 SF-3 — cron spawn + autonomy poll + cron loop + pending-announce
// retry of the builtin autonomy worker (plugin main.mjs:831-961/327-610
// parity). Split from team-chat-worker-autonomy.ts (max-lines) — move only,
// no behavior change.
import {
  withTeamDb,
  withTeamDbVal,
  getRoomWorktree,
  insertTicket,
  listActiveTickets,
  listQueuedUnclaimedTickets,
  claimRewakeBatch,
  claimRoomPolicyPosted,
  claimTicketNotified,
  savePendingAnnounce,
  listPendingAnnounces,
  clearPendingAnnounce,
  bumpCronRespawn,
  readCronRespawnAt,
  listTicketsByStates
} from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { readAutonomySettings, writeAutonomySettings } from './lib/autonomy-settings.mjs'
import {
  autonomyPolicyText,
  autonomyBriefRules,
  ticketRoomMessage
} from './lib/autonomy-captain.mjs'
import { projectTechBlock } from './lib/project-tech.mjs'
import { ceoProfileBlock } from './lib/autonomy-ceo-profile.mjs'
import { syncLinearTicketState } from './lib/linear-state.mjs'
import { createAutonomyPoll } from './lib/autonomy-poll.mjs'
import {
  createAutonomyCronLoop,
  resolveClaudeBin,
  buildCronSpawnCommand,
  clearInFlightIfOwner
} from './lib/autonomy-cron-loop.mjs'
import { orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { existsSync } from 'node:fs'
import { execFile as execFileCb } from 'node:child_process'
import type { ExecFileOptions } from 'node:child_process'
import type { AutonomyWorkerDeps, TeamDbRow, TeamDb } from './team-chat-worker-autonomy-shared'

export type PollSectionCtx = {
  log: (m: string) => void
  execCli: (args: string[], timeoutMs?: number) => Promise<string>
  hostShim: { call: (method: string, params?: unknown) => Promise<unknown> }
  roomWorktreeOf: (room: string) => Promise<string>
  cronKvClaimSync: (key: string) => boolean
  cronKvSet: (key: string, val: unknown) => Promise<void>
  cronInFlightRead: (room: string) => Promise<{ at: number } | null>
  cronInFlightClear: (room: string) => Promise<void>
  cronKvGet: (key: string) => Promise<string | null>
  cronKvDel: (key: string) => Promise<void>
  cronKvClaim: (key: string) => Promise<boolean>
  wakeCaptainFor: (room: string) => Promise<unknown>
  autonomyPolicyPosted: Set<string>
  persistAutonomySets: () => void
  autonomyAdapters: Record<
    string,
    {
      fetchIssues: (input: Record<string, unknown>) => Promise<unknown>
      comment: (issueId: string, text: string) => Promise<unknown>
    }
  >
  monitorPrs: (room: string) => Promise<{ merged?: TeamDbRow[] }>
  fetchIssues?: AutonomyWorkerDeps['fetchIssues']
  decideTick?: AutonomyWorkerDeps['decideTick']
  runCaptain?: AutonomyWorkerDeps['runCaptain']
}

export function createPollSection(ctx: PollSectionCtx) {
  const {
    log,
    execCli,
    hostShim,
    roomWorktreeOf,
    cronKvClaimSync,
    cronKvSet,
    cronInFlightRead,
    cronInFlightClear,
    cronKvGet,
    cronKvDel,
    cronKvClaim,
    wakeCaptainFor,
    autonomyPolicyPosted,
    persistAutonomySets,
    autonomyAdapters,
    monitorPrs
  } = ctx
  // ── cron loop (plugin main.mjs:831-961) — created AFTER spawnHeadlessCaptain ──
  const spawnHeadlessCaptain = async (
    room: string,
    ticket: TeamDbRow,
    at: number
  ): Promise<void> => {
    let cwd = await roomWorktreeOf(room)
    if (!cwd || !existsSync(cwd)) {
      const out = await execCli(['worktree', 'list', '--json'])
      if (out) {
        try {
          const main = (JSON.parse(out).result.worktrees || []).find(
            (w: { path?: string; isMainWorktree?: boolean }) => w.isMainWorktree
          )
          cwd = ((main && main.path) as string) || ''
        } catch {
          /* JSON hỏng → cwd rỗng → bỏ spawn */
        }
      }
    }
    if (!cwd || !existsSync(cwd)) {
      log(
        `[autonomy-cron] room #${room} không xác định được cwd — bỏ spawn ticket ${ticket.identifier}`
      )
      return
    }
    const prompt = [
      `Xử lý 1 ticket chưa terminal cao nhất: sqlite3 đọc team-chat.db (bảng tickets, room #${room}) ticket id=${ticket.id} identifier=${ticket.identifier} + POLICY trong room #${room} qua team-chat read (tự động ĐÃ DUYỆT, không cần hỏi)`,
      '→ làm việc trong repo hiện tại → commit (KHÔNG đính Co-Authored-By AI) → tạo PR (KHÔNG bao giờ gh pr merge)',
      `→ cập nhật tickets DB (status + pr_url) → post 1 tin mốc vào room #${room}`,
      '→ thoát.',
      'DB + settings derive từ env ORCA_USER_DATA_PATH/ORCA_APP_DATA (instance này, KHÔNG đụng instance khác).',
      autonomyBriefRules(),
      projectTechBlock(cwd),
      (() => {
        let rows: TeamDbRow[] = []
        withTeamDb((db: TeamDb) => {
          rows = db
            .prepare(
              'SELECT sender, role, payload, ts FROM messages WHERE room = ? ORDER BY ts DESC, id DESC LIMIT 500'
            )
            .all(room)
            .toReversed()
        })
        return ceoProfileBlock(rows)
      })()
    ]
      .filter(Boolean)
      .join(' ')
    const { cmd, args } = buildCronSpawnCommand(resolveClaudeBin(), [
      '-p',
      prompt,
      '--dangerously-skip-permissions'
    ])
    const child = execFileCb(
      cmd,
      args,
      { cwd, env: orcaCliEnv(), detached: true, stdio: 'ignore' } as ExecFileOptions & {
        detached: boolean
      },
      () => {
        void clearInFlightIfOwner(cronInFlightRead, cronInFlightClear, room, at).catch(() => {})
      }
    )
    child.unref()
    withTeamDb((db: TeamDb) => {
      db.prepare('UPDATE tickets SET attempts = attempts + 1, updated_at = ? WHERE id = ?').run(
        Date.now(),
        ticket.id
      )
    })
    log(`[autonomy-cron] spawn claude -p ticket ${ticket.identifier} cwd=${cwd} pid=${child.pid}`)
    void syncLinearTicketState(ticket, {
      linearState: 'In Progress',
      room,
      kvClaim: cronKvClaimSync,
      kvSet: cronKvSet,
      log
    })
  }

  const autonomyPoll = createAutonomyPoll({
    readSettings: (room: string) => readAutonomySettings(hostShim, room),
    intervalFor: async (room: string) => {
      try {
        const n = withTeamDbVal(
          (db: TeamDb) => listTicketsByStates(db, room, ['building', 'review', 'pr_open']).length,
          0
        )
        return n > 0 ? 2 * 60_000 : null
      } catch {
        return null
      }
    },
    fetchIssues:
      ctx.fetchIssues ||
      (async ({
        taskSource,
        updatedSince
      }: {
        taskSource: Record<string, unknown> & { kind: string }
        updatedSince: number | null
      }) => {
        let credStreak = 0
        withTeamDb((db: TeamDb) => {
          const r = db
            .prepare('SELECT value FROM kv WHERE key = ?')
            .get('autonomy.linear.failStreak')
          credStreak = r ? Number(r.value) || 0 : 0
        })
        if (credStreak >= 3 && taskSource.kind === 'linear') {
          log(
            `[autonomy-poll] skip fetch — linear credential failStreak=${credStreak} (đợi reconnect)`
          )
          return []
        }
        const adapter = autonomyAdapters[taskSource.kind]
        if (!adapter) {
          throw new Error(`taskSource.kind chưa hỗ trợ: ${taskSource.kind}`)
        }
        return adapter.fetchIssues({
          projectId: taskSource.projectId as string,
          stateIds: taskSource.stateIds as string[],
          updatedSince
        })
      }),
    enqueue: ({ room, provider, issue }: { room: string; provider: string; issue: TeamDbRow }) =>
      new Promise((res) => {
        withTeamDb((db: TeamDb) => {
          // HOI-59 debug fix: ensureRoom(db, room) không worktree là no-op →
          // insertTicket vào room thiếu row từng nổ FOREIGN KEY. Room phải có
          // row (ruling CEO 10/11: room = worktree) — thiếu thì skip + log.
          const known = getRoomWorktree(db, room)
          if (known === null) {
            log(
              `[autonomy-cron] enqueue skip — room chưa có trong DB (không tạo room floating): ${room}`
            )
            res(null)
            return
          }
          const t = insertTicket(db, {
            room,
            provider,
            issueId: issue.issueId,
            identifier: issue.identifier,
            title: issue.title,
            issueUrl: issue.url || null,
            priority: issue.priority ?? null
          })
          if (t) {
            void syncLinearTicketState(t, { room, kvClaim: cronKvClaimSync, kvSet: cronKvSet, log })
          }
          res(t)
        })
      }),
    countActive: (room: string) =>
      withTeamDbVal((db: TeamDb) => listActiveTickets(db, room).length, 0),
    listQueuedUnclaimed: async (room: string) => {
      const orchOut = await execCli(['orchestration', 'worker-list', '--json'])
      let orch: TeamDbRow[] = []
      if (orchOut) {
        try {
          orch = JSON.parse(orchOut).result.workers || []
        } catch {
          /* JSON hỏng → nguồn workers table thôi */
        }
      }
      let dbDispatches: string[] = []
      withTeamDb((db: TeamDb) => {
        dbDispatches = db
          .prepare(
            "SELECT DISTINCT dispatch FROM workers WHERE dispatch IS NOT NULL AND dispatch <> '' AND ended_at IS NULL"
          )
          .all()
          .map((r: TeamDbRow) => String(r.dispatch))
      })
      const known = new Set(dbDispatches)
      for (const w of orch) {
        const d = String((w && (w.dispatchId || w.dispatch)) || '')
        if (d) {
          known.add(d)
        }
      }
      let out: TeamDbRow[] = []
      withTeamDb((db: TeamDb) => {
        out = listQueuedUnclaimedTickets(db, room, {
          activeDispatchIds: known.size > 0 ? [...known] : null
        })
      })
      return out
    },
    claimRewake: (room: string, tickets: TeamDbRow[]) =>
      withTeamDbVal((db: TeamDb) => claimRewakeBatch(db, room, tickets), true),
    writeSettings: (room: string, s: TeamDbRow) => writeAutonomySettings(hostShim, room, s),
    wake: async (room: string, tickets: TeamDbRow[]) => {
      const s = await readAutonomySettings(hostShim, room)
      const postPolicy = withTeamDbVal(
        (db: TeamDb) => claimRoomPolicyPosted(db, room),
        !autonomyPolicyPosted.has(room)
      )
      if (postPolicy) {
        autonomyPolicyPosted.add(room)
        persistAutonomySets()
        await appendLine({
          from: 'system',
          role: 'system',
          channel: room,
          text: autonomyPolicyText()
        }).catch(() => {})
      }
      const first = tickets && tickets[0]
      if (first) {
        const postTicket = withTeamDbVal((db: TeamDb) => claimTicketNotified(db, first.id), true)
        if (postTicket) {
          const text = ticketRoomMessage(first, { maxConcurrent: Number(s?.maxConcurrent) || 6 })
          const posted = await appendLine({
            from: 'system',
            role: 'system',
            channel: room,
            text
          }).then(
            () => true,
            () => false
          )
          if (posted) {
            withTeamDb((db: TeamDb) => clearPendingAnnounce(db, first.id))
          } else {
            withTeamDb((db: TeamDb) => savePendingAnnounce(db, first.id, room, text))
            log(`[autonomy] tin 🎟 append fail — pending retry ticket ${first.id}`)
          }
        }
      }
      await wakeCaptainFor(room)
    },
    onIngest: (room: string) => {
      withTeamDb((db: TeamDb) => bumpCronRespawn(db, room))
      return autonomyCronLoop.cronTick(room, { force: true })
    },
    monitorPrs,
    observe: async (
      room: string,
      {
        fetched,
        newTickets,
        tickets
      }: { fetched: number; newTickets: number; tickets: TeamDbRow[] | null }
    ) => {
      const states = (tickets || []).map((t: TeamDbRow) => `${t.identifier}:${t.status}`).join(' ')
      await appendLine({
        from: 'system',
        role: 'system',
        channel: room,
        text: `🔄 poll: fetched ${fetched} · mới ${newTickets} · tickets [${states}]`
      }).catch(() => {})
    },
    listActive: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          listActiveTickets(db, room).map((t: TeamDbRow) => ({
            identifier: t.identifier,
            status: t.status
          })),
        [] as TeamDbRow[]
      ),
    log
  })

  // Pending 🎟 retry (HOI-24 cụm 2a) — throttle 60s in tick runner.
  const retryPendingAnnounces = async () => {
    try {
      const rows = withTeamDbVal((db: TeamDb) => listPendingAnnounces(db), [] as TeamDbRow[])
      for (const p of rows) {
        const posted = await appendLine({
          from: 'system',
          role: 'system',
          channel: p.room,
          text: p.text
        }).then(
          () => true,
          () => false
        )
        if (posted) {
          withTeamDb((db: TeamDb) => clearPendingAnnounce(db, p.ticket_id))
        }
      }
    } catch {
      /* best-effort */
    }
  }

  // Cron loop must exist before poll's onIngest references it at runtime.
  const autonomyCronLoop = createAutonomyCronLoop({
    decideTick: ctx.decideTick || undefined,
    readSettings: (room: string) => readAutonomySettings(hostShim, room),
    readTickets: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "SELECT id, identifier, status, attempts, updated_at, created_at FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')"
            )
            .all(room),
        [] as TeamDbRow[]
      ),
    getEmpty: async (room: string) =>
      Number(await cronKvGet(`team.chat.autonomy.cron.empty.${room}`)) || 0,
    setEmpty: (room: string, n: number) => cronKvSet(`team.chat.autonomy.cron.empty.${room}`, n),
    claimSpawn: (room: string, ticket: TeamDbRow) =>
      cronKvClaim(`team.chat.autonomy.cron.spawn.${room}.${ticket.id}:${ticket.updated_at}`),
    readInFlight: (room: string) => cronInFlightRead(room),
    markInFlight: (room: string, _ticket: TeamDbRow, at: number) =>
      cronKvSet(`team.chat.autonomy.cron.inflight.${room}`, at),
    runCaptain:
      ctx.runCaptain ||
      ((room: string, ticket: TeamDbRow, at: number) => spawnHeadlessCaptain(room, ticket, at)),
    markBlocked: (_room: string, ids: number[]) =>
      new Promise<void>((res) => {
        withTeamDb((db: TeamDb) => {
          const t = Date.now()
          for (const id of ids) {
            db.prepare(
              "UPDATE tickets SET status='blocked', last_error='attempts cap 2 (autonomy-cron)', updated_at=? WHERE id=? AND status IN ('queued','planning','building','review')"
            ).run(t, id)
          }
          res()
        })
      }),
    postRoom: (room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    clearCronState: (room: string) =>
      new Promise<void>((res) => {
        withTeamDb((db: TeamDb) => {
          db.prepare("DELETE FROM kv WHERE key LIKE 'team.chat.autonomy.cron.' || ? || '.%'").run(
            room
          )
          res()
        })
      }),
    readSleepAt: async (room: string) =>
      Number(await cronKvGet(`team.chat.autonomy.cron.sleep.${room}`)) || 0,
    markCronSleep: (room: string, at: number) =>
      cronKvSet(`team.chat.autonomy.cron.sleep.${room}`, at),
    clearSleep: (room: string) => cronKvDel(`team.chat.autonomy.cron.sleep.${room}`),
    readRespawnBumpAt: (room: string) =>
      withTeamDbVal((db: TeamDb) => readCronRespawnAt(db, room), 0),
    log: (m: string) => log(`[autonomy-cron] ${m}`)
  })
  return { autonomyPoll, retryPendingAnnounces, spawnHeadlessCaptain, autonomyCronLoop }
}
