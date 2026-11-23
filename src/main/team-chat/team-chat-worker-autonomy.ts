// HOI-59 SF-3 — builtin autonomy consumers for the team-chat worker thread.
// Re-wires wake / watchdog / captain-respawn / autonomy poll + cron loop out of
// the plugin worker tick (resources/team-chat-kit/main.mjs — đã retire, tick builtin là nguồn duy nhất)
// into this builtin host, gated by ORCA_TEAM_CHAT_BUILTIN !== '0' (default ON,
// opt-out ='0') at the host level.
// KV CLAIM KEYS ARE BYTE-IDENTICAL to the plugin (main.mjs:940/1132/1133):
//   team.chat.autonomy.cron.spawn.<room>.<ticketId>:<updatedAt>  (INSERT OR IGNORE)
//   team.chat.autonomy.cron.inflight.<room>                      (25' TTL)
//   captain.respawn.claim.<room>.<bucket> / .escalate.<room>.<bucket> (15' bucket)
// so the plugin host and this builtin host racing on the same team-chat.db can
// never double-spawn. Electron-free: reached by the worker entry.
// Section modules (runtime/pr/poll/watchdog) split out for max-lines — glue +
// public surface live here; move only, no behavior change.
import { withTeamDb, loadRoomsDb } from './lib/team-db.mjs'
import { appendLine, normalizeChannel } from './lib/bus.mjs'
import { readTailFromDb } from './lib/team-db-message-pages.mjs'
import {
  unwrapStoredValue,
  type AutonomyWorkerDeps,
  type TeamDbRow,
  type TeamDb
} from './team-chat-worker-autonomy-shared'
import { createWorkerRuntime } from './team-chat-worker-runtime'
import { createPrSection } from './team-chat-worker-pr'
import { createWatchdogSection } from './team-chat-worker-watchdog'
import { createPollSection } from './team-chat-worker-poll'
import { createCaptainCmdSection } from './team-chat-worker-captain-cmd-section'
import { migratePluginAutonomyToBuiltin } from './builtin-autonomy-settings'

export type { AutonomyCliRun, AutonomyWorkerDeps } from './team-chat-worker-autonomy-shared'

