// Bug 18/11 — router Captain cho builtin tick (port plugin main.mjs:1899-1941).
// SF-3 flip sang builtin nhưng logic ACK + forward chỉ còn tồn tại trong plugin
// main.mjs, mà plugin tick không chạy trong app (slot plugin-only
// team.chat.terminals/health stale từ 16/11) → tin owner không bao giờ được
// ACK/route. Builtin tick — loop duy nhất còn sống — phải tự route.
import { execFile as execFileCb } from 'node:child_process'
import { appendLine } from './lib/bus.mjs'
import { claudeRoot } from './lib/claude-root.mjs'
import { isKillSwitchMessage } from './lib/autonomy-captain.mjs'
import { loadWorkersDb, withTeamDbVal } from './lib/team-db.mjs'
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

/** Live captain pane: workers REG rows named 'captain' intersected with live terminals (plugin router.mjs:37-46 parity). */
async function liveCaptainPane(room: string): Promise<string> {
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
      continue
    }
    const text = String(m.text || '')
    if (m.role !== 'owner' && !/@captain/i.test(text)) {
      continue
    }
    state.captainSeenAt = m.at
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
