// HOI-59 SF-3 — builtin autonomy consumers for the team-chat worker thread.
// Re-wires wake / watchdog / captain-respawn / autonomy poll + cron loop out of
// the plugin worker tick (resources/plugins/launch/wakii.team-chat/main.mjs)
// into this builtin host, gated by ORCA_TEAM_CHAT_BUILTIN=1 at the host level.
// KV CLAIM KEYS ARE BYTE-IDENTICAL to the plugin (main.mjs:940/1132/1133):
//   team.chat.autonomy.cron.spawn.<room>.<ticketId>:<updatedAt>  (INSERT OR IGNORE)
//   team.chat.autonomy.cron.inflight.<room>                      (25' TTL)
//   captain.respawn.claim.<room>.<bucket> / .escalate.<room>.<bucket> (15' bucket)
// so the plugin host and this builtin host racing on the same team-chat.db can
// never double-spawn. Electron-free: reached by the worker entry.
import { execFile as execFileCb } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  withTeamDb,
  withTeamDbVal,
  loadRoomsDb,
  loadWorkersDb,
  ensureRoom,
  insertTicket,
  upsertCaptainRow,
  listActiveTickets,
  listQueuedUnclaimedTickets,
  claimRewakeBatch,
  claimRoomPolicyPosted,
  claimTicketNotified,
  savePendingAnnounce,
  listPendingAnnounces,
  clearPendingAnnounce,
  archiveDoneTickets,
  bumpCronRespawn,
  readCronRespawnAt,
  listTicketsByStates
} from './lib/team-db.mjs'
import { appendLine, normalizeChannel } from './lib/bus.mjs'
import { readTailFromDb } from './lib/team-db-message-pages.mjs'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { homeDir } from './lib/claude-root.mjs'
import { readAutonomySettings, writeAutonomySettings } from './lib/autonomy-settings.mjs'
import { loadAutonomySets, saveAutonomySets, freshWakeRooms } from './lib/autonomy-persist.mjs'
import { createWake } from './lib/wake.mjs'
import { createWatchdog, mergeOrchestrationWorkers } from './lib/watchdog.mjs'
import { createCaptainRespawn, encodeCwdProject } from './lib/captain-respawn.mjs'
import { createAutonomyPoll } from './lib/autonomy-poll.mjs'
import {
  createAutonomyCronLoop,
  resolveClaudeBin,
  buildCronSpawnCommand,
  clearInFlightIfOwner
} from './lib/autonomy-cron-loop.mjs'
import { createLinearSource } from './lib/task-source/linear.mjs'
import { autonomyPolicyText, ticketRoomMessage, autonomyBriefRules } from './lib/autonomy-captain.mjs'
import { maybePostSessionReport, buildSessionReport } from './lib/session-report.mjs'
import { projectTechBlock } from './lib/project-tech.mjs'
import { ceoProfileBlock } from './lib/autonomy-ceo-profile.mjs'
import {
  syncLinearTicketState,
  buildLinearDoneComment
} from './lib/linear-state.mjs'
import {
  pollPrStates,
  buildPrCommentText,
  buildMergeAuditText,
  prGateDecision,
  buildPrReadyText,
  blockTicketForPr
} from './lib/autonomy-pr.mjs'
import { selectSweepRooms, sweepWorktrees } from './lib/worktree-sweep.mjs'
import type { TeamChatStorageBridge } from './team-chat-protocol'

export type AutonomyCliRun = (args: string[], timeoutMs?: number) => Promise<string>

export type AutonomyWorkerDeps = {
  bridge: TeamChatStorageBridge
  log?: (m: string) => void
  notify?: (n: { title: string; body: string }) => Promise<unknown>
  /** CLI seam — default execFile orca via orcaCliEnv; tests inject a stub. */
  cliRun?: AutonomyCliRun
  /** decideTick inject (autonomy-cron-loop tests/dev-pilot PASS override). */
  decideTick?: (input: unknown) => { action: string; ticket?: any; blockedIds?: number[]; emptyCount?: number }
  /** runCaptain override (tests assert spawn without launching claude). */
  runCaptain?: (room: string, ticket: any, at: number) => Promise<void>
  /** fetchIssues override — poll seam track for tests. */
  fetchIssues?: (input: { room: string; taskSource: any; updatedSince: number | null }) => Promise<any[]>
}

const TICK_PUBLISH_LOG_PREFIX = '[team-chat-builtin] '

