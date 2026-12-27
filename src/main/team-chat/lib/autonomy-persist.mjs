// Persist sets AUTONOMY qua restart (quick-win CEO 14/11): autonomyPolicyPosted
// + wakingRooms in-memory là fallback khi DB claim lỗi — mất khi restart =
// repost 🎟/POLICY ×2. Lưu 1 blob kv team.chat.autonomy.sets: load khi main
// start, save mỗi lần set đổi. Pure kv helper — nhận db, không import lên.
export const AUTONOMY_SETS_KEY = 'team.chat.autonomy.sets'

export function saveAutonomySets(db, { policyPosted = [], wakingRooms = [] } = {}) {
  db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
    AUTONOMY_SETS_KEY,
    JSON.stringify({ policyPosted: [...policyPosted], wakingRooms: [...wakingRooms] }),
    Date.now()
  )
}

export function loadAutonomySets(db) {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(AUTONOMY_SETS_KEY)
  if (!row) {
    return { policyPosted: [], wakingRooms: [] }
  }
  try {
    const parsed = JSON.parse(row.value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { policyPosted: [], wakingRooms: [] }
    }
    const policyPosted = Array.isArray(parsed.policyPosted)
      ? parsed.policyPosted.filter((r) => typeof r === 'string' && r)
      : []
    const wakingRooms = Array.isArray(parsed.wakingRooms)
      ? parsed.wakingRooms.filter(
          (e) => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'number'
        )
      : []
    return { policyPosted, wakingRooms }
  } catch {
    return { policyPosted: [], wakingRooms: [] }
  }
}

// Entry wakingRooms quá hạn in-flight (spawn timeout 120s + buffer) → bỏ:
// crash giữa wake không được chặn wake mãi.
export function freshWakeRooms(entries, now = Date.now(), maxAgeMs = 180_000) {
  return entries.filter(([, at]) => typeof at === 'number' && now - at <= maxAgeMs)
}
