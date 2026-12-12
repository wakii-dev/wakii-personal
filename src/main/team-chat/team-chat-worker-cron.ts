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
import { markDispatchIntentClaimed } from './company-dispatch-service'
import { buildAuthorizeDispatch } from './team-chat-worker-cron-dispatch'
import { botSeats } from './bot-mention-prod'
import type { AutonomyWorkerDeps, TeamDbRow, TeamDb } from './team-chat-worker-autonomy-shared'
import {
  CLAIM_SILENT_TICKS,
  announceAlertOnce,
  bumpClaimSilentTicks,
  buildHeadlessDispatchId,
  resetClaimSilentTicks
} from './team-chat-worker-cron-alerts'
import type { CronKvPair } from './team-chat-worker-cron-alerts'

type CronSectionCtx = {  log: (m: string) => void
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
  // BO-003 — seam authorize dispatch (test inject fake; prod = wiring
  // dependency-reader + decideDispatch + service intent bên dưới).
  authorizeDispatch?: (
    room: string,
    ticket: TeamDbRow
  ) => Promise<{ allow: boolean; reason: string; intentId: string | null }>
  // BO-003 — seam mark intent claimed sau claim thắng (test inject fake).
  markIntentClaimed?: (intentId: string) => Promise<void>
  // GH#233 — seam post tin room cho fail-loud alerts (test inject fake;
  // prod mặc định appendLine system).
  postRoom?: (room: string, text: string) => Promise<unknown>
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
    // BO-001C — seam 1 nguồn: env ORCA_CHAT_PERMISSION_MODE (worker thread kế
    // thừa process.env từ TeamChatWorkerHost). Chỉ 'full-access' → bypass flag;
    // giá trị khác/absent → KHÔNG flag (fail-closed).
    const chatPermMode = process.env.ORCA_CHAT_PERMISSION_MODE || 'unset'
    const prompt = [
      `Xử lý 1 ticket chưa terminal cao nhất: sqlite3 đọc team-chat.db (bảng tickets, room #${room}) ticket id=${ticket.id} identifier=${ticket.identifier} + POLICY trong room #${room} qua team-chat read (chat permission mode=${chatPermMode} — chỉ tự bypass khi full-access, mode khác hỏi như prompt quyền yêu cầu)`,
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
    const claudeArgs = ['-p', prompt]
    if (chatPermMode === 'full-access') {
      claudeArgs.push('--dangerously-skip-permissions')
    }
    const { cmd, args } = buildCronSpawnCommand(resolveClaudeBin(), claudeArgs)
    // GH#233 — dispatch marker: monitoring + decideTick thấy được headless
    // spawn đang giữ ticket (không re-claim), chết thì marker được nhả ở callback.
    const dispatchId = buildHeadlessDispatchId(room, Number(ticket.id), at)
    const child = execFileCb(
      cmd,
      args,
      { cwd, env: orcaCliEnv(), detached: true, stdio: 'ignore' } as ExecFileOptions & {
        detached: boolean
      },
      () => {
        void clearInFlightIfOwner(cronInFlightRead, cronInFlightClear, room, at).catch(() => {})
        // GH#233 — nhả dispatch marker đúng của mình: session xong/chết →
        // ticket trả eligibility như cũ (chỉ xoá khi marker vẫn là của spawn này).
        withTeamDb((db: TeamDb) => {
          db.prepare('UPDATE tickets SET dispatch_id = NULL WHERE id = ? AND dispatch_id = ?').run(
            ticket.id,
            dispatchId
          )
        })
      }
    )
    child.unref()
    withTeamDb((db: TeamDb) => {
      db.prepare(
        'UPDATE tickets SET attempts = attempts + 1, dispatch_id = ?, updated_at = ? WHERE id = ?'
      ).run(dispatchId, Date.now(), ticket.id)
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
  const kv: CronKvPair = { cronKvGet, cronKvSet }
  const postRoom =
    ctx.postRoom ||
    ((room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }))
  const runCaptainBotHandoff = async (
    room: string,
    ticket: TeamDbRow,
    _at: number
  ): Promise<void> => {
    const botName = pickBotName(botSeats(room))
    if (!botName) {
      // GH#233 — fail-loud: fallback headless không còn im lặng, room biết ngay.
      if (await announceAlertOnce(kv, room, 'headless-fallback')) {
        void postRoom(
          room,
          `⚠️ Autonomy: room #${room} không có ghế bot hợp lệ — fallback spawn headless cho ticket ${ticket.identifier}.`
        ).catch(() => {})
      }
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
      // GH#233 — claim-rate 0: hand-off đã gửi mà ticket vẫn eligible chưa claim
      // → đếm tick nuốt, đủ 3 tick liên tiếp → ⚠️ room (dedupe TTL).
      const ticks = await bumpClaimSilentTicks(kv, room)
      if (ticks >= CLAIM_SILENT_TICKS && (await announceAlertOnce(kv, room, 'claim-silent'))) {
        void postRoom(
          room,
          `⚠️ Autonomy: room #${room} hand-off đã gửi nhưng 0 claim qua ${ticks} tick — ticket ${ticket.identifier} vẫn eligible, kiểm tra seat map/router.`
        ).catch(() => {})
      }
      log(
        `[autonomy-cron] bỏ qua hand-off trùng ticket ${ticket.identifier} stage ${ticket.status} (đã gửi, tick nuốt ${ticks}/${CLAIM_SILENT_TICKS})`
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
    // Hand-off mới gửi thành công → streak nuốt trước đó không còn liên tiếp.
    await resetClaimSilentTicks({ cronKvSet }, room)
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
              "SELECT id, identifier, status, priority, attempts, depends_on, updated_at, created_at FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')"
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
    // BO-003 — authorize seam: dependency snapshot (BO-002A reader, exec default
    // = prod wiring) → decideDispatch (BO-002B) → DispatchIntent persist. Reader
    // throw/timeout → snapshot unknown (không chết loop — loop catch bận).
    // resource_scope '[]': BO-001B resource scope wiring là package sau.
    authorizeDispatch: ctx.authorizeDispatch || buildAuthorizeDispatch(log),
    markIntentClaimed:
      ctx.markIntentClaimed ||
      (async (intentId: string) => {
        markDispatchIntentClaimed(intentId)
      }),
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
  return { spawnHeadlessCaptain, runCaptainBotHandoff, autonomyCronLoop }
}