export function createAutonomyWorker(deps: AutonomyWorkerDeps) {
  const rt = createWorkerRuntime(deps)
  // Bug 18/11 — migrate 1 lần plugin storage → builtin store lúc worker start
  // (flag kv team.chat.autonomy.migrated chống re-run); host chết thì lần
  // start kế thử lại. Fire-and-forget, không chặn tick đầu.
  void migratePluginAutonomyToBuiltin(rt.hostShim).catch(() => {})
  const {
    log,
    notify,
    execCli,
    hostShim,
    cronKvGet,
    cronKvSet,
    cronKvDel,
    cronKvClaim,
    cronKvClaimSync,
    cronInFlightRead,
    cronInFlightClear,
    roomWorktreeOf,
    livePanes,
    captainEntries,
    autonomyPolicyPosted,
    persistAutonomySets,
    wakeCaptainFor
  } = rt
  const pr = createPrSection({
    log,
    livePanes,
    captainEntries,
    cronKvClaimSync,
    cronKvSet
  })
  const wd = createWatchdogSection({
    log,
    cliRun: rt.cliRun,
    execCli,
    hostShim,
    livePanes,
    wakeCaptainFor,
    roomWorktreeOf,
    cronKvGet,
    cronKvSet,
    cronKvClaim
  })
  const pollSection = createPollSection({
    log,
    execCli,
    hostShim,
    wakeCaptainFor,
    roomWorktreeOf,
    cronKvClaimSync,
    cronKvSet,
    cronInFlightRead,
    cronInFlightClear,
    cronKvGet,
    cronKvDel,
    cronKvClaim,
    autonomyPolicyPosted,
    persistAutonomySets,
    autonomyAdapters: pr.autonomyAdapters,
    monitorPrs: pr.monitorPrs,
    fetchIssues: deps.fetchIssues,
    decideTick: deps.decideTick,
    runCaptain: deps.runCaptain
  })
  // ── HOI-20 seam pollNow: IPC handler ghi slot `team.chat.autonomy.pollNow`
  // {at, room?} (src/main/ipc/team-chat.ts); entry at mới hơn mốc → force poll
  // đúng 1 lần (signals.force reset throttle toàn cục trong autonomy-poll),
  // rồi tiêu (mốc lastPollNowAt + clear slot — không re-force mỗi tick). ──
  let lastPollNowAt = 0
  const consumePollNowSlot = async (): Promise<boolean> => {
    let raw: unknown = null
    try {
      raw = await deps.bridge.get('team.chat.autonomy.pollNow')
    } catch {
      return false
    }
    const value = unwrapStoredValue(raw)
    const entry = value as { at?: number; room?: string } | null | undefined
    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.at !== 'number' ||
      entry.at === lastPollNowAt
    ) {
      return false
    }
    lastPollNowAt = entry.at
    await deps.bridge.set('team.chat.autonomy.pollNow', null).catch(() => undefined)
    return true
  }

  // ── captainCmd slot consume (plugin main.mjs:1434-1542 parity) — Bug 18/11:
  // plugin tick vẫn chạy riêng nhưng khi builtin ON đã nhả consumer captainCmd
  // (main.mjs:1436-1444) — wake/adopt/release phải do builtin xử lý hết. ──
  const captainCmd = createCaptainCmdSection({ log, cliRun: rt.cliRun, livePanes })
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
    if (
      !req ||
      typeof req !== 'object' ||
      typeof req.at !== 'number' ||
      req.at === lastCaptainCmdAt
    ) {
      return
    }
    lastCaptainCmdAt = req.at
    if (req.action !== 'wake') {
      // adopt/release — registration thuần qua DB workers (section plugin parity)
      await captainCmd
        .consumeCaptainCmd(req as { action: string; room?: string; pane?: string })
        .catch(() => {})
      await deps.bridge.set('team.chat.captainCmd', null).catch(() => undefined)
      return
    }
    const room = normalizeChannel(String(req.room || 'general'))
    log(`[wake] nhận lệnh wake room=${room}`)
    const say = (text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {})
    try {
      const entries = await captainEntries()
      const live = await livePanes()
      const alive = entries.find((c) => c.room === room && live.has(c.pane))
      if (alive) {
        log(`[wake] captain #${room} còn sống (${alive.pane}) — no-op`)
        say(`🔔 Captain #${room} đang online — không spawn thêm.`)
        await notify({
          title: 'Wakii Team — Captain đang online',
          body: `Captain #${room} còn sống — không spawn thêm.`
        })
        await deps.bridge.set('team.chat.captainCmd', null)
        return
      }
      const r = await wakeCaptainFor(room)
      if (!r) {
        say(`🔔 Captain #${room} đang được đánh thức — bỏ qua lệnh trùng.`)
        await notify({
          title: 'Wakii Team — đang đánh thức',
          body: `Captain #${room} đang được đánh thức — bỏ qua lệnh trùng.`
        })
        await deps.bridge.set('team.chat.captainCmd', null)
        return
      }
      const wakeRow = r as { error?: unknown; floating?: boolean; wt?: string }
      if (wakeRow.error) {
        say(`⚠ 🔔 Đánh thức Captain #${room} THẤT BẠI (worktree ${wakeRow.wt}): ${wakeRow.error}`)
      } else if (wakeRow.floating) {
        say(
          `🔔 Đã đánh thức Captain #${room} trong Floating Workspace — chờ captain ACK (~1 phút).`
        )
        await notify({
          title: 'Wakii Team — Captain đã online',
          body: `Captain #${room} nổi trong Floating Workspace (room không worktree) — không cần kéo tay.`
        })
      } else {
        say(
          `🔔 Đã đánh thức Captain #${room} trong worktree ${wakeRow.wt} — chờ captain ACK (~1 phút).`
        )
        await notify({
          title: 'Wakii Team — Captain đã online',
          body: `Terminal Captain gắn worktree ${wakeRow.wt} (room #${room}). Kéo tab vào floating workspace nếu muốn — router theo handle.`
        })
      }
    } catch (e: unknown) {
      log(`[wake] lỗi: ${(e as { message?: unknown })?.message || e}`)
      say(`⚠ 🔔 Đánh thức Captain #${room} lỗi: ${(e as { message?: unknown })?.message || e}`)
    }
    await deps.bridge.set('team.chat.captainCmd', null).catch(() => undefined)
  }

  // ── room set + tick runner (plugin main.mjs:1784-1876 equivalents) ──
  const buildRoomSet = async (): Promise<Set<string>> => {
    const roomSet = new Set<string>()
    try {
      let rooms: Record<string, TeamDbRow> = {}
      withTeamDb((db: TeamDb) => {
        rooms = loadRoomsDb(db)
      })
      for (const r of Object.keys(rooms)) {
        if (rooms[r].status !== 'deleted') {
          roomSet.add(r)
        }
      }
    } catch {
      /* DB chưa init */
    }
    try {
      for (const line of readTailFromDb()) {
        try {
          const ch = JSON.parse(line).channel
          if (ch) {
            roomSet.add(ch)
          }
        } catch {
          /* skip dòng hỏng */
        }
      }
    } catch {
      /* tail fail → rooms DB thôi */
    }
    return roomSet
  }
  const autonomyPoll = pollSection.autonomyPoll
  const watchdog = wd.watchdog
  const captainRespawn = wd.captainRespawn
  const autonomyCronLoop = pollSection.autonomyCronLoop
  const retryPendingAnnounces = pollSection.retryPendingAnnounces
  let lastPendingRetryAt = 0
  const runTick = async (): Promise<void> => {
    await consumeWakeSlot()
    const forcePollNow = await consumePollNowSlot()
    const roomSet = await buildRoomSet()
    void autonomyPoll
      .pollTick(roomSet, { force: forcePollNow })
      .catch((e: unknown) =>
        log(`[autonomy] lỗi tick: ${(e as { message?: unknown })?.message || e}`)
      )
    if (Date.now() - lastPendingRetryAt >= 60_000) {
      lastPendingRetryAt = Date.now()
      void retryPendingAnnounces().catch((e: unknown) =>
        log(`[autonomy-announce] lỗi tick: ${(e as { message?: unknown })?.message || e}`)
      )
    }
    for (const r of roomSet) {
      try {
        const out = await watchdog.checkTick(r)
        if (out.warned) {
          log(`[watchdog] room #${r} đã post ${out.warned} tin ⚠️`)
        }
        if (out.acted) {
          log(`[watchdog] room #${r} đã HÀNH ĐỘNG ${out.acted} lần (DONE hộ/respawn)`)
        }
        const cr = await autonomyCronLoop.cronTick(r)
        if (cr.action === 'spawn') {
          const crSpawn = (cr as { ticket?: { identifier?: unknown } }).ticket
          log(`[autonomy-cron] room #${r} spawn headless ticket ${crSpawn?.identifier}`)
        }
        const rs = await captainRespawn.checkTick(r)
        if (rs.action === 'respawn') {
          const rr = rs as { mode?: unknown; pane?: unknown }
          log(`[respawn] room #${r} respawn captain (${rr.mode}) pane ${rr.pane}`)
        } else if (rs.action === 'error') {
          const err = (rs as { error?: unknown }).error
          log(`[respawn] room #${r} tick lỗi: ${err}`)
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e)
        log(`[autonomy] lỗi room #${r}: ${msg}`)
      }
    }
  }

  return {
    kv: {
      get: cronKvGet,
      set: cronKvSet,
      del: cronKvDel,
      claim: cronKvClaim,
      claimSpawn: (room: string, ticket: { id: number | string; updated_at: number | string }) =>
        cronKvClaim(`team.chat.autonomy.cron.spawn.${room}.${ticket.id}:${ticket.updated_at}`)
    },
    wakeCaptainFor,
    autonomyPoll,
    watchdog,
    captainRespawn,
    autonomyCronLoop,
    consumeWakeSlot,
    consumePollNowSlot,
    buildRoomSet,
    runTick
  }
}
