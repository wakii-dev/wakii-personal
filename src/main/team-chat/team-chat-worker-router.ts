// Bug 18/11 — router Captain cho builtin tick (port plugin main.mjs:1899-1941).
// SF-3 flip sang builtin nhưng logic ACK + forward chỉ còn tồn tại trong plugin
// main.mjs, mà plugin tick không chạy trong app (slot plugin-only
// team.chat.terminals/health stale từ 16/11) → tin owner không bao giờ được
// ACK/route. Builtin tick — loop duy nhất còn sống — phải tự route.
import { execFile as execFileCb } from 'node:child_process'
import { appendLine } from './lib/bus.mjs'
import { claudeRoot } from './lib/claude-root.mjs'
import {
  insertMessage,
  loadRoomsDb,
  loadWorkersDb,
  withTeamDb,
  withTeamDbVal
} from './lib/team-db.mjs'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'

export type RouterCliRunner = (args: string[]) => Promise<string>

const defaultCliRunner: RouterCliRunner = (args) =>
  new Promise((resolve) => {
    execFileCb(orcaBin(), args, { timeout: 15000, env: orcaCliEnv() }, (e, o) =>
      resolve(e ? '' : o)
    )
  })

let cliRunner: RouterCliRunner = defaultCliRunner

/** Test seam — null restores the real orca CLI runner (pattern setOrcaRunner). */
export function setRouterCliRunner(runner: RouterCliRunner | null): void {
  cliRunner = runner || defaultCliRunner
}

type TailMsg = { at?: unknown; from?: unknown; role?: unknown; channel?: unknown; text?: unknown }

// Copy trung thành từ lib/autonomy-captain.mjs (module chết sau cut autonomy
// worker) — kill switch "dừng" không forward xuống captain (spec 2026-12-24).
function isKillSwitchMessage(text: unknown): boolean {
  return typeof text === 'string' && text.trim().toLowerCase() === 'dừng'
}

// CEO 'hello' 19:48:37 18/11 — tin rơi giữa app cũ tắt & worker builtin start:
// init captainSeenAt=Date.now() lúc worker load nuốt tin vĩnh viễn. Persist
// mốc vào kv team-chat.db sau mỗi advance; worker mới restore mốc cũ (tick.ts)
// → tin giữa 2 restart có at > mốc → route; tin đã route (≤ mốc) không lặp.
// Key 'team.chat.captain.seenAt' né prefix xoá của clearCronState
// ('team.chat.autonomy.cron.<room>.%') — sống qua mọi episode.
export const CAPTAIN_SEEN_KEY = 'team.chat.captain.seenAt'

/** Restore seam — 0 = chưa có kv (lần đầu → init Date.now() như cũ). */
export function readCaptainSeenAt(): number {
  try {
    return withTeamDbVal(
      (db) =>
        Number(
          (
            db.prepare('SELECT value FROM kv WHERE key = ?').get(CAPTAIN_SEEN_KEY) as
              | { value: unknown }
              | undefined
          )?.value
        ) || 0,
      0
    )
  } catch {
    return 0
  }
}

// Worker mới restore mốc cũ TRƯỚC route đầu tiên — thiếu bước này thì init
// Date.now() (tick.ts) nuốt tin CEO rơi giữa app cũ tắt & worker start. Kv đã
// persist sau mỗi advance → tin giữa 2 restart (kể cả window chết) có at lớn
// hơn mốc cũ → route; tin đã route trước restart (≤ mốc) không lặp.
export function restoreCaptainSeenAt(state: {
  captainSeenAt: number
  captainSeenRestored: boolean
}): void {
  if (state.captainSeenRestored) {
    return
  }
  state.captainSeenRestored = true
  const stored = readCaptainSeenAt()
  if (stored > 0) {
    state.captainSeenAt = stored // kv chưa có (lần đầu) → giữ Date.now() như cũ
  }
}

/** Persist seam — best-effort, lỗi kv không được giết routing. */
function persistCaptainSeenAt(at: number): void {
  try {
    withTeamDbVal((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        CAPTAIN_SEEN_KEY,
        String(at),
        Date.now()
      )
      return true
    }, false)
  } catch {
    // swallow
  }
}

/** Live captain pane: workers REG rows named 'captain' intersected with live terminals (plugin router.mjs:37-46 parity).
 *  Export cho bot-mention-prod (captain-offline hold + ACK enforce dùng chung nguồn). */
export async function liveCaptainPane(room: string): Promise<string> {
  try {
    const out = await cliRunner(['terminal', 'list', '--json'])
    if (!out) {
      return ''
    }
    const terms = (JSON.parse(out).result?.terminals ?? []) as { handle?: string }[]
    const live = new Set(terms.map((t) => String(t.handle || '')))
    const reg = withTeamDbVal(
      (db) => loadWorkersDb(db),
      {} as Record<string, { name?: string; room?: string }>
    ) as Record<string, { name?: string; room?: string }>
    const entries = Object.entries(reg)
      .filter(([, e]) => Boolean(e && e.name === 'captain'))
      .map(([pane, e]) => ({ pane, room: String(e?.room || '') }))
    const pick =
      entries.find((c) => c.room === room && live.has(c.pane)) ||
      entries.find((c) => live.has(c.pane))
    return pick ? pick.pane : ''
  } catch {
    return ''
  }
}

