// HOI-44 slice 1 — chỉ số sức khỏe pipeline autonomy: 1 hàm pure ĐỌC DB (không ghi).
// healthSnapshot(db) → đếm tickets theo status + oldest building (phút) + blocked + kv lastTickAt.
// cron-run.sh gọi mỗi tick: ghi kv trước (bên shell), rồi log healthLogLine(snapshot).

export const LAST_TICK_KEY = 'health:lastTickAt'

export function healthSnapshot(db, now = Date.now()) {
  // HOI-55 slice D: bỏ ticket archived (done>24h đã archive) khỏi mọi chỉ số.
  const ticketsByStatus = {}
  for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM tickets WHERE archived_at = 0 GROUP BY status').all()) {
    ticketsByStatus[r.status] = Number(r.n)
  }
  const oldest = db.prepare("SELECT MIN(updated_at) AS t FROM tickets WHERE status = 'building' AND archived_at = 0").get()
  const tickRow = db.prepare('SELECT value FROM kv WHERE key = ?').get(LAST_TICK_KEY)
  const lastTickAt = tickRow != null ? Number(tickRow.value) : null
  return {
    ticketsByStatus,
    oldestBuildingMin: oldest?.t != null ? Math.max(0, Math.floor((now - Number(oldest.t)) / 60000)) : null,
    blockedCount: Number(db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status = 'blocked' AND archived_at = 0").get()?.n ?? 0),
    lastTickAt,
  }
}

export function healthLogLine(s, now = Date.now()) {
  const counts = Object.entries(s.ticketsByStatus).map(([k, v]) => `${k}=${v}`).join(' ') || 'trống'
  const building = s.oldestBuildingMin != null ? ` oldest_building=${s.oldestBuildingMin}p` : ''
  const tick = s.lastTickAt != null ? ` last_tick=${Math.max(0, Math.floor((now - s.lastTickAt) / 60000))}p-trước` : ' last_tick=chưa-có'
  return `sức khỏe: ${counts}${building} blocked=${s.blockedCount}${tick}`
}
