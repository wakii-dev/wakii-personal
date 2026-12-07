// HOI-25 Slice 1 — headless cron loop IN-PROCESS (CEO duyệt design 14/11,
// [PLAN] weaver duyệt Captain 14/11): wire decideTick vào vòng tick 2s của
// plugin host (cùng loop captainReprompt/watchdog) thay vì crontab — plugin
// host đã sống, decideTick thuần rẻ, không drift PATH/env của cron. Module
// thuần DI (pattern captain-reprompt.mjs): mọi seam inject — main.mjs nối
// SQL kv/team-chat + spawn claude -p; test mock hết.
//
// Nhịp: cronIntervalMs 7 phút/room (đúng design cron 7') — throttle closure
// per room, tick 2s là rẻ. Kill switch kép (decideTick): off (enabled=false)
// hoặc disband (empty≥3) → clearCronState + 1 tin tổng kết room, loop room
// đó tự ngừng (không state nào còn để chạy tiếp).
//
// Guard double-run 2 lớp (2 host cùng DB chỉ 1 runner):
//   (a) claimSpawn — kv INSERT OR IGNORE theo ticketId:updatedAt, nguyên tử
//       như claimRewakeBatch; thua claim → host kia đã spawn.
//   (b) spawn-in-flight kv timestamp, expire inFlightMs 25' — CHỈ chặn spawn
//       MỚI (duyệt Captain: không giết session đang chạy — loop không kill);
//       quá hạn → cho spawn mới (session chết im không kẹt vĩnh viễn).
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { decideTick as decideTickDefault } from './autonomy-cron-decide.mjs'

// HOI-57 seam 2 (P1 review): chỉ tin CỦA NGƯỜI (owner/captain/worker) mới đánh
// thức cron ngủ — tin system tự sinh từ cron/poll/watchdog; bump cho hệ tạo
// cycle disband→fetch→🔄→bump→thức→disband vô hạn (~28'). Thuần để test.
export function shouldBumpRespawn(msg) {
  return Boolean(msg && msg.channel && msg.role !== 'system')
}

