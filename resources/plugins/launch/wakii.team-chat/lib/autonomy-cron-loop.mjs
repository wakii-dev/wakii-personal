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

export function createAutonomyCronLoop({
  decideTick = decideTickDefault, // inject để test/dev-pilot tự PASS settings/tickets
  readSettings,   // async (room) => settings đã normalize (autonomy-settings.mjs)
  readTickets,    // async (room) => tickets ACTIVE_STATES (id, identifier, status, attempts, updated_at…)
  getEmpty,       // async (room) => number — vòng trống hiện tại (kv)
  setEmpty,       // async (room, n) => void
  claimSpawn,     // async (room, ticket) => bool — claim kv nguyên tử
  readInFlight,   // async (room) => {at}|null — kv spawn-in-flight
  markInFlight,   // async (room, ticket, at) => void
  runCaptain,     // async (room, ticket) => void — spawn claude -p headless
  markBlocked,    // async (room, ids[]) => void — attempts cap → blocked
  postRoom,       // async (room, text) => void — 1 tin tổng kết
  clearCronState, // async (room) => void — xóa kv prefix cron của room
  log = () => {},
  now = Date.now,
  cronIntervalMs = 7 * 60_000,
  inFlightMs = 25 * 60_000,
  maxEmpty = 3,
  maxAttempts = 2,
}) {
  const lastRunAt = new Map() // room → ms lần decide cuối (throttle 7'/room)

  // Fix ngâm queue (CEO directive 15/11): force=true bỏ throttle 7' (ingest
  // ticket mới → tick NGAY) nhưng vẫn qua in-flight/claim guard ở nhánh spawn.
  const cronTick = async (room, { force = false } = {}) => {
    const last = lastRunAt.get(room) || 0
    if (!force && now() - last < cronIntervalMs) return { action: 'throttled' }
    lastRunAt.set(room, now())

    const settings = await readSettings(room)
    const tickets = await readTickets(room)
    const emptyCount = await getEmpty(room)
    const decision = decideTick({ settings, tickets, emptyCount, maxEmpty, maxAttempts })
    log('room #' + room + ' decideTick → ' + decision.action)

    if (decision.action === 'off') {
      await clearCronState(room)
      await postRoom(room, '🛑 Autonomy cron: settings tắt (enabled=false) — dọn state cron xong, loop ngừng.')
      return { action: 'off' }
    }
    if (decision.action === 'scope-empty') return { action: 'scope-empty' } // config chưa điền — giữ state
    if (decision.action === 'idle') {
      await setEmpty(room, decision.emptyCount)
      return { action: 'idle', emptyCount: decision.emptyCount }
    }
    if (decision.action === 'disband') {
      if (decision.blockedIds && decision.blockedIds.length) await markBlocked(room, decision.blockedIds)
      await clearCronState(room)
      await postRoom(room, '🏖 Autonomy cron: đủ ' + maxEmpty + ' vòng trống — tự giải tán, dọn state cron xong.')
      return { action: 'disband' }
    }
    if (decision.action === 'spawn') {
      // (b) in-flight còn tươi → KHÔNG spawn mới (session claude đang chạy
      // không bị đụng — loop không có đường kill).
      const fl = await readInFlight(room)
      if (fl && typeof fl.at === 'number' && now() - fl.at < inFlightMs) {
        log('room #' + room + ' spawn-in-flight còn tươi → bỏ qua (chặn spawn MỚI)')
        return { action: 'busy', reason: 'in-flight' }
      }
      // (a) claim nguyên tử — thua = host khác vừa spawn cùng ticket.
      const won = await claimSpawn(room, decision.ticket)
      if (!won) return { action: 'busy', reason: 'claim-lost' }
      const at = now()
      await markInFlight(room, decision.ticket, at)
      if (decision.blockedIds && decision.blockedIds.length) await markBlocked(room, decision.blockedIds)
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
  if (typeof spawnAt !== 'number') return
  const fl = await readInFlight(room)
  if (fl && fl.at === spawnAt) await clearInFlight(room)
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
export function resolveClaudeBin(env = process.env, home = process.env.HOME || process.env.USERPROFILE || '') {
  if (env.CLAUDE_BIN) return env.CLAUDE_BIN
  const candidates = [
    home && join(home, '.claude', 'local', 'claude'),
    home && join(home, '.nvm', 'versions', 'node', nvmLatest(home), 'bin', 'claude'),
    '/opt/homebrew/bin/claude',
    '/usr/local/bin/claude',
  ].filter(Boolean)
  for (const c of candidates) {
    try { if (existsSync(c)) return c } catch { continue }
  }
  return 'claude'
}

function nvmLatest(home) {
  try {
    const dir = join(home, '.nvm', 'versions', 'node')
    return existsSync(dir) ? readdirSync(dir).sort().at(-1) : ''
  } catch { return '' }
}
