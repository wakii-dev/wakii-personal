/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// HOI-59 SF-3 — PR monitor section of the builtin autonomy worker (plugin
// main.mjs:327-610 parity): linear adapters, gh pr helpers, monitorPrs +
// merge sweep/archive. Split from team-chat-worker-autonomy.ts (max-lines) —
// move only, no behavior change.
import { execFile as execFileCb } from 'node:child_process'
import { join } from 'node:path'
import { withTeamDb, archiveDoneTickets } from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { homeDir } from './lib/claude-root.mjs'
import { createLinearSource } from './lib/task-source/linear.mjs'
import { syncLinearTicketState, buildLinearDoneComment } from './lib/linear-state.mjs'
import {
  pollPrStates,
  buildPrCommentText,
  buildMergeAuditText,
  prGateDecision,
  buildPrReadyText,
  blockTicketForPr
} from './lib/autonomy-pr.mjs'
import { selectSweepRooms, sweepWorktrees } from './lib/worktree-sweep.mjs'
import type { TeamDbRow, TeamDb } from './team-chat-worker-autonomy-shared'

export type PrSectionCtx = {
  log: (m: string) => void
  livePanes: () => Promise<Set<string>>
  captainEntries: () => Promise<{ pane: string; room: unknown }[]>
  cronKvClaimSync: (key: string) => boolean
  cronKvSet: (key: string, val: unknown) => Promise<void>
}

