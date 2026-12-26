// Wake Captain — CHỈ thủ công (CEO 11/11: gỡ auto-wake theo tin + supervisor
// respawn). Điểm vào duy nhất: 🔔 panel (main captainCmd).
// AUTONOMY slice 2 (spec 2026-11-13-autonomy-linear-pr.md mục 4): wakeRoomCaptain
// được gọi lại TỰ ĐỘNG từ poll loop (main.mjs autonomyPoll) — CHỈ khi room có
// settings autonomy enabled=true; toggle OFF → không đường nào gọi wake. In-flight
// set dưới đây vẫn chống spawn trùng cho cả 2 đường.
// Layer: cli-bin + bus + team-db ← wake (registry inject qua deps) — cấm import lên.
import { execFile as execFileCb } from 'node:child_process'
import { join } from 'node:path'
import { winBashBin, orcaBin, orcaCliEnv } from './orca-cli-bin.mjs'
import { claudeRoot, resolveClaudePath } from './claude-root.mjs'
import { withTeamDb, upsertWorkerFull } from './team-db.mjs'

// Brief Captain floating — đi qua param `prompt` của agent.launchFloating
// (binding có composer-wait chờ agent ready tới 1 phút; KHÔNG send trần —
// bug CEO 1/11: prompt rơi vào shell trống khi claude boot chậm).
export function floatingCaptainBrief(room, { autonomy = false } = {}) {
  const cl = claudeRoot()
  const contract = `Bạn là CAPTAIN trực room #${room} của Wakii team — terminal của bạn nằm trong Floating Workspace (không gắn worktree). HỢP ĐỒNG ĐẦY ĐỦ: ${cl}/agents/captain.md — đọc NGAY (CHAT STYLE · PHÂN CÔNG cứng · Verify-first · Cleanup-on-done · Commit hygiene cấm trailer AI · HEARTBEAT · DISPATCH=CÓ CHỨNG CỨ · JOURNAL · BẢN GHẾ 6 chỗ). Mọi trả lời PHẢI kèm --channel ${room}. Điều phối: ${cl}/bin/team-orch (feature-open/worker-start/gate-resolve/cleanup). Ngữ cảnh: ${cl}/bin/team-chat read --last 15 --channel ${room}. Journal: ${cl}/chat/notes/${room}.md. Xác nhận (ACK) bằng 1 tin team-chat vào room #${room}.`
  if (!autonomy) {
    return `${contract} Sau đó nằm chờ lệnh CEO.`
  }
  // Expect gap CEO 14/11: room autonomy-enabled mà contract vẫn bảo chờ CEO →
  // captain không nhặt tickets queued. Policy đã duyệt tự duyệt → brief giao
  // contract ngược lại.
  return `${contract}\n\nAUTONOMY MODE: room có tickets queued trong team-chat.db (đọc bảng tickets room ${room}) — xử lý NGAY theo pipeline: impact/plan → dispatch worker đúng nghề → giám sát DONE → PR. Đăng tiến độ vào room sau mỗi mốc. KHÔNG chờ lệnh CEO từng việc (policy đã duyệt).`
}

// In-flight set: check-AND-set trước launch, clear trong finally → 2 lệnh wake
// trùng nhau chỉ spawn 1.
// Room có worktree → team-captain-spawn (bin tự register); không → floating qua
// agent.launchFloating (op trả handle ngay, brief composer-wait fire-and-forget
// phía binding) rồi registerFloating: thiếu REG thì alive-check không thấy
// captain floating → panel 🔴 mãi + mỗi lần 🔔 spawn thêm 1 bản trùng.
export async function wakeRoomCaptain(room, deps = {}) {
  const {
    inFlight = new Set(),
    resolveWorktree = async () => '',
    launchFloating = async () => ({}),
    spawnWorktree = async () => {},
    registerFloating = async () => {},
    readAutonomy = async () => ({ enabled: false }),
    log = () => {}
  } = deps
  if (inFlight.has(room)) {
    return null
  }
  inFlight.add(room)
  try {
    // Autonomy đọc 1 lần cho cả 2 đường: floating dùng brief có AUTONOMY MODE;
    // worktree truyền --autonomy cho team-captain-spawn (replace-on-stale:
    // alive contract cũ → kill + spawn lại brief mới — CEO duyệt 14/11).
    let autonomy = false
    try {
      autonomy = (await readAutonomy(room)).enabled === true
    } catch {
      /* fall back contract cũ */
    }
    const wt = await resolveWorktree(room)
    if (wt) {
      log(`spawn worktree captain #${room} → ${wt}${autonomy ? ' [autonomy]' : ''}`)
      const s = await spawnWorktree(room, wt, autonomy)
      return s && s.error ? { wt, error: s.error } : { wt }
    }
    log(`room #${room} không worktree → captain floating`)
    const r = await launchFloating({
      agent: 'claude',
      title: `Captain #${room}`,
      prompt: floatingCaptainBrief(room, { autonomy })
    })
    const terminalId = r && r.terminalId
    if (terminalId) {
      try {
        await registerFloating(terminalId, room)
      } catch (e) {
        log(`register floating #${room} lỗi: ${(e && e.message) || e}`)
      }
    }
    return { floating: true, terminalId }
  } finally {
    inFlight.delete(room)
  }
}

