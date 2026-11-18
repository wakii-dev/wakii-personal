// HOI-63 — daily digest 1 tin/ngày/room qua builtin tick (plugin tick chết từ
// SF-3; pattern team-chat-worker-snooze-section.ts). kv mốc team.chat.digest.
// <room> {lastAt} cũ ≥24h VÀ room có ≥1 tin non-system trong 24h → appendLine
// 1 tin 📊 from captain: đếm tin 24h theo sender-role + số ticket đổi trạng
// thái (tickets.updated_at 24h) + top 3 sender. Không hoạt động → chỉ cập mốc.
import { appendLine } from './lib/bus.mjs'
import { loadRoomsDb, withTeamDb, withTeamDbVal } from './lib/team-db.mjs'

const DAY_MS = 24 * 3_600_000

// Throttle scan 15' — tick 2s không đập DB mỗi nhịp.
export const DIGEST_SCAN_THROTTLE_MS = 15 * 60_000

export async function maybeDigest(
  state: { lastDigestAt: number },
  log: (message: string) => void
): Promise<void> {
  if (Date.now() - state.lastDigestAt < DIGEST_SCAN_THROTTLE_MS) {
    return
  }
  state.lastDigestAt = Date.now()
  await runDailyDigests(log)
}

type RoleCount = { role: string; n: number }
type DigestPlan = {
  due: boolean
  activity: boolean
  roles: RoleCount[]
  ticketsFlipped: number
  top: { sender: string; n: number }[]
}

// 1 DB pass/room: mốc + tin 24h + ticket 24h + top sender.
export function digestDue(db: unknown, room: string, nowMs: number): DigestPlan {
  const d = db as {
    prepare: (sql: string) => {
      get: (...p: unknown[]) => unknown
      all: (...p: unknown[]) => unknown[]
    }
  }
  const plan: DigestPlan = { due: false, activity: false, roles: [], ticketsFlipped: 0, top: [] }
  const mark = d.prepare('SELECT value FROM kv WHERE key = ?').get(`team.chat.digest.${room}`) as
    | { value: string }
    | undefined
  let lastAt = 0
  if (mark) {
    try {
      lastAt = Number(JSON.parse(mark.value).lastAt || 0)
    } catch {
      lastAt = 0
    }
  }
  if (nowMs - lastAt < DAY_MS) {
    return plan // chưa đủ 24h (hoặc vừa seed) → noop
  }
  plan.due = true
  const firstSeed = !mark // room chưa có mốc: seed lần đầu, không post bậy
  const since = nowMs - DAY_MS
  const rows = d
    .prepare('SELECT sender, role FROM messages WHERE room = ? AND ts >= ?')
    .all(room, since) as { sender: string; role: string | null }[]
  const byRole = new Map<string, number>()
  const bySender = new Map<string, number>()
  for (const r of rows) {
    const role = r.role || 'system'
    byRole.set(role, (byRole.get(role) || 0) + 1)
    bySender.set(r.sender, (bySender.get(r.sender) || 0) + 1)
    if (role !== 'system') {
      plan.activity = true
    }
  }
  plan.roles = [...byRole.entries()].map(([role, n]) => ({ role, n })).sort((a, b) => b.n - a.n)
  const flipped = d
    .prepare('SELECT COUNT(*) AS n FROM tickets WHERE room = ? AND updated_at >= ?')
    .get(room, since) as { n: number } | undefined
  plan.ticketsFlipped = Number(flipped?.n || 0)
  plan.top = [...bySender.entries()]
    .map(([sender, n]) => ({ sender, n }))
    .sort((a, b) => b.n - a.n || a.sender.localeCompare(b.sender))
    .slice(0, 3)
  if (firstSeed) {
    plan.activity = false
  }
  return plan
}

function setDigestMark(db: unknown, room: string, nowMs: number): void {
  ;(db as { prepare: (sql: string) => { run: (...p: unknown[]) => unknown } })
    .prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run(`team.chat.digest.${room}`, JSON.stringify({ lastAt: nowMs }), nowMs)
}

export async function runDailyDigests(
  log: (message: string) => void,
  nowMs = Date.now()
): Promise<void> {
  let rooms: Record<string, Record<string, unknown>> = {}
  try {
    withTeamDb((db) => {
      rooms = loadRoomsDb(db)
    })
  } catch {
    return // rooms DB hỏng → scan kế thử lại
  }
  for (const room of Object.keys(rooms)) {
    if (rooms[room]?.status !== 'open') {
      continue
    }
    const plan = withTeamDbVal((db) => digestDue(db, room, nowMs), null as DigestPlan | null)
    if (!plan || !plan.due) {
      continue
    }
    if (!plan.activity) {
      withTeamDb((db) => setDigestMark(db, room, nowMs)) // im lặng, chỉ cập mốc
      continue
    }
    const roleLine = plan.roles.map((r) => `${r.role} ${r.n}`).join(' · ')
    const topLine = plan.top.map((t) => `${t.sender}(${t.n})`).join(', ')
    const text =
      `📊 Digest 24h #${room} — tin: ${roleLine} | ` +
      `ticket đổi trạng thái: ${plan.ticketsFlipped}${topLine ? ` | top: ${topLine}` : ''}`
    try {
      await appendLine({ from: 'captain', role: 'captain', channel: room, text })
      withTeamDb((db) => setDigestMark(db, room, nowMs))
      log(`[digest] room #${room} đã post digest 24h`)
    } catch {
      // appendLine fail → mốc chưa cập, scan kế retry
    }
  }
}