export function createAutonomyCronLoop({
  decideTick = decideTickDefault, // inject để test/dev-pilot tự PASS settings/tickets
  readSettings, // async (room) => settings đã normalize (autonomy-settings.mjs)
  readTickets, // async (room) => tickets ACTIVE_STATES (id, identifier, status, attempts, updated_at…)
  getEmpty, // async (room) => number — vòng trống hiện tại (kv)
  setEmpty, // async (room, n) => void
  claimSpawn, // async (room, ticket) => bool — claim kv nguyên tử
  readInFlight, // async (room) => {at}|null — kv spawn-in-flight
  markInFlight, // async (room, ticket, at) => void
  runCaptain, // async (room, ticket) => void — spawn claude -p headless
  markBlocked, // async (room, ids[]) => void — attempts cap → blocked
  postRoom, // async (room, text) => void — 1 tin tổng kết
  clearCronState, // async (room) => void — xóa kv prefix cron của room
  // HOI-57 seam 2 — cron ngủ sau disband: chỉ thức khi bump respawn (ticket/tin
  // mới) mới hơn mốc sleep. No-op mặc định = hành vi cũ (không ngủ).
  readSleepAt = async () => 0, // async (room) => number|0 — mốc sleep
  markCronSleep = async () => {}, // async (room, at) => void
  clearSleep = async () => {}, // async (room) => void
  readRespawnBumpAt = async () => 0, // async (room) => number|0 — mốc bump
  // Spam '🛑 settings tắt' 18/11 — dedupe bền tin off/disband: kv per-room
  // {kind, at}. Throttle 7' in-memory chỉ chẹn trong cửa sổ instance — 'off'
  // lặp mỗi 7' vô hạn (đo DB 18/11: 21 tin/room gap ~420s). Seams không wire
  // (host cũ) → hành vi cũ, không crash.
  readAnnounce = async () => null, // async (room) => {kind, at}|null
  writeAnnounce = async () => {}, // async (room, {kind, at}) => void
  clearAnnounce = async () => {}, // async (room) => void
  // Autonomy v2 SLICE 3 — DAG nạp TẠI CALLER: chỉ gọi khi room còn ticket
  // queued (không đụng GraphQL/CLI khi không có việc mới); decideTick thuần
  // chỉ nhận map ticketId → [blockerIdentifier] đã tính sẵn.
  readBlockedBy = async () => ({}), // async (tickets) => Record<ticketId, string[]>
  // BO-003 seam authorize (plan §16.3 authorize → intent → claim → run): quyết
  // định dispatch + DispatchIntent persist TRƯỚC claimSpawn. Undefined (host
  // cũ) → hành vi cũ byte-identical. Throw trong seam → coi busy, loop sống.
  authorizeDispatch, // async (room, ticket) => {allow, reason, intentId}|null
  // BO-003 — mark intent claimed SAU claim thắng (best-effort: lỗi chỉ log,
  // intent mồ côi vẫn giữ audit trail).
  markIntentClaimed = async () => {}, // async (intentId) => void
  announceTtlMs = 60 * 60_000, // post lại cùng kind sau TTL (nhắc lại 1h/lần)
  log = () => {},
  now = Date.now,
  cronIntervalMs = 7 * 60_000,
  inFlightMs = 25 * 60_000,
  maxEmpty = 3,
  maxAttempts = 2
}) {
  const lastRunAt = new Map() // room → ms lần decide cuối (throttle 7'/room)

  // Fix ngâm queue (CEO directive 15/11): force=true bỏ throttle 7' (ingest
  // ticket mới → tick NGAY) nhưng vẫn qua in-flight/claim guard ở nhánh spawn.
  const cronTick = async (room, { force = false } = {}) => {
    // HOI-57 seam 2 — đang ngủ: thức khi bump respawn mới hơn mốc sleep (ticket
    // ingest / tin owner) — chặn spam 🏖 lặp sau disband (clearCronState xoá kv
    // counter → emptyCount về 0 → disband lại). force param OR force-wake.
    // CEO 18/11: bật lại settings (enabled:true) cũng phải thức — disband cũ
    // ghi sleep kv không ai clear, bump không xảy ra (poll chưa ingest) →
    // decideTick không bao giờ chạy room dù enabled (đo kv orca-dev).
    let settings = null
    const sleepAt = await readSleepAt(room)
    if (sleepAt) {
      const bumpAt = await readRespawnBumpAt(room)
      settings = await readSettings(room)
      if (bumpAt > sleepAt || Boolean(settings && settings.enabled)) {
        await clearSleep(room)
        force = true
        log(`room #${room} wake (respawn bump)`)
      } else {
        return { action: 'sleep' }
      }
    }
    const last = lastRunAt.get(room) || 0
    if (!force && now() - last < cronIntervalMs) {
      return { action: 'throttled' }
    }
    lastRunAt.set(room, now())

    if (!settings) {
      settings = await readSettings(room)
    }
    const tickets = await readTickets(room)
    const emptyCount = await getEmpty(room)
    // SLICE 3 — DAG chỉ nạp khi còn ticket queued (ticket mới chờ claim);
    // decideTick thuần nhận kết quả, không network. Reader fail (Linear
    // CLI/GraphQL lỗi, parse rỗng) → DAG rỗng lần này, KHÔNG được chết loop
    // (22/11: readBlockedBy nổ → cronTick chết đứng, autonomy ngừng claim).
    let blockedBy = {}
    if (tickets.some((t) => t && t.status === 'queued')) {
      try {
        blockedBy = await readBlockedBy(tickets)
      } catch (err) {
        log(`readBlockedBy fail — DAG rỗng lần này: ${err && err.message}`)
      }
    }
    const decision = decideTick({ settings, tickets, emptyCount, maxEmpty, maxAttempts, blockedBy })
    log(`room #${room} decideTick → ${decision.action}`)

    // settings bật lại (mọi action khác off/disband) → xoá mốc announce để
    // episode tắt kế tiếp post 🛑 mới.
    if (decision.action !== 'off' && decision.action !== 'disband') {
      await clearAnnounce(room)
    }
    // 1 tin tổng kết per kind-episode: post chỉ khi đổi kind hoặc quá TTL.
    const shouldAnnounce = async (kind) => {
      const prev = await readAnnounce(room)
      if (
        prev &&
        prev.kind === kind &&
        typeof prev.at === 'number' &&
        now() - prev.at < announceTtlMs
      ) {
        return false
      }
      await writeAnnounce(room, { kind, at: now() })
      return true
    }

    if (decision.action === 'off') {
      await clearCronState(room)
      if (await shouldAnnounce('off')) {
        await postRoom(
          room,
          '🛑 Autonomy cron: settings tắt (enabled=false) — dọn state cron xong, loop ngừng.'
        )
      }
      return { action: 'off' }
    }
    if (decision.action === 'scope-empty') {
      return { action: 'scope-empty' } // config chưa điền — giữ state
    }
    if (decision.action === 'idle') {
      await setEmpty(room, decision.emptyCount)
      return { action: 'idle', emptyCount: decision.emptyCount }
    }
    if (decision.action === 'disband') {
      if (decision.blockedIds && decision.blockedIds.length) {
        await markBlocked(room, decision.blockedIds)
      }
      await clearCronState(room)
      if (await shouldAnnounce('disband')) {
        await postRoom(
          room,
          `🏖 Autonomy cron: đủ ${maxEmpty} vòng trống — tự giải tán, dọn state cron xong.`
        )
      }
      // HOI-57 seam 2: ghi mốc sleep SAU clearCronState — tick kế ngủ yên, chỉ
      // thức qua bump respawn (key sống qua disband).
      await markCronSleep(room, now())
      log(`room #${room} sleep`)
      return { action: 'disband' }
    }
    if (decision.action === 'spawn') {
      // (b) in-flight còn tươi → KHÔNG spawn mới (session claude đang chạy
      // không bị đụng — loop không có đường kill).
      const fl = await readInFlight(room)
      if (fl && typeof fl.at === 'number' && now() - fl.at < inFlightMs) {
        log(`room #${room} spawn-in-flight còn tươi → bỏ qua (chặn spawn MỚI)`)
        return { action: 'busy', reason: 'in-flight' }
      }
      // (a) claim nguyên tử — thua = host khác vừa spawn cùng ticket.
      // BO-003: authorize TRƯỚC claim (intent persisted dù claim thua — audit
      // trail quyết định, ticket giữ eligibility khi deny).
      let verdict = null
      if (authorizeDispatch) {
        try {
          verdict = await authorizeDispatch(room, decision.ticket)
        } catch (err) {
          log(`authorizeDispatch throw — coi busy lần này: ${err && err.message}`)
          return { action: 'busy', reason: 'authorize-fail' }
        }
        if (!verdict || !verdict.allow) {
          const reason = (verdict && verdict.reason) || 'unknown'
          log(`room #${room} dispatch DENY ${decision.ticket.identifier} — ${reason}`)
          await postRoom(room, `🛑 Dispatch deny ${decision.ticket.identifier}: ${reason}`)
          return { action: 'denied', reason }
        }
      }
      const won = await claimSpawn(room, decision.ticket)
      if (!won) {
        return { action: 'busy', reason: 'claim-lost' }
      }
      const at = now()
      await markInFlight(room, decision.ticket, at)
      // BO-003: claim thắng → mark intent claimed (best-effort; verdict null
      // khi seam undefined = hành vi cũ).
      if (verdict && verdict.intentId) {
        try {
          await markIntentClaimed(verdict.intentId)
        } catch (err) {
          log(`markIntentClaimed fail (best-effort, intent mồ côi): ${err && err.message}`)
        }
      }
      if (decision.blockedIds && decision.blockedIds.length) {
        await markBlocked(room, decision.blockedIds)
      }
      await setEmpty(room, 0) // có việc → reset vòng trống
      // Fix ngâm queue 15/11: truyền at cho runCaptain — callback exit của
      // child dùng nó làm owner-check khi nhả kv in-flight (không đụng marker
      // của spawn khác). Expiry 25' giữ fail-safe nếu callback miss.
      await runCaptain(room, decision.ticket, at)
      return { action: 'spawn', ticket: decision.ticket }
    }
    return { action: 'unknown', reason: decision.action }
  }

  return { cronTick }
}

