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
  listTicketsByStates
} from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import {
  readBuiltinAutonomySettings,
  setBuiltinAutonomySettings
} from './builtin-autonomy-settings'
import { autonomyPolicyText, ticketRoomMessage } from './lib/autonomy-captain.mjs'
import { syncLinearTicketState } from './lib/linear-state.mjs'
import { createAutonomyPoll } from './lib/autonomy-poll.mjs'
import { createCronSection } from './team-chat-worker-cron'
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
    cronKvClaimSync,
    cronKvSet,
    wakeCaptainFor,
    autonomyPolicyPosted,
    persistAutonomySets,
    autonomyAdapters,
    monitorPrs
  } = ctx
  // ── spawn headless captain + cron-loop kv wiring (plugin main.mjs:831-961) —
  // tách sang team-chat-worker-cron.ts (max-lines); cron loop phải tồn tại
  // TRƯỚC poll's onIngest tham chiếu lúc runtime.
  const { spawnHeadlessCaptain, autonomyCronLoop } = createCronSection(ctx)

  const autonomyPoll = createAutonomyPoll({
    readSettings: (room: string) => readBuiltinAutonomySettings(room),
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
    writeSettings: async (room: string, s: TeamDbRow) =>
      setBuiltinAutonomySettings(room, s as Record<string, unknown>),
    wake: async (room: string, tickets: TeamDbRow[]) => {
      const s = await readBuiltinAutonomySettings(room)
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

  return { autonomyPoll, retryPendingAnnounces, spawnHeadlessCaptain, autonomyCronLoop }
}