export function createPrSection(ctx: PrSectionCtx) {
  const { log, livePanes, captainEntries, cronKvClaimSync, cronKvSet } = ctx
  // ── autonomy poll (plugin main.mjs:327-610) ──
  const autonomyAdapters: Record<
    string,
    {
      fetchIssues: (input: Record<string, unknown>) => Promise<unknown>
      comment: (issueId: string, text: string) => Promise<unknown>
    }
  > = { linear: createLinearSource() }
  const autonomyPrCommented = new Set<number>()
  const autonomyMergeAudited = new Set<number>()
  const autonomyInstance =
    (process.env.ORCA_USER_DATA_PATH || process.env.ORCA_APP_DATA || '').split('/').find(Boolean) ||
    'orca'
  const ghPrCiSummary = (ticket: TeamDbRow) =>
    new Promise<unknown>((resolve) => {
      if (!ticket.pr_url) {
        return resolve('không thu được (pr_url trống)')
      }
      execFileCb(
        'gh',
        ['pr', 'view', String(ticket.pr_url), '--json', 'statusCheckRollup'],
        { encoding: 'utf8', timeout: 20_000 },
        (e, stdout) => {
          if (e) {
            return resolve('không thu được (gh lỗi)')
          }
          try {
            const rollup = JSON.parse(stdout).statusCheckRollup || []
            const c = { pass: 0, fail: 0, pending: 0 }
            for (const s of rollup) {
              const st = String((s && s.status) || (s && s.conclusion) || '').toUpperCase()
              if (st === 'SUCCESS') {
                c.pass++
              } else if (
                ['FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED', 'ERROR', 'CANCELLED'].includes(st)
              ) {
                c.fail++
              } else {
                c.pending++
              }
            }
            resolve(c)
          } catch {
            resolve('không thu được (JSON hỏng)')
          }
        }
      )
    })
  const ghViewPrState = (ticket: TeamDbRow) =>
    new Promise((resolve, reject) => {
      if (!ticket.prUrl) {
        return reject(new Error(`ticket ${ticket.identifier} thiếu pr_url`))
      }
      execFileCb(
        'gh',
        ['pr', 'view', String(ticket.prUrl), '--json', 'state'],
        { encoding: 'utf8', timeout: 20_000 },
        (e, stdout) => {
          if (e) {
            return reject(e)
          }
          try {
            resolve(JSON.parse(stdout).result?.state || JSON.parse(stdout).state)
          } catch (parseError) {
            reject(parseError)
          }
        }
      )
    })
  const ghPrGateInfo = (ticket: TeamDbRow) =>
    new Promise<unknown>((resolve) => {
      if (!ticket.prUrl) {
        return resolve(null)
      }
      execFileCb(
        'gh',
        ['pr', 'view', String(ticket.prUrl), '--json', 'statusCheckRollup,reviews'],
        { encoding: 'utf8', timeout: 20_000 },
        (e, stdout) => {
          if (e) {
            return resolve(null)
          }
          try {
            const j = JSON.parse(stdout).result || JSON.parse(stdout)
            const c = { pass: 0, fail: 0, pending: 0 }
            for (const s of j.statusCheckRollup || []) {
              const st = String((s && s.status) || (s && s.conclusion) || '').toUpperCase()
              if (st === 'SUCCESS') {
                c.pass++
              } else if (
                ['FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED', 'ERROR', 'CANCELLED'].includes(st)
              ) {
                c.fail++
              } else {
                c.pending++
              }
            }
            resolve({
              rollup: c,
              reviews: (j.reviews || []).map((r: TeamDbRow) =>
                String((r && r.state) || '').toUpperCase()
              )
            })
          } catch {
            resolve(null)
          }
        }
      )
    })
  const autonomyPrReadyCommented = new Set<number>()
  const autonomyPrGateLogged = new Set<string>()
  const monitorPrs = (room: string) =>
    new Promise<{ merged?: TeamDbRow[] }>((resolve) => {
      let db: TeamDb | null = null
      withTeamDb((d: TeamDb) => {
        db = d
      })
      if (!db) {
        return resolve({ merged: [] })
      }
      const dbh: TeamDb = db
      pollPrStates(dbh, room, {
        viewPr: ghViewPrState,
        log,
        announce: (r: string, text: string) =>
          appendLine({ from: 'system', role: 'system', channel: r, text: `✅ ${text}` })
      })
        .then(async (out: { merged?: Record<string, unknown>[] } | null) => {
          for (const t of dbh
            .prepare(
              "SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'pr_open'"
            )
            .all(room)) {
            if (autonomyPrCommented.has(t.id as number)) {
              continue
            }
            autonomyPrCommented.add(t.id as number)
            const text = buildPrCommentText(
              { identifier: t.identifier as string, title: t.title as string },
              t.pr_url as string
            )
            void autonomyAdapters.linear
              .comment(t.issue_id as string, text)
              .catch((e: unknown) =>
                log(
                  `[autonomy-pr] comment ${t.identifier} lỗi: ${(e as { message?: unknown })?.message || e}`
                )
              )
          }
          for (const t of dbh
            .prepare(
              "SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'pr_open'"
            )
            .all(room)) {
            let decision: { action: string; reason?: string } | null = null
            try {
              decision = prGateDecision(await ghPrGateInfo({ prUrl: t.pr_url }))
            } catch (e: unknown) {
              decision = {
                action: 'wait',
                reason: `gate: ${(e as { message?: unknown })?.message || e}`
              }
            }
            const gateKey = `${t.id}|${decision.action}|${decision.reason}`
            if (!autonomyPrGateLogged.has(gateKey)) {
              autonomyPrGateLogged.add(gateKey)
              log(`[autonomy-pr] gate ${t.identifier} → ${decision.action} — ${decision.reason}`)
            }
            if (decision.action === 'ready') {
              if (!autonomyPrReadyCommented.has(t.id as number)) {
                autonomyPrReadyCommented.add(t.id as number)
                const text = buildPrReadyText(
                  { identifier: t.identifier as string, title: t.title as string },
                  t.pr_url as string
                )
                void autonomyAdapters.linear
                  .comment(t.issue_id as string, text)
                  .catch((e: unknown) =>
                    log(
                      `[autonomy-pr] ready comment ${t.identifier} lỗi: ${(e as { message?: unknown })?.message || e}`
                    )
                  )
              }
            } else if (decision.action === 'blocked') {
              const r = blockTicketForPr(dbh, t.id as number, decision.reason as string)
              log(
                `[autonomy-pr] gate chặn ${t.identifier} → ${r.status}${r.notifyRoom ? ' (notify room)' : ''}`
              )
            }
          }
          for (const t of (out?.merged || []) as TeamDbRow[]) {
            if (autonomyMergeAudited.has(t.id as number)) {
              continue
            }
            autonomyMergeAudited.add(t.id as number)
            void ghPrCiSummary(t)
              .then((ci) =>
                autonomyAdapters.linear.comment(
                  t.issueId as string,
                  buildMergeAuditText(t, {
                    instance: autonomyInstance,
                    ci,
                    prUrl: t.prUrl as string
                  })
                )
              )
              .catch((e: unknown) =>
                log(
                  `[autonomy-pr] audit ${t.identifier} lỗi: ${(e as { message?: unknown })?.message || e}`
                )
              )
            void syncLinearTicketState(t, {
              room,
              commentText: buildLinearDoneComment(t, room),
              kvClaim: cronKvClaimSync,
              kvSet: cronKvSet,
              log
            })
          }
          if (((out?.merged as TeamDbRow[] | undefined) || []).length > 0) {
            try {
              const live = await livePanes()
              const activeRooms = new Set<string>(
                (await captainEntries()).filter((c) => live.has(c.pane)).map((c) => String(c.room))
              )
              let sweepCandidatesSrc: TeamDbRow[] = []
              withTeamDb((d: TeamDb) => {
                sweepCandidatesSrc = d
                  .prepare("SELECT id, worktree FROM rooms WHERE status = 'open'")
                  .all()
                for (const r of d
                  .prepare(
                    "SELECT DISTINCT room FROM tickets WHERE archived_at = 0 AND status IN ('queued','planning','building','review','pr_open')"
                  )
                  .all()) {
                  activeRooms.add(String(r.room))
                }
                for (const r of d
                  .prepare('SELECT DISTINCT room FROM workers WHERE ended_at IS NULL')
                  .all()) {
                  activeRooms.add(String(r.room))
                }
              })
              const candidates = selectSweepRooms({
                rooms: sweepCandidatesSrc,
                activeRooms,
                keepPaths: [],
                rootAllow: join(homeDir(), 'orca', 'workspaces')
              })
              if (candidates.length > 0) {
                await sweepWorktrees({
                  candidates,
                  remove: (wt: string) =>
                    new Promise<void>((resolveRemove, rejectRemove) => {
                      execFileCb(
                        orcaBin(),
                        ['worktree', 'rm', '--worktree', `path:${wt}`],
                        { timeout: 60_000, env: orcaCliEnv() },
                        (e, _so, se) =>
                          e
                            ? rejectRemove(
                                new Error(
                                  String(se || '')
                                    .trim()
                                    .split('\n')
                                    .findLast(Boolean) || e.message
                                )
                              )
                            : resolveRemove()
                      )
                    }),
                  log
                })
              }
            } catch (e: unknown) {
              log(`[worktree-sweep] lỗi tick: ${(e as { message?: unknown })?.message || e}`)
            }
          }
          try {
            withTeamDb((d: TeamDb) => {
              archiveDoneTickets(d, room)
            })
          } catch (e: unknown) {
            log(`[autonomy-pr] archive lỗi: ${(e as { message?: unknown })?.message || e}`)
          }
          resolve(out || {})
        })
        .catch((e: unknown) => {
          log(`[autonomy-pr] lỗi tick: ${(e as { message?: unknown })?.message || e}`)
          resolve({ merged: [] })
        })
    })
  return { autonomyAdapters, monitorPrs }
}