const forwardText = (room: string, from: string, text: string): string =>
  `[CEO→captain|#${room}] ${from}: ${text}\n(trả lời vào ĐÚNG room: ${claudeRoot()}/bin/team-chat send "..." --from captain --role captain --channel ${room})\n`

// HOI-68 — @all broadcast: tin owner `@all <text>` lan mọi room open (copy 📣
// from captain + forward pane captain sống) rồi origin nhận 1 tin bảng 📋 ACK
// tổng hợp per-room (✅ forwarded / ⚠ feed-only). DB-only, không slot mới.
async function broadcastAll(text: string, origin: string, from: string): Promise<void> {
  const rooms = withTeamDbVal((db) => loadRoomsDb(db), {}) as Record<
    string,
    { id?: unknown; status?: unknown }
  >
  // loadRoomsDb trả map key=id — value KHÔNG có field id (chỉ meta + cột cố định).
  const targets = Object.entries(rooms).filter(([, r]) => r && r.status === 'open') as [
    string,
    Record<string, unknown>
  ][]
  const rows: string[] = []
  for (const [room] of targets) {
    try {
      if (room !== origin) {
        withTeamDb((db) =>
          insertMessage(db, {
            room,
            from: 'captain',
            role: 'captain',
            text: `📣 [CEO @all từ #${origin}] ${from}: ${text}`,
            at: Date.now()
          })
        )
      }
    } catch {
      rows.push(`• #${room} ⚠ lỗi ghi DB`)
      continue
    }
    const pane = await liveCaptainPane(room)
    if (pane) {
      try {
        await cliRunner([
          'terminal',
          'send',
          '--terminal',
          pane,
          '--text',
          forwardText(room, from, text),
          '--enter'
        ])
        rows.push(`• #${room} ✅ forwarded → ${pane}`)
      } catch {
        rows.push(`• #${room} ⚠ feed-only (forward fail)`)
      }
    } else {
      rows.push(`• #${room} ⚠ feed-only (captain offline)`)
    }
  }
  await appendLine({
    from: 'captain',
    role: 'captain',
    channel: origin,
    text: `📋 @all ACK — ${rows.length} room:\n${rows.join('\n')}`
  }).catch(() => {})
}

/**
 * Route owner/@captain messages from the tail: captain messages only advance
 * the seen marker; owner/@captain get an ACK into the room and, when a captain
 * pane is alive, a forward via the orca CLI. Kill switch ("dừng") is never
 * forwarded — system note only. Failures are swallowed: chat is best-effort.
 * shortcut: kill switch chưa tắt autonomy room như plugin (settings qua host
 * storage prefix khác) — khi CEO dùng "dừng" thật, bổ sung seam settings.
 */
export async function routeOwnerMessages(
  tail: string[],
  state: { captainSeenAt: number }
): Promise<void> {
  for (const line of tail) {
    let m: TailMsg
    try {
      m = JSON.parse(line) as TailMsg
    } catch {
      continue
    }
    if (typeof m.at !== 'number' || m.at <= state.captainSeenAt) {
      continue
    }
    if (m.from === 'captain') {
      state.captainSeenAt = m.at
      persistCaptainSeenAt(m.at)
      continue
    }
    const text = String(m.text || '')
    if (m.role !== 'owner' && !/@captain/i.test(text)) {
      continue
    }
    state.captainSeenAt = m.at
    persistCaptainSeenAt(m.at)
    const room = String(m.channel || 'general')
    if (isKillSwitchMessage(text)) {
      await appendLine({
        from: 'system',
        role: 'system',
        channel: room,
        text: '🛑 Kill switch: CEO nhắn "dừng" — tin này KHÔNG forward xuống captain.'
      }).catch(() => {})
      continue
    }
    // HOI-68 — @all chiếm đường routing thường: broadcast + bảng ACK rồi thôi.
    // Chỉ owner (CEO) được broadcast — worker nhắn '@captain @all …' không lan.
    if (m.role === 'owner' && (text === '@all' || text.startsWith('@all '))) {
      const body = text.slice(5).trim()
      if (body) {
        await broadcastAll(body, room, String(m.from || 'owner')).catch(() => {})
      }
      continue
    }
    await appendLine({
      from: 'captain',
      role: 'captain',
      channel: room,
      text: `📡 Captain ACK — đang forward tin của ${String(m.from || 'owner')} tới pane captain; captain phản hồi trong room trong ≤2'.`
    }).catch(() => {})
    const pane = await liveCaptainPane(room)
    if (pane) {
      try {
        await cliRunner([
          'terminal',
          'send',
          '--terminal',
          pane,
          '--text',
          forwardText(room, String(m.from || 'owner'), text),
          '--enter'
        ])
      } catch {
        // route best-effort — ACK đã khẳng định presence (plugin router.mjs:49)
      }
    } else {
      await appendLine({
        from: 'system',
        role: 'system',
        channel: room,
        text: `💤 Captain#${room} đang offline — tin này CHƯA tới captain. Bấm 🔔 (⚙ settings) để đánh thức rồi gửi lại, hoặc chạy tay: ${claudeRoot()}/bin/team-captain-spawn --room ${room}`
      }).catch(() => {})
    }
  }
}
