// GH#233 — fail-loud alerts + claim-silent counter + headless dispatch marker.
// Tách từ team-chat-worker-cron.ts (max-lines 300 chặn commit) — move-only,
// behavior + keys giữ nguyên như trước tách.
export type CronKvPair = {
  cronKvGet: (key: string) => Promise<string | null>
  cronKvSet: (key: string, val: unknown) => Promise<void>
}

// GH#233 — fail-loud alert TTL dedupe (pattern shouldAnnounce của cron loop).
// Key team.chat.autonomy.alert.* nằm NGOÀI pattern clearCronState
// 'cron.<room>.%' → sống qua disband/episode, không re-post mỗi tick.
export const ALERT_TTL_MS = 30 * 60 * 1000
// Số tick hand-off bị nuốt (đã gửi mà ticket vẫn eligible chưa claim) trước
// khi cảnh báo claim-rate 0.
export const CLAIM_SILENT_TICKS = 3

/** true khi alert kind này CHƯA post trong TTL — post xong ghi mốc. */
export async function announceAlertOnce(
  kv: CronKvPair,
  room: string,
  kind: string,
  now: number = Date.now(),
  ttlMs: number = ALERT_TTL_MS
): Promise<boolean> {
  const key = `team.chat.autonomy.alert.${room}.${kind}`
  const raw = await kv.cronKvGet(key)
  if (raw) {
    try {
      const at = Number(JSON.parse(String(raw)))
      if (Number.isFinite(at) && now - at < ttlMs) {
        return false
      }
    } catch {
      // mốc hỏng → coi như hết hạn, ghi lại
    }
  }
  await kv.cronKvSet(key, JSON.stringify(now))
  return true
}

const claimSilentKey = (room: string) => `team.chat.autonomy.alert.${room}.claim-silent-ticks`

/** +1 tick hand-off nuốt; streak quá TTL → coi như không liên tiếp, reset về 1. */
export async function bumpClaimSilentTicks(
  kv: CronKvPair,
  room: string,
  now: number = Date.now(),
  windowMs: number = ALERT_TTL_MS
): Promise<number> {
  let count = 0
  const raw = await kv.cronKvGet(claimSilentKey(room))
  if (raw) {
    try {
      const entry = JSON.parse(String(raw)) as { count?: unknown; at?: unknown }
      if (
        typeof entry.count === 'number' &&
        typeof entry.at === 'number' &&
        now - entry.at < windowMs
      ) {
        count = entry.count
      }
    } catch {
      // value hỏng → đếm lại từ đầu
    }
  }
  const next = count + 1
  await kv.cronKvSet(claimSilentKey(room), JSON.stringify({ count: next, at: now }))
  return next
}

export async function resetClaimSilentTicks(kv: Pick<CronKvPair, 'cronKvSet'>, room: string) {
  await kv.cronKvSet(claimSilentKey(room), JSON.stringify({ count: 0, at: Date.now() }))
}

/** Dispatch marker của spawn headless cron — monitoring đọc provenance từ
 *  dispatch_id thay vì đoán (GH#233: dispatch_id=None bị nhầm artifact v1). */
export const HEADLESS_DISPATCH_PREFIX = 'headless:cron:'

export function buildHeadlessDispatchId(room: string, ticketId: number, at: number): string {
  return `${HEADLESS_DISPATCH_PREFIX}${room}:${ticketId}:${at}`
}