// Inject wake vào captain pane sống — text ngắn nhắc nhặt tickets (autonomy).
export const WAKE_INJECT_TEXT =
  'AUTONOMY wake — có tickets đang chờ trong team-chat.db, kiểm tra và tiếp tục xử lý, báo room'

// FIX HOI-2FIX (CEO 15/11): inject wake vào captain pane sống phải CONFIRM
// delivery — fire-and-forget cũ hụt âm thầm (HOI-50: bin spawn gặp captain
// online exit 0 "không làm gì" → poll tưởng đã đánh thức). Inject qua seam
// có confirm turn start (`orca terminal send --wait-submit` — CLI tự chờ thấy
// prompt bắt đầu turn, rc!=0 khi không thấy). Không observe turn start →
// retry 1 lần sau 60s → vẫn fail → log [wake] delivery FAIL + 1 tin ⚠️ room.
export async function deliverWakeInject({
  room,
  pane,
  inject,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  retryDelayMs = 60_000,
  log = () => {},
  announce = () => {},
  text = WAKE_INJECT_TEXT
}) {
  let ok = false
  try {
    ok = (await inject(room, pane, text)) === true
  } catch {
    ok = false
  }
  if (!ok) {
    await sleep(retryDelayMs)
    try {
      ok = (await inject(room, pane, text)) === true
    } catch {
      ok = false
    }
  }
  if (!ok) {
    log(`[wake] delivery FAIL room #${room} pane ${pane} — 2 lần inject không thấy turn start`)
    announce(
      room,
      `⚠️ [wake] không deliver được prompt vào pane captain #${room} (${pane}) sau 2 lần thử — cần kiểm tra pane captain.`
    )
  }
  return ok
}

// Env cho team-captain-spawn: CLI con resolve daemon qua ORCA_USER_DATA_PATH —
// derive ở orca-cli-bin.mjs (orcaCliEnv, dùng chung mọi exec CLI); thêm ORCA_BIN
// pin binary thật (fallback PATH có thể trúng wrapper dev hỏng module context).
export function captainSpawnEnv(base = process.env) {
  return { ...orcaCliEnv(base), ORCA_BIN: orcaBin() }
}