export function createAutonomyWorker(deps: AutonomyWorkerDeps) {
  const log = deps.log || ((m: string) => console.log(TICK_PUBLISH_LOG_PREFIX + m))
  const notify = deps.notify || (async () => undefined)
  const cliRun: AutonomyCliRun =
    deps.cliRun ||
    ((args, timeoutMs = 15000) =>
      new Promise((res) => {
        execFileCb(orcaBin(), args, { timeout: timeoutMs, env: orcaCliEnv() }, (e, o) =>
          res(e ? '' : (o || ''))
        )
      }))
  const execCli = (args: string[], timeoutMs = 15000): Promise<string> =>
    new Promise((res) => {
      execFileCb(orcaBin(), args, { timeout: timeoutMs, env: orcaCliEnv() }, (e, o) => res(e ? '' : (o || '')))
    })

  // ── host shim: the plugin's `orca.host.call('storage.get'|'storage.set'|'storage.keys'|'notifications.show'|'agent.launchFloating')` ──
  const hostShim = {
    call: async (method: string, params: any = {}) => {
      if (method === 'storage.get') return deps.bridge.get(params.key)
      if (method === 'storage.set') return deps.bridge.set(params.key, params.value)
      if (method === 'storage.keys') return deps.bridge.keys()
      if (method === 'notifications.show') return notify({ title: params.title, body: params.body })
      // agent.launchFloating (floating captain wake path) needs the app main
      // process — not reachable from the worker thread. Declared trade-off
      // (SF-3): rooms without a worktree lose the floating wake path; the
      // error surfaces in wake's own try/catch as a logged failure.
      throw new Error('builtin host shim không hỗ trợ: ' + method)
    }
  }
  const orcaShim = { log, host: hostShim }

  // ── cron kv helpers — SQL VERBATIM from plugin main.mjs:831-860 (2-host guard) ──
  const cronKvGet = (key: string): Promise<string | null> =>
    new Promise((res) => {
      withTeamDb((db: any) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
        res(row ? (row.value as string) : null)
      })
    })
  const cronKvSet = (key: string, val: unknown): Promise<void> =>
    new Promise((res) => {
      withTeamDb((db: any) => {
        db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
          .run(key, String(val), Date.now())
        res()
      })
    })
  const cronKvDel = (key: string): Promise<void> =>
    new Promise((res) => {
      withTeamDb((db: any) => {
        db.prepare('DELETE FROM kv WHERE key = ?').run(key)
        res()
      })
    })
  const cronKvClaim = (key: string): Promise<boolean> =>
    new Promise((res) => {
      withTeamDb((db: any) => {
        res(
          db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
            .run(key, '1', Date.now()).changes > 0
        )
      })
    })
  const cronInFlightRead = async (room: string) => {
    const at = Number(await cronKvGet('team.chat.autonomy.cron.inflight.' + room))
    return Number.isFinite(at) && at > 0 ? { at } : null
  }
  const cronInFlightClear = (room: string) => cronKvDel('team.chat.autonomy.cron.inflight.' + room)
  // syncLinearTicketState claims synchronously (plugin parity: kvClaim(key, ts)
  // trả boolean) — withTeamDb là sync nên claim không cần wrapper async.
  const cronKvClaimSync = (key: string): boolean =>
    withTeamDbVal((db: any) => {
      return (
        db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
          .run(key, String(Date.now()), Date.now()).changes > 0
      )
    }, false)

  const roomWorktreeOf = (room: string): Promise<string> =>
    new Promise((res) => {
      withTeamDb((db: any) => {
        const r = db.prepare('SELECT worktree FROM rooms WHERE id = ?').get(room)
        res((r && r.worktree) || '')
      })
    })

  // ── registry seams (registry.mjs livePanes/captainEntries/resolveRoomWorktree, publishing stripped) ──
  let aliveCache: { at: number; panes: Set<string> } = { at: 0, panes: new Set() }
  const livePanes = async (): Promise<Set<string>> => {
    if (Date.now() - aliveCache.at < 20000) return aliveCache.panes
    let panes = new Set<string>()
    try {
      const out = await cliRun(['terminal', 'list', '--json'])
      if (out) for (const t of JSON.parse(out).result.terminals) panes.add(t.handle)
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
      let reg: Record<string, any> = {}
      withTeamDb((db: any) => {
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
      let rooms: Record<string, any> = {}
      withTeamDb((db: any) => {
        rooms = loadRoomsDb(db)
      })
      const meta = rooms[room] && rooms[room].worktree
      if (meta) return meta
    } catch {
      /* DB chưa có */
    }
    try {
      let reg: Record<string, any> = {}
      withTeamDb((db: any) => {
        reg = loadWorkersDb(db)
      })
      const wt = Object.values(reg).find((e: any) => e && e.room === room && e.worktree && e.name !== 'captain')?.worktree
      if (wt) return wt
    } catch {
      /* registration chưa có */
    }
    try {
      let repo = ''
      withTeamDb((db: any) => {
        const rooms = loadRoomsDb(db)
        repo = String(rooms[room]?.repo ?? '')
      })
      const out = await cliRun(['worktree', 'list', '--json'])
      if (!out) return ''
      const wts = JSON.parse(out).result.worktrees.map((w: any) => String(w.path || '').replace(/\\/g, '/'))
      return wts.find((p: string) => repo && p.endsWith('/' + repo)) || wts.find((p: string) => repo && p.includes(repo)) || ''
    } catch {
      return ''
    }
  }

  // ── autonomy sets persist (plugin main.mjs:265-266/327-331) ──
  let autonomySetsSeed: { policyPosted: string[]; wakingRooms: [string, number][] } = { policyPosted: [], wakingRooms: [] }
  try {
    withTeamDb((db: any) => {
      autonomySetsSeed = loadAutonomySets(db)
    })
  } catch {
    /* DB chưa init → seed rỗng */
  }
  const autonomyPolicyPosted = new Set<string>(autonomySetsSeed.policyPosted)
  const persistAutonomySets = () => {
    try {
      withTeamDb((db: any) =>
        saveAutonomySets(db, { policyPosted: [...autonomyPolicyPosted], wakingRooms: [...wakingRooms] })
      )
    } catch {
      /* DB lỗi → in-memory giữ fallback phiên này */
    }
  }

  // ── wake (plugin main.mjs:267-311) ──
  const { wakeCaptainFor, wakingRooms } = createWake(orcaShim, {
    resolveRoomWorktree,
    invalidateAliveCache,
    readAutonomy: (room: string) => readAutonomySettings(hostShim, room),
    findCaptainPane: async (room: string) => {
      const entries = await captainEntries()
      const live = await livePanes()
      const hit = entries.find((c) => c.room === room && live.has(c.pane))
      return hit ? hit.pane : ''
    },
    announce: (room: string, text: string) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    seedWakingRooms: freshWakeRooms(autonomySetsSeed.wakingRooms),
    onWakeChange: () => persistAutonomySets(),
    onCaptainWake: (room: string) =>
      maybePostSessionReport({
        room,
        buildReport: () => {
          let active: any[] = []
          let lastDone: { identifier: string; title: string } | null = null
          withTeamDb((db: any) => {
            active = listActiveTickets(db, room)
            const row = db
              .prepare(
                "SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'done' ORDER BY updated_at DESC LIMIT 1"
              )
              .get(room)
            if (row) lastDone = { identifier: row.identifier, title: row.title }
          })
          return buildSessionReport({ active, lastDone, room })
        },
        getReportAt: (r: string) =>
          withTeamDbVal((db: any) => {
            const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('team.chat.session_report.' + r)
            if (!row) return 0
            const n = Number(JSON.parse(row.value))
            return Number.isFinite(n) ? n : 0
          }, 0),
        setReportAt: (r: string, at: number) =>
          withTeamDb((db: any) => {
            db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
              .run('team.chat.session_report.' + r, JSON.stringify(at), Date.now())
          }),
        announce: (r: string, text: string) => appendLine({ from: 'system', role: 'system', channel: r, text }),
        log: (m: string) => log('[session-report] ' + m)
      })
  })

  // ── autonomy poll (plugin main.mjs:327-610) ──
  const autonomyAdapters: Record<string, any> = { linear: createLinearSource() }
  const autonomyPrCommented = new Set<number>()
  const autonomyMergeAudited = new Set<number>()
  const autonomyInstance = (process.env.ORCA_USER_DATA_PATH || process.env.ORCA_APP_DATA || '')
    .split('/')
    .filter(Boolean)
    .pop() || 'orca'
  const ghPrCiSummary = (ticket: any) =>
    new Promise<any>((resolve) => {
      if (!ticket.pr_url) return resolve('không thu được (pr_url trống)')
      execFileCb('gh', ['pr', 'view', ticket.pr_url, '--json', 'statusCheckRollup'], { encoding: 'utf8', timeout: 20_000 }, (e, stdout) => {
        if (e) return resolve('không thu được (gh lỗi)')
        try {
          const rollup = JSON.parse(stdout).statusCheckRollup || []
          const c = { pass: 0, fail: 0, pending: 0 }
          for (const s of rollup) {
            const st = String((s && s.status) || (s && s.conclusion) || '').toUpperCase()
            if (st === 'SUCCESS') c.pass++
            else if (['FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED', 'ERROR', 'CANCELLED'].includes(st)) c.fail++
            else c.pending++
          }
          resolve(c)
        } catch {
          resolve('không thu được (JSON hỏng)')
        }
      })
    })
  const ghViewPrState = (ticket: any) =>
    new Promise((resolve, reject) => {
      if (!ticket.prUrl) return reject(new Error('ticket ' + ticket.identifier + ' thiếu pr_url'))
      execFileCb('gh', ['pr', 'view', ticket.prUrl, '--json', 'state'], { encoding: 'utf8', timeout: 20_000 }, (e, stdout) => {
        if (e) return reject(e)
        try {
          resolve(JSON.parse(stdout).result?.state || JSON.parse(stdout).state)
        } catch (parseError) {
          reject(parseError)
        }
      })
    })
  const ghPrGateInfo = (ticket: any) =>
    new Promise<any>((resolve) => {
      if (!ticket.prUrl) return resolve(null)
      execFileCb('gh', ['pr', 'view', ticket.prUrl, '--json', 'statusCheckRollup,reviews'], { encoding: 'utf8', timeout: 20_000 }, (e, stdout) => {
        if (e) return resolve(null)
        try {
          const j = JSON.parse(stdout).result || JSON.parse(stdout)
          const c = { pass: 0, fail: 0, pending: 0 }
          for (const s of j.statusCheckRollup || []) {
            const st = String((s && s.status) || (s && s.conclusion) || '').toUpperCase()
            if (st === 'SUCCESS') c.pass++
            else if (['FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED', 'ERROR', 'CANCELLED'].includes(st)) c.fail++
            else c.pending++
          }
          resolve({ rollup: c, reviews: (j.reviews || []).map((r: any) => String((r && r.state) || '').toUpperCase()) })
        } catch {
          resolve(null)
        }
      })
    })
  const autonomyPrReadyCommented = new Set<number>()
  const autonomyPrGateLogged = new Set<string>()
  const monitorPrs = (room: string) =>
    new Promise<{ merged?: any[] }>((resolve) => {
      let db: any = null
      withTeamDb((d: any) => {
        db = d
      })
      if (!db) return resolve({ merged: [] })
      pollPrStates(db, room, {
        viewPr: ghViewPrState,
        log,
        announce: (r: string, text: string) => appendLine({ from: 'system', role: 'system', channel: r, text: '✅ ' + text })
      })
        .then(async (out: any) => {
          for (const t of db.prepare("SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'pr_open'").all(room)) {
            if (autonomyPrCommented.has(t.id)) continue
            autonomyPrCommented.add(t.id)
            const text = buildPrCommentText({ identifier: t.identifier, title: t.title }, t.pr_url)
            void autonomyAdapters.linear
              .comment(t.issue_id, text)
              .catch((e: any) => log('[autonomy-pr] comment ' + t.identifier + ' lỗi: ' + ((e && e.message) || e)))
          }
          for (const t of db.prepare("SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'pr_open'").all(room)) {
            let decision: any = null
            try {
              decision = prGateDecision(await ghPrGateInfo({ prUrl: t.pr_url }))
            } catch (e: any) {
              decision = { action: 'wait', reason: 'gate: ' + ((e && e.message) || e) }
            }
            const gateKey = t.id + '|' + decision.action + '|' + decision.reason
            if (!autonomyPrGateLogged.has(gateKey)) {
              autonomyPrGateLogged.add(gateKey)
              log('[autonomy-pr] gate ' + t.identifier + ' → ' + decision.action + ' — ' + decision.reason)
            }
            if (decision.action === 'ready') {
              if (!autonomyPrReadyCommented.has(t.id)) {
                autonomyPrReadyCommented.add(t.id)
                const text = buildPrReadyText({ identifier: t.identifier, title: t.title }, t.pr_url)
                void autonomyAdapters.linear
                  .comment(t.issue_id, text)
                  .catch((e: any) => log('[autonomy-pr] ready comment ' + t.identifier + ' lỗi: ' + ((e && e.message) || e)))
              }
            } else if (decision.action === 'blocked') {
              const r = blockTicketForPr(db, t.id, decision.reason)
              log('[autonomy-pr] gate chặn ' + t.identifier + ' → ' + r.status + (r.notifyRoom ? ' (notify room)' : ''))
            }
          }
          for (const t of out.merged || []) {
            if (autonomyMergeAudited.has(t.id)) continue
            autonomyMergeAudited.add(t.id)
            void ghPrCiSummary(t)
              .then((ci) => autonomyAdapters.linear.comment(t.issueId, buildMergeAuditText(t, { instance: autonomyInstance, ci, prUrl: t.prUrl })))
              .catch((e: any) => log('[autonomy-pr] audit ' + t.identifier + ' lỗi: ' + ((e && e.message) || e)))
            void syncLinearTicketState(t, {
              room,
              commentText: buildLinearDoneComment(t, room),
              kvClaim: cronKvClaimSync,
              kvSet: cronKvSet,
              log
            })
          }
          if ((out.merged || []).length > 0) {
            try {
              const live = await livePanes()
              const activeRooms = new Set((await captainEntries()).filter((c) => live.has(c.pane)).map((c) => c.room))
              let sweepCandidatesSrc: any[] = []
              withTeamDb((d: any) => {
                sweepCandidatesSrc = d.prepare("SELECT id, worktree FROM rooms WHERE status = 'open'").all()
                for (const r of d.prepare("SELECT DISTINCT room FROM tickets WHERE archived_at = 0 AND status IN ('queued','planning','building','review','pr_open')").all()) activeRooms.add(r.room)
                for (const r of d.prepare('SELECT DISTINCT room FROM workers WHERE ended_at IS NULL').all()) activeRooms.add(r.room)
              })
              const candidates = selectSweepRooms({ rooms: sweepCandidatesSrc, activeRooms, keepPaths: [], rootAllow: join(homeDir(), 'orca', 'workspaces') })
              if (candidates.length > 0) {
                await sweepWorktrees({
                  candidates,
                  remove: (wt: string) =>
                    new Promise<void>((resolveRemove, rejectRemove) => {
                      execFileCb(orcaBin(), ['worktree', 'rm', '--worktree', 'path:' + wt], { timeout: 60_000, env: orcaCliEnv() }, (e, _so, se) =>
                        e
                          ? rejectRemove(new Error(String(se || '').trim().split('\n').filter(Boolean).pop() || e.message))
                          : resolveRemove()
                      )
                    }),
                  log
                })
              }
            } catch (e: any) {
              log('[worktree-sweep] lỗi tick: ' + ((e && e.message) || e))
            }
          }
          try {
            withTeamDb((d: any) => {
              archiveDoneTickets(d, room)
            })
          } catch (e: any) {
            log('[autonomy-pr] archive lỗi: ' + ((e && e.message) || e))
          }
          resolve(out)
        })
        .catch((e: any) => {
          log('[autonomy-pr] lỗi tick: ' + ((e && e.message) || e))
          resolve({ merged: [] })
        })
    })

  // ── cron loop (plugin main.mjs:831-961) — created AFTER spawnHeadlessCaptain ──
  const spawnHeadlessCaptain = async (room: string, ticket: any, at: number): Promise<void> => {
    let cwd = await roomWorktreeOf(room)
    if (!cwd || !existsSync(cwd)) {
      const out = await execCli(['worktree', 'list', '--json'])
      if (out) {
        try {
          const main = (JSON.parse(out).result.worktrees || []).find((w: any) => w.isMainWorktree)
          cwd = ((main && main.path) as string) || ''
        } catch {
          /* JSON hỏng → cwd rỗng → bỏ spawn */
        }
      }
    }
    if (!cwd || !existsSync(cwd)) {
      log('[autonomy-cron] room #' + room + ' không xác định được cwd — bỏ spawn ticket ' + ticket.identifier)
      return
    }
    const prompt = [
      'Xử lý 1 ticket chưa terminal cao nhất: sqlite3 đọc team-chat.db (bảng tickets, room #' + room + ') ticket id=' + ticket.id + ' identifier=' + ticket.identifier + ' + POLICY trong room #' + room + ' qua team-chat read (tự động ĐÃ DUYỆT, không cần hỏi)',
      '→ làm việc trong repo hiện tại → commit (KHÔNG đính Co-Authored-By AI) → tạo PR (KHÔNG bao giờ gh pr merge)',
      '→ cập nhật tickets DB (status + pr_url) → post 1 tin mốc vào room #' + room,
      '→ thoát.',
      'DB + settings derive từ env ORCA_USER_DATA_PATH/ORCA_APP_DATA (instance này, KHÔNG đụng instance khác).',
      autonomyBriefRules(),
      projectTechBlock(cwd),
      (() => {
        let rows: any[] = []
        withTeamDb((db: any) => {
          rows = db.prepare('SELECT sender, role, payload, ts FROM messages WHERE room = ? ORDER BY ts DESC, id DESC LIMIT 500').all(room).reverse()
        })
        return ceoProfileBlock(rows)
      })()
    ]
      .filter(Boolean)
      .join(' ')
    const { cmd, args } = buildCronSpawnCommand(resolveClaudeBin(), ['-p', prompt, '--dangerously-skip-permissions'])
    const child = execFileCb(cmd, args, { cwd, env: orcaCliEnv(), detached: true, stdio: 'ignore' } as any, () => {
      void clearInFlightIfOwner(cronInFlightRead, cronInFlightClear, room, at).catch(() => {})
    })
    child.unref()
    withTeamDb((db: any) => {
      db.prepare('UPDATE tickets SET attempts = attempts + 1, updated_at = ? WHERE id = ?').run(Date.now(), ticket.id)
    })
    log('[autonomy-cron] spawn claude -p ticket ' + ticket.identifier + ' cwd=' + cwd + ' pid=' + child.pid)
    void syncLinearTicketState(ticket, { linearState: 'In Progress', room, kvClaim: cronKvClaimSync, kvSet: cronKvSet, log })
  }

  const autonomyPoll = createAutonomyPoll({
    readSettings: (room: string) => readAutonomySettings(hostShim, room),
    intervalFor: async (room: string) => {
      try {
        const n = withTeamDbVal((db: any) => listTicketsByStates(db, room, ['building', 'review', 'pr_open']).length, 0)
        return n > 0 ? 2 * 60_000 : null
      } catch {
        return null
      }
    },
    fetchIssues:
      deps.fetchIssues ||
      (async ({ taskSource, updatedSince }: any) => {
        let credStreak = 0
        withTeamDb((db: any) => {
          const r = db.prepare('SELECT value FROM kv WHERE key = ?').get('autonomy.linear.failStreak')
          credStreak = r ? Number(r.value) || 0 : 0
        })
        if (credStreak >= 3 && taskSource.kind === 'linear') {
          log('[autonomy-poll] skip fetch — linear credential failStreak=' + credStreak + ' (đợi reconnect)')
          return []
        }
        const adapter = autonomyAdapters[taskSource.kind]
        if (!adapter) throw new Error('taskSource.kind chưa hỗ trợ: ' + taskSource.kind)
        return adapter.fetchIssues({ projectId: taskSource.projectId, stateIds: taskSource.stateIds, updatedSince })
      }),
    enqueue: ({ room, provider, issue }: any) =>
      new Promise((res) => {
        withTeamDb((db: any) => {
          ensureRoom(db, room)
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
    countActive: (room: string) => withTeamDbVal((db: any) => listActiveTickets(db, room).length, 0),
    listQueuedUnclaimed: async (room: string) => {
      const orchOut = await execCli(['orchestration', 'worker-list', '--json'])
      let orch: any[] = []
      if (orchOut) {
        try {
          orch = JSON.parse(orchOut).result.workers || []
        } catch {
          /* JSON hỏng → nguồn workers table thôi */
        }
      }
      let dbDispatches: string[] = []
      withTeamDb((db: any) => {
        dbDispatches = db
          .prepare("SELECT DISTINCT dispatch FROM workers WHERE dispatch IS NOT NULL AND dispatch <> '' AND ended_at IS NULL")
          .all()
          .map((r: any) => r.dispatch)
      })
      const known = new Set(dbDispatches)
      for (const w of orch) {
        const d = (w && (w.dispatchId || w.dispatch)) || ''
        if (d) known.add(d)
      }
      let out: any[] = []
      withTeamDb((db: any) => {
        out = listQueuedUnclaimedTickets(db, room, { activeDispatchIds: known.size > 0 ? [...known] : null })
      })
      return out
    },
    claimRewake: (room: string, tickets: any[]) => withTeamDbVal((db: any) => claimRewakeBatch(db, room, tickets), true),
    writeSettings: (room: string, s: any) => writeAutonomySettings(hostShim, room, s),
    wake: async (room: string, tickets: any[]) => {
      const s = await readAutonomySettings(hostShim, room)
      const postPolicy = withTeamDbVal((db: any) => claimRoomPolicyPosted(db, room), !autonomyPolicyPosted.has(room))
      if (postPolicy) {
        autonomyPolicyPosted.add(room)
        persistAutonomySets()
        await appendLine({ from: 'system', role: 'system', channel: room, text: autonomyPolicyText() }).catch(() => {})
      }
      const first = tickets && tickets[0]
      if (first) {
        const postTicket = withTeamDbVal((db: any) => claimTicketNotified(db, first.id), true)
        if (postTicket) {
          const text = ticketRoomMessage(first, { maxConcurrent: Number(s?.maxConcurrent) || 6 })
          const posted = await appendLine({ from: 'system', role: 'system', channel: room, text }).then(
            () => true,
            () => false
          )
          if (posted) {
            withTeamDb((db: any) => clearPendingAnnounce(db, first.id))
          } else {
            withTeamDb((db: any) => savePendingAnnounce(db, first.id, room, text))
            log('[autonomy] tin 🎟 append fail — pending retry ticket ' + first.id)
          }
        }
      }
      await wakeCaptainFor(room)
    },
    onIngest: (room: string) => {
      withTeamDb((db: any) => bumpCronRespawn(db, room))
      return autonomyCronLoop.cronTick(room, { force: true })
    },
    monitorPrs,
    observe: async (room: string, { fetched, newTickets, tickets }: any) => {
      const states = (tickets || []).map((t: any) => t.identifier + ':' + t.status).join(' ')
      await appendLine({
        from: 'system',
        role: 'system',
        channel: room,
        text: '🔄 poll: fetched ' + fetched + ' · mới ' + newTickets + ' · tickets [' + states + ']'
      }).catch(() => {})
    },
    listActive: (room: string) =>
      withTeamDbVal(
        (db: any) => listActiveTickets(db, room).map((t: any) => ({ identifier: t.identifier, status: t.status })),
        [] as any[]
      ),
    log
  })

  // Pending 🎟 retry (HOI-24 cụm 2a) — throttle 60s in tick runner.
  const retryPendingAnnounces = async () => {
    try {
      const rows = withTeamDbVal((db: any) => listPendingAnnounces(db), [] as any[])
      for (const p of rows) {
        const posted = await appendLine({ from: 'system', role: 'system', channel: p.room, text: p.text }).then(
          () => true,
          () => false
        )
        if (posted) withTeamDb((db: any) => clearPendingAnnounce(db, p.ticket_id))
      }
    } catch {
      /* best-effort */
    }
  }

  // ── watchdog (plugin main.mjs:712-822) ──
  const watchdog = createWatchdog({
    listWorkers: async (room: string) => {
      let out: any[] = []
      withTeamDb((db: any) => {
        out = db
          .prepare('SELECT pane, name, dispatch, hired_at FROM workers WHERE room = ? AND ended_at IS NULL')
          .all(room)
          .map((r: any) => ({ pane: r.pane, name: r.name, dispatch: r.dispatch, hiredAt: r.hired_at }))
      })
      const orchOut = await execCli(['orchestration', 'worker-list', '--json'])
      let orch: any[] = []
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
        withTeamDb((db: any) => {
          const since = Number.isFinite(opts.since) && (opts.since as number) > 0 ? (opts.since as number) : 0
          const row = sender
            ? db.prepare('SELECT MAX(ts) AS t FROM messages WHERE room = ? AND sender = ? AND ts > ?').get(room, sender, since)
            : db.prepare('SELECT MAX(ts) AS t FROM messages WHERE room = ?').get(room)
          res((row && row.t) || 0)
        })
      }),
    listBuildingTickets: (room: string) =>
      withTeamDbVal(
        (db: any) => db.prepare("SELECT identifier FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'building'").all(room),
        [] as any[]
      ),
    listStallTickets: (room: string) =>
      withTeamDbVal(
        (db: any) =>
          db
            .prepare(
              "SELECT id, identifier, status, dispatch_id AS dispatch, pr_url AS prUrl, updated_at AS updatedAt FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('building','review')"
            )
            .all(room),
        [] as any[]
      ),
    stallMsFor: async (room: string) => {
      const s = await readAutonomySettings(hostShim, room)
      const stall = Number(s?.stallMs)
      return Number.isFinite(stall) && stall >= 60_000 ? stall : 45 * 60_000
    },
    orchWorkers: (_room: string) =>
      new Promise<any[]>((res) => {
        execCli(['orchestration', 'worker-list', '--json']).then((o) => {
          try {
            res(JSON.parse(o).result.workers || [])
          } catch {
            res([])
          }
        })
      }),
    actDone: async (room: string, text: string, ticket: any) => {
      await appendLine({ from: 'system', role: 'system', channel: room, text })
      withTeamDb((db: any) => {
        db.prepare("UPDATE tickets SET status = 'review', updated_at = ? WHERE id = ? AND status = 'building'").run(Date.now(), ticket.id)
      })
    },
    respawnWorker: (_room: string, _ticket: any, w: any) =>
      new Promise<{ ok: boolean; detail?: string }>((res) => {
        execCli(['orchestration', 'worker-show', '--dispatch', w.dispatchId, '--json']).then((oShow) => {
          let runId = ''
          if (oShow) {
            try {
              runId = JSON.parse(oShow).result.runId || ''
            } catch {
              /* JSON hỏng */
            }
          }
          if (!runId) return res({ ok: false, detail: 'worker-show không có runId (dispatch rác/hết hạn)' })
          execCli(['orchestration', 'worker-start', '--retry-of', w.dispatchId, '--run', runId, '--json'], 60000).then((oStart) => {
            let started: any = null
            try {
              started = JSON.parse(oStart)
            } catch {
              return res({ ok: false, detail: 'worker-start JSON hỏng' })
            }
            if (!started || started.ok !== true) {
              return res({ ok: false, detail: (started && started.error && started.error.message) || 'worker-start từ chối' })
            }
            res({ ok: true, detail: (started.result && (started.result.dispatchId || started.result.terminal)) || '' })
          })
        })
      }),
    listDispatchTickets: (room: string) =>
      withTeamDbVal(
        (db: any) =>
          db
            .prepare('SELECT dispatch_id AS dispatch, identifier FROM tickets WHERE room = ? AND archived_at = 0 AND dispatch_id IS NOT NULL')
            .all(room),
        [] as any[]
      ),
    warn: (room: string, text: string) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    wake: (room: string) => wakeCaptainFor(room),
    kvGet: (key: string) => cronKvGet(key),
    kvSet: (key: string, value: unknown) => cronKvSet(key, value),
    kvClaim: (key: string, value: unknown) =>
      new Promise<boolean>((res) => {
        withTeamDb((db: any) => {
          const info = db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(key, String(value), Date.now())
          res(info.changes === 1)
        })
      }),
    preflightLinear: () =>
      new Promise<boolean>((resolve) => {
        execFileCb(orcaBin(), ['linear', 'list', '--limit', '1'], { timeout: 20_000, env: orcaCliEnv() }, (e) => resolve(!e))
      }),
    log: (m: string) => log('[watchdog] ' + m)
  })

  // ── captain respawn (plugin main.mjs:1033-1158) ──
  const claudeProjectsDir = join(process.env.CLAUDE_CONFIG_DIR || join(homeDir(), '.claude'), 'projects')
  const digTerminalHandle = (out: string): string => {
    const dig = (o: any): any => {
      if (typeof o === 'string') return o.startsWith('term_') ? o : null
      if (Array.isArray(o)) {
        for (const v of o) {
          const r = dig(v)
          if (r) return r
        }
        return null
      }
      if (o && typeof o === 'object') {
        for (const v of Object.values(o)) {
          const r = dig(v)
          if (r) return r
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
  const spawnResumeCaptain = async (room: string, cwd: string, sessionId: string): Promise<string> => {
    const out = await respawnExec(['terminal', 'create', '--worktree', 'path:' + cwd, '--command', 'claude --resume ' + sessionId, '--json'])
    const pane = digTerminalHandle(out)
    if (!pane) return ''
    void (async () => {
      const TUI_RE = /Claude Code|✻|╭|⏺|Esc to interrupt|no auto-accept/
      let ready = false
      for (let i = 0; i < 20 && !ready; i++) {
        const buf = await respawnExec(['terminal', 'read', '--terminal', pane], 15000)
        if (TUI_RE.test(buf.slice(-2000))) ready = true
        else await new Promise((r) => setTimeout(r, 3000))
      }
      const ack =
        'Bạn vừa được RESPAWN sau crash — session cũ đã resume (claude --resume). ' +
        'ACK room #' + room + ' bằng 1 tin team-chat, rồi tiếp tục xử lý tickets room theo HEARTBEAT rule (20-30 phút 1 tin). KHÔNG chờ lệnh CEO.'
      await respawnExec(['terminal', 'send', '--terminal', pane, '--text', ack, '--enter'], 15000)
      log('[respawn] room #' + room + ' resume ' + pane + (ready ? ' (TUI ready)' : ' (TUI chưa lên 60s — prompt có thể trượt)'))
    })()
    return pane
  }
  const captainRespawn = createCaptainRespawn({
    listCaptains: (room: string) =>
      withTeamDbVal(
        (db: any) => db.prepare("SELECT pane, worktree FROM workers WHERE name = 'captain' AND room = ? AND ended_at IS NULL").all(room),
        [] as any[]
      ),
    livePanes,
    hasActiveTickets: (room: string) =>
      withTeamDbVal(
        (db: any) => db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')").get(room).n,
        0
      ) > 0,
    cronBusy: (room: string) =>
      withTeamDbVal((db: any) => {
        const cutoff = Date.now() - 25 * 60_000
        const fl = db.prepare('SELECT value FROM kv WHERE key = ?').get('team.chat.autonomy.cron.inflight.' + room)
        if (fl && Number(fl.value) > cutoff) return true
        const claim = db
          .prepare("SELECT 1 FROM kv WHERE key LIKE 'team.chat.autonomy.cron.spawn.' || ? || '.%' AND updated_at > ? LIMIT 1")
          .get(room, cutoff)
        return Boolean(claim)
      }, false),
    readRoomSession: (room: string) =>
      withTeamDbVal((db: any) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('captain.session.' + room)
        if (!row) return null
        try {
          return JSON.parse(row.value)
        } catch {
          return null
        }
      }, null),
    writeRoomSession: (room: string, sess: unknown) =>
      withTeamDb((db: any) => {
        db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
          .run('captain.session.' + room, JSON.stringify(sess), Date.now())
      }),
    readPaneSession: (paneKey: string) =>
      withTeamDbVal((db: any) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('captain.session.pane.' + paneKey)
        if (!row) return null
        try {
          return JSON.parse(row.value)
        } catch {
          return null
        }
      }, null),
    paneIdentity: async (handle: string) => {
      const out = await respawnExec(['terminal', 'list', '--json'], 15000)
      try {
        const terms = JSON.parse(out).result.terminals || []
        const hit = terms.find(
          (t: any) => t.handle === handle || (handle && t.handle && (handle.startsWith(t.handle) || t.handle.startsWith(handle)))
        )
        return hit && hit.tabId && hit.leafId ? hit.tabId + ':' + hit.leafId : null
      } catch {
        return null
      }
    },
    sessionValid: (sessionId: string, cwd: string) => {
      try {
        return existsSync(join(claudeProjectsDir, encodeCwdProject(cwd), sessionId + '.jsonl'))
      } catch {
        return false
      }
    },
    resolveWorktree: (room: string) => roomWorktreeOf(room),
    claimRespawn: (room: string, bucket: string) => cronKvClaim('captain.respawn.claim.' + room + '.' + bucket),
    claimEscalate: (room: string, bucket: string) => cronKvClaim('captain.respawn.escalate.' + room + '.' + bucket),
    endCaptainRows: (room: string, keepPane: string) =>
      withTeamDbVal(
        (db: any) =>
          db
            .prepare("UPDATE workers SET ended_at = ? WHERE name = 'captain' AND room = ? AND ended_at IS NULL AND pane <> ?")
            .run(Date.now(), room, keepPane).changes,
        0
      ),
    putCaptainRow: (pane: string, room: string, worktree: string) =>
      withTeamDb((db: any) => {
        const r = upsertCaptainRow(db, pane, room, worktree)
        if (!r.ok) log('[respawn] chặn flip captain ' + pane + ': #' + r.currentRoom + ' → #' + room + ' (khoá room gốc)')
      }),
    spawnResume: (room: string, cwd: string, sessionId: string) => spawnResumeCaptain(room, cwd, sessionId),
    spawnFresh: async (room: string) => {
      try {
        const r = await wakeCaptainFor(room)
        return (r && r.terminalId) || (r && r.wt ? 'registered' : '')
      } catch (e: any) {
        log('[respawn] spawn fresh #' + room + ' lỗi: ' + ((e && e.message) || e))
        return ''
      }
    },
    warn: (room: string, text: string) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    postRoom: (room: string, text: string) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    log: (m: string) => log('[respawn] ' + m)
  })

  // Cron loop must exist before poll's onIngest references it at runtime.
  const autonomyCronLoop = createAutonomyCronLoop({
    decideTick: (deps.decideTick as any) || undefined,
    readSettings: (room: string) => readAutonomySettings(hostShim, room),
    readTickets: (room: string) =>
      withTeamDbVal(
        (db: any) =>
          db
            .prepare(
              "SELECT id, identifier, status, attempts, updated_at, created_at FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')"
            )
            .all(room),
        [] as any[]
      ),
    getEmpty: async (room: string) => Number(await cronKvGet('team.chat.autonomy.cron.empty.' + room)) || 0,
    setEmpty: (room: string, n: number) => cronKvSet('team.chat.autonomy.cron.empty.' + room, n),
    claimSpawn: (room: string, ticket: any) =>
      cronKvClaim('team.chat.autonomy.cron.spawn.' + room + '.' + ticket.id + ':' + ticket.updated_at),
    readInFlight: (room: string) => cronInFlightRead(room),
    markInFlight: (room: string, _ticket: any, at: number) => cronKvSet('team.chat.autonomy.cron.inflight.' + room, at),
    runCaptain:
      deps.runCaptain ||
      ((room: string, ticket: any, at: number) => spawnHeadlessCaptain(room, ticket, at)),
    markBlocked: (_room: string, ids: number[]) =>
      new Promise<void>((res) => {
        withTeamDb((db: any) => {
          const t = Date.now()
          for (const id of ids) {
            db.prepare("UPDATE tickets SET status='blocked', last_error='attempts cap 2 (autonomy-cron)', updated_at=? WHERE id=? AND status IN ('queued','planning','building','review')").run(t, id)
          }
          res()
        })
      }),
    postRoom: (room: string, text: string) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    clearCronState: (room: string) =>
      new Promise<void>((res) => {
        withTeamDb((db: any) => {
          db.prepare("DELETE FROM kv WHERE key LIKE 'team.chat.autonomy.cron.' || ? || '.%'").run(room)
          res()
        })
      }),
    readSleepAt: async (room: string) => Number(await cronKvGet('team.chat.autonomy.cron.sleep.' + room)) || 0,
    markCronSleep: (room: string, at: number) => cronKvSet('team.chat.autonomy.cron.sleep.' + room, at),
    clearSleep: (room: string) => cronKvDel('team.chat.autonomy.cron.sleep.' + room),
    readRespawnBumpAt: (room: string) => withTeamDbVal((db: any) => readCronRespawnAt(db, room), 0),
    log: (m: string) => log('[autonomy-cron] ' + m)
  })

  // ── wake slot consume (plugin main.mjs:1434-1542, wake action only) ──
  let lastCaptainCmdAt = 0
  const consumeWakeSlot = async (): Promise<void> => {
    let cc: unknown = null
    try {
      cc = await deps.bridge.get('team.chat.captainCmd')
    } catch {
      return
    }
    const value = unwrapStoredValue(cc)
    const req = value as { at?: number; action?: string; room?: string } | null | undefined
    if (!req || typeof req !== 'object' || typeof req.at !== 'number' || req.at === lastCaptainCmdAt) return
    if (req.action !== 'wake') return // adopt/release → plugin xử lý + tự clear
    lastCaptainCmdAt = req.at
    const room = normalizeChannel(String(req.room || 'general'))
    log('[wake] nhận lệnh wake room=' + room)
    const say = (text: string) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {})
    try {
      const entries = await captainEntries()
      const live = await livePanes()
      const alive = entries.find((c) => c.room === room && live.has(c.pane))
      if (alive) {
        log('[wake] captain #' + room + ' còn sống (' + alive.pane + ') — no-op')
        say('🔔 Captain #' + room + ' đang online — không spawn thêm.')
        await notify({ title: 'Wakii Team — Captain đang online', body: 'Captain #' + room + ' còn sống — không spawn thêm.' })
        await deps.bridge.set('team.chat.captainCmd', null)
        return
      }
      const r = await wakeCaptainFor(room)
      if (!r) {
        say('🔔 Captain #' + room + ' đang được đánh thức — bỏ qua lệnh trùng.')
        await notify({ title: 'Wakii Team — đang đánh thức', body: 'Captain #' + room + ' đang được đánh thức — bỏ qua lệnh trùng.' })
        await deps.bridge.set('team.chat.captainCmd', null)
        return
      }
      if ((r as any).error) {
        say('⚠ 🔔 Đánh thức Captain #' + room + ' THẤT BẠI (worktree ' + (r as any).wt + '): ' + (r as any).error)
      } else if ((r as any).floating) {
        say('🔔 Đã đánh thức Captain #' + room + ' trong Floating Workspace — chờ captain ACK (~1 phút).')
        await notify({
          title: 'Wakii Team — Captain đã online',
          body: 'Captain #' + room + ' nổi trong Floating Workspace (room không worktree) — không cần kéo tay.'
        })
      } else {
        say('🔔 Đã đánh thức Captain #' + room + ' trong worktree ' + (r as any).wt + ' — chờ captain ACK (~1 phút).')
        await notify({
          title: 'Wakii Team — Captain đã online',
          body: 'Terminal Captain gắn worktree ' + (r as any).wt + ' (room #' + room + '). Kéo tab vào floating workspace nếu muốn — router theo handle.'
        })
      }
    } catch (e: any) {
      log('[wake] lỗi: ' + ((e && e.message) || e))
      say('⚠ 🔔 Đánh thức Captain #' + room + ' lỗi: ' + ((e && e.message) || e))
    }
    await deps.bridge.set('team.chat.captainCmd', null).catch(() => undefined)
  }

  // ── room set + tick runner (plugin main.mjs:1784-1876 equivalents) ──
  const buildRoomSet = async (): Promise<Set<string>> => {
    const roomSet = new Set<string>()
    try {
      let rooms: Record<string, any> = {}
      withTeamDb((db: any) => {
        rooms = loadRoomsDb(db)
      })
      for (const r of Object.keys(rooms)) if (rooms[r].status !== 'deleted') roomSet.add(r)
    } catch {
      /* DB chưa init */
    }
    try {
      for (const line of readTailFromDb()) {
        try {
          const ch = JSON.parse(line).channel
          if (ch) roomSet.add(ch)
        } catch {
          /* skip dòng hỏng */
        }
      }
    } catch {
      /* tail fail → rooms DB thôi */
    }
    return roomSet
  }

  let lastPendingRetryAt = 0
  const runTick = async (): Promise<void> => {
    await consumeWakeSlot()
    const roomSet = await buildRoomSet()
    void autonomyPoll
      .pollTick(roomSet, { force: [] })
      .catch((e: any) => log('[autonomy] lỗi tick: ' + ((e && e.message) || e)))
    if (Date.now() - lastPendingRetryAt >= 60_000) {
      lastPendingRetryAt = Date.now()
      void retryPendingAnnounces().catch((e: any) => log('[autonomy-announce] lỗi tick: ' + ((e && e.message) || e)))
    }
    for (const r of roomSet) {
      try {
        const out = await watchdog.checkTick(r)
        if (out.warned) log('[watchdog] room #' + r + ' đã post ' + out.warned + ' tin ⚠️')
        if (out.acted) log('[watchdog] room #' + r + ' đã HÀNH ĐỘNG ' + out.acted + ' lần (DONE hộ/respawn)')
        const cr = await autonomyCronLoop.cronTick(r)
        if (cr.action === 'spawn') log('[autonomy-cron] room #' + r + ' spawn headless ticket ' + (cr as any).ticket?.identifier)
        const rs = await captainRespawn.checkTick(r)
        if (rs.action === 'respawn') log('[respawn] room #' + r + ' respawn captain (' + (rs as any).mode + ') pane ' + (rs as any).pane)
        else if (rs.action === 'error') log('[respawn] room #' + r + ' tick lỗi: ' + (rs as any).error)
      } catch (e: any) {
        log('[autonomy] lỗi room #' + r + ': ' + ((e && e.message) || e))
      }
    }
  }

  return {
    kv: {
      get: cronKvGet,
      set: cronKvSet,
      del: cronKvDel,
      claim: cronKvClaim,
      claimSpawn: (room: string, ticket: any) =>
        cronKvClaim('team.chat.autonomy.cron.spawn.' + room + '.' + ticket.id + ':' + ticket.updated_at)
    },
    wakeCaptainFor,
    autonomyPoll,
    watchdog,
    captainRespawn,
    autonomyCronLoop,
    consumeWakeSlot,
    buildRoomSet,
    runTick
  }
}

/** Unwrap the plugin host's storage.get envelope: `{value: {value: data}}` or `{value: data}`. */
function unwrapStoredValue(stored: unknown): unknown {
  const outer = stored as { value?: { value?: unknown } | unknown } | null
  if (!outer || typeof outer !== 'object') return undefined
  const inner = outer.value
  if (inner && typeof inner === 'object' && 'value' in (inner as Record<string, unknown>)) {
    return (inner as { value?: unknown }).value
  }
  return inner
}