// Fix ngâm queue 15/11 — child process exit → nhả kv in-flight NGAY (không giữ
// slot room tới hết hạn 25'). Owner check: chỉ xoá nếu marker hiện tại VẪN LÀ
// marker của spawn này (at khớp spawn-time); marker mới hơn = spawn khác đang
// chạy → không đụng. at không số → không xoá (an toàn khi callback miss).
export async function clearInFlightIfOwner(readInFlight, clearInFlight, room, spawnAt) {
  if (typeof spawnAt !== 'number') {
    return
  }
  const fl = await readInFlight(room)
  if (fl && fl.at === spawnAt) {
    await clearInFlight(room)
  }
}

// Job nền dài LUÔN bọc caffeinate -is (luật đứng: idle sleep đóng băng job
// claude -p tới 20+ phút — chẩn đoán pmset -g log). darwin: command = caffeinate
// -is <claudeBin> <args>; platform khác giữ nguyên.
export function buildCronSpawnCommand(claudeBin, args, platform = process.platform) {
  return platform === 'darwin'
    ? { cmd: 'caffeinate', args: ['-is', claudeBin, ...args] }
    : { cmd: claudeBin, args }
}

// Resolve claude binary cho spawn headless từ plugin host (PATH của app có
// thể thiếu nvm — cùng lý orcaBin resolve tường minh). Env override trước;
// hết candidate → 'claude' rơi về PATH (prod app context).
export function resolveClaudeBin(
  env = process.env,
  home = process.env.HOME || process.env.USERPROFILE || ''
) {
  if (env.CLAUDE_BIN) {
    return env.CLAUDE_BIN
  }
  const candidates = [
    home && join(home, '.claude', 'local', 'claude'),
    home && join(home, '.nvm', 'versions', 'node', nvmLatest(home), 'bin', 'claude'),
    '/opt/homebrew/bin/claude',
    '/usr/local/bin/claude'
  ].filter(Boolean)
  for (const c of candidates) {
    try {
      if (existsSync(c)) {
        return c
      }
    } catch {
      continue
    }
  }
  return 'claude'
}

function nvmLatest(home) {
  try {
    const dir = join(home, '.nvm', 'versions', 'node')
    return existsSync(dir) ? readdirSync(dir).sort().at(-1) : ''
  } catch {
    return ''
  }
}
