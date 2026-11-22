// Spam 🛑 18/11 + max-lines ratchet — spawn headless captain + cron-loop kv
// wiring tách từ team-chat-worker-poll.ts (439 dòng counted > 300). Move only,
// no behavior change; keys byte-identical plugin main.mjs:831-961.
import { existsSync } from 'node:fs'
import { execFile as execFileCb } from 'node:child_process'
import type { ExecFileOptions } from 'node:child_process'
import { withTeamDb, withTeamDbVal, readCronRespawnAt } from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { autonomyBriefRules } from './lib/autonomy-captain.mjs'
import { projectTechBlock } from './lib/project-tech.mjs'
import { ceoProfileBlock } from './lib/autonomy-ceo-profile.mjs'
import { syncLinearTicketState } from './lib/linear-state.mjs'
import {
  createAutonomyCronLoop,
  resolveClaudeBin,
  buildCronSpawnCommand,
  clearInFlightIfOwner
} from './lib/autonomy-cron-loop.mjs'
import { orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { readBuiltinAutonomySettings } from './builtin-autonomy-settings'
import {
  AUTONOMY_SENDER,
  autonomyHandoffText,
  autonomyRunMode,
  pickBotName
} from './lib/autonomy-handoff.mjs'
import { createRelationsReader } from './lib/autonomy-relations.mjs'
import { botSeats } from './bot-mention-prod'
import type { AutonomyWorkerDeps, TeamDbRow, TeamDb } from './team-chat-worker-autonomy-shared'

type CronSectionCtx = {
  log: (m: string) => void
  hostShim: { call: (method: string, params?: unknown) => Promise<unknown> }
  execCli: (args: string[], timeoutMs?: number) => Promise<string>
  roomWorktreeOf: (room: string) => Promise<string>
  cronKvClaimSync: (key: string) => boolean
  cronKvSet: (key: string, val: unknown) => Promise<void>
  cronInFlightRead: (room: string) => Promise<{ at: number } | null>
  cronInFlightClear: (room: string) => Promise<void>
  cronKvGet: (key: string) => Promise<string | null>
  cronKvDel: (key: string) => Promise<void>
  cronKvClaim: (key: string) => Promise<boolean>
  decideTick?: AutonomyWorkerDeps['decideTick']
  runCaptain?: AutonomyWorkerDeps['runCaptain']
  readBlockedBy?: (tickets: TeamDbRow[]) => Promise<Record<string, string[]>>
}

export function createCronSection(ctx: CronSectionCtx) {
  const {
    log,
    execCli,
    roomWorktreeOf,
    cronKvClaimSync,
    cronKvSet,
    cronInFlightRead,
    cronInFlightClear,
    cronKvGet,
    cronKvDel,
    cronKvClaim
  } = ctx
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

  // Autonomy v2 SLICE 2 — hand-off bot-driven: claim xong post tin
  // from=autonomy '@<bot> nhiệm vụ <identifier> id=<ticketId>' vào room —
  // router whitelist sender autonomy kích bot theo seat map. Không ghế bot →
  // fallback spawnHeadlessCaptain (v1). env ORCA_AUTONOMY_V1_SPAWN=1 → luôn v1.
  const runCaptainBotHandoff = async (
    room: string,
    ticket: TeamDbRow,
    _at: number
  ): Promise<void> => {
    const botName = pickBotName(botSeats(room))
    if (!botName) {
      log(
        `[autonomy-cron] room #${room} không có ghế bot — fallback spawn headless ticket ${ticket.identifier}`
      )
      return spawnHeadlessCaptain(room, ticket, _at)
    }
    // HOI-78 follow-up — dedupe hand-off: marker kv theo ticket+status. Ticket
    // bot-driven không có dispatch_id (claim qua bin) → decideTick coi review/
    // pr_open là eligible → re-hand-off cùng stage mỗi tick khi captain offline
    // (3 lần ngày 22/11: HOI-72/77/78 đều nhận hand-off trùng). Marker theo
    // stage: chain sau này chuyển stage (review→warden) vẫn phát đúng 1 lần.
    const handoffKey = `team.chat.autonomy.handoff.${room}.${ticket.id}:${ticket.status}`
    const already = await cronKvGet(handoffKey)
    if (already) {
      log(
        `[autonomy-cron] bỏ qua hand-off trùng ticket ${ticket.identifier} stage ${ticket.status} (đã gửi)`
      )
      return
    }
    await appendLine({
      from: AUTONOMY_SENDER,
      role: 'autonomy',
      channel: room,
      text: autonomyHandoffText(ticket, botName, room)
    })
    // HOI-76: hand-off → timeline event (tin @bot vẫn post — router cần; event
    // chỉ để vòng đời ticket gom 1 chỗ, không ai phải grep tin rời)
    withTeamDb((db: TeamDb) => {
      db.prepare(
        "INSERT INTO events (kind, room, pane, payload, ts) VALUES ('ticket.timeline', ?, NULL, ?, ?)"
      ).run(
        room,
        JSON.stringify({ ticket: ticket.identifier, stage: 'handoff', actor: botName }),
        Date.now()
      )
    })
    log(`[autonomy-cron] hand-off ticket ${ticket.identifier} → @${botName} room #${room}`)
    await cronKvSet(handoffKey, Date.now())
    void syncLinearTicketState(ticket, {
      linearState: 'In Progress',
      room,
      kvClaim: cronKvClaimSync,
      kvSet: cronKvSet,
      log
    })
  }

  // Cron loop must exist before poll's onIngest references it at runtime.
  const autonomyCronLoop = createAutonomyCronLoop({
    decideTick: ctx.decideTick || undefined,
    readSettings: (room: string) => readBuiltinAutonomySettings(room),
    readTickets: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "SELECT id, identifier, status, priority, attempts, updated_at, created_at FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')"
            )
            .all(room),
        [] as TeamDbRow[]
      ),
    // SLICE 3 — DAG nạp tại caller qua orca CLI (TTL cache 5' trong reader);
    // test/dev-pilot inject đè.
    readBlockedBy:
      ctx.readBlockedBy || (async (tickets: TeamDbRow[]) => createRelationsReader()(tickets)),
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
      ((room, ticket, at) =>
        autonomyRunMode(process.env) === 'legacy'
          ? spawnHeadlessCaptain(room, ticket, at)
          : runCaptainBotHandoff(room, ticket, at)),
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
    // Dedupe bền tin off/disband (spam 🛑 18/11). Key 'cron.announced.<room>'
    // né pattern xoá của clearCronState ('cron.<room>.%') — sống qua episode.
    // cronKvSet String() hoá value (worker-runtime.ts) — object phải JSON
    // stringify ở đây, không thì readAnnounce nhận '[object Object]' → dedupe
    // chết (đo DB 18/11: 268 tin/13 room gap 420s).
    readAnnounce: async (room: string) => {
      const raw = (await cronKvGet(`team.chat.autonomy.cron.announced.${room}`)) as string | null
      if (!raw) {
        return null
      }
      try {
        const entry = JSON.parse(raw) as { kind?: unknown; at?: unknown }
        return typeof entry.kind === 'string' && typeof entry.at === 'number'
          ? { kind: entry.kind, at: entry.at }
          : null
      } catch {
        return null
      }
    },
    writeAnnounce: (room: string, entry: { kind: string; at: number }) =>
      cronKvSet(`team.chat.autonomy.cron.announced.${room}`, JSON.stringify(entry)),
    clearAnnounce: (room: string) => cronKvDel(`team.chat.autonomy.cron.announced.${room}`),
    log: (m: string) => log(`[autonomy-cron] ${m}`)
  })
  return { spawnHeadlessCaptain, autonomyCronLoop }
}