// Factory: wakeCaptainFor + các seam cục bộ. deps inject từ wiring main
// (resolveRoomWorktree từ registry, invalidateAliveCache phá cache pane mới).
export function createWake(orca, deps = {}) {
  const {
    resolveRoomWorktree = async () => '',
    invalidateAliveCache = () => {},
    execFile = execFileCb,
    seedWakingRooms = [], // [[room, at]] nạp lại từ kv sau restart (persist quick-win CEO 14/11)
    onWakeChange = null, // (entries) => void — main dùng để lưu kv mỗi lần set đổi
    wakeInFlightMs = 180_000, // spawn timeout 120s + buffer — seed quá hạn bị bỏ
    onCaptainWake = null, // async (room) => void — HOI-53 mục 3: session report sau spawn thành công (fail-soft phía main)
    readAutonomy = async () => ({ enabled: false }), // FIX HOI-2FIX: inject wake chỉ chạy room autonomy-enabled
    findCaptainPane = async () => '', // async (room) => pane|'' — pane captain SỐNG; default '' = đường spawn cũ nguyên vẹn (test cũ)
    announce = () => {}, // async (room, text) => void — tin ⚠️ room khi delivery FAIL (main wire appendLine system)
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)), // injectable — test mock khỏi chờ 60s
    retryDelayMs = 60_000, // FIX: retry 1 lần sau 60s khi không thấy turn start
    inject = null // async (room, pane, text) => boolean|{ok} — seam injectable (default CLI --wait-submit); spec: giữ default hành vi cũ
  } = deps
  // Map room→at (thay Set): timestamp cho persist — crash giữa wake không chặn
  // wake mãi vì seed quá hạn in-flight bị freshWakeRooms lọc bỏ.
  const wakingRooms = new Map()
  for (const [room, at] of seedWakingRooms) {
    if (typeof at === 'number' && Date.now() - at <= wakeInFlightMs) {
      wakingRooms.set(room, at)
    }
  }
  const notifyWakeChange = () => {
    if (onWakeChange) {
      try {
        onWakeChange([...wakingRooms])
      } catch {
        /* persist fail không chặn wake */
      }
    }
  }
  // wakeRoomCaptain chỉ cần has/add/delete — shim ghi timestamp + báo persist.
  const inFlightShim = {
    has: (room) => wakingRooms.has(room),
    add: (room) => {
      wakingRooms.set(room, Date.now())
      notifyWakeChange()
    },
    delete: (room) => {
      if (wakingRooms.delete(room)) {
        notifyWakeChange()
      }
    }
  }
  // Resolve {} khi bin rc=0, { error } khi fail — nuốt lỗi ở đây thì 🔔 báo
  // "đã đánh thức" cho một captain không tồn tại.
  const spawnWorktreeCaptain = (room, wt, autonomy = false) =>
    new Promise((res) => {
      const spawnBin = resolveClaudePath(join('bin', 'team-captain-spawn'))
      const args = [spawnBin, '--room', room, '--repo', `path:${wt}`]
      if (autonomy) {
        args.push('--autonomy')
      }
      execFile(winBashBin(), args, { timeout: 120000, env: captainSpawnEnv() }, (e, so, se) =>
        res(
          e
            ? {
                error: (
                  String(se || '')
                    .trim()
                    .split('\n')
                    .findLast(Boolean) ||
                  e.message ||
                  String(e)
                ).slice(0, 200)
              }
            : {}
        )
      )
    })
  // Default inject seam: `orca terminal send --enter --wait-submit 20` — rc=0
  // khi CLI QUAN SÁT thấy prompt bắt đầu turn (confirm delivery ở đúng seam;
  // env orcaCliEnv nối đúng instance daemon như mọi exec CLI khác).
  const injectWake = (room, pane, text) =>
    new Promise((res) => {
      execFile(
        orcaBin(),
        ['terminal', 'send', '--terminal', pane, '--text', text, '--enter', '--wait-submit', '20'],
        { timeout: 30000, env: orcaCliEnv() },
        (e) => res(!e)
      )
    })
  const wakeCaptainFor = async (room) => {
    // FIX HOI-2FIX: room autonomy-enabled + captain pane SỐNG → inject thẳng
    // prompt vào pane (confirm turn start + retry 1 lần, deliverWakeInject) thay
    // vì gọi bin spawn — bin gặp captain online exit 0 "không làm gì" → wake
    // hụt âm thầm (HOI-50). Pane chết / không autonomy / seam default → đường
    // spawn cũ nguyên vẹn (test cũ không đổi).
    let autonomy = false
    try {
      autonomy = (await readAutonomy(room)).enabled === true
    } catch {
      /* fallback đường spawn cũ */
    }
    if (autonomy) {
      const pane = await findCaptainPane(room)
      if (pane) {
        const delivered = await deliverWakeInject({
          room,
          pane,
          inject: inject || injectWake,
          sleep,
          retryDelayMs,
          log: (m) => orca.log(m), // deliverWakeInject tự gắn prefix [wake]
          announce
        })
        return { injected: delivered, pane }
      }
    }
    let r = null
    try {
      r = await wakeRoomCaptain(room, {
        inFlight: inFlightShim,
        resolveWorktree: resolveRoomWorktree,
        launchFloating: (params) => orca.host.call('agent.launchFloating', params),
        spawnWorktree: spawnWorktreeCaptain,
        registerFloating: (pane, r) =>
          withTeamDb((db) =>
            upsertWorkerFull(db, pane, {
              name: 'captain',
              worktree: '',
              task: '',
              run: '',
              repo: 'team',
              room: r,
              provider: 'claude',
              at: Date.now()
            })
          ),
        log: (...a) => orca.log(`[wake] ${a.join(' ')}`)
      })
    } catch (e) {
      // Không nuốt: lỗi wake phải hiện trong log — trước đây .catch(() => null)
      // giết cả trace, captain không spawn mà không ai thấy vì sao.
      orca.log(`[wake] wake #${room} lỗi: ${(e && e.message) || e}`)
      return null
    }
    if (r && r.error) {
      orca.log(`[wake] spawn #${room} lỗi: ${r.error}`)
    }
    if (r) {
      invalidateAliveCache()
    }
    // HOI-53 mục 3 — spawn/vào room thành công → session report (kv mốc chống
    // spam phía main). Lỗi hook không được giết wake (captain đã spawn rồi).
    if (r && onCaptainWake) {
      try {
        await onCaptainWake(room)
      } catch (e) {
        orca.log(`[wake] session report #${room} lỗi: ${(e && e.message) || e}`)
      }
    }
    return r
  }
  return { wakeCaptainFor, spawnWorktreeCaptain, wakingRooms }
}
