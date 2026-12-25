// (tk_a520b8b2aa / GH #239) TTL cho claim key spawn autonomy.
// Claim key `team.chat.autonomy.cron.spawn.<room>.<ticketId>:<updatedAt>` chỉ
// được dọn qua clearCronState (disband/tắt room) — ticket đứng yên (updated_at
// không bump) → key mồ côi vĩnh viễn (bom giờ claim-lost). Cleanup theo TTL:
// key cũ hơn 24h không còn giá trị bảo hộ (cronBusy chỉ nhìn cửa sổ 25') → dọn.
export const SPAWN_CLAIM_PREFIX = 'team.chat.autonomy.cron.spawn.'
export const SPAWN_CLAIM_TTL_MS = 24 * 60 * 60_000

/** Xoá claim key spawn cũ hơn TTL. Trả số key dọn — fail-soft để caller gọi
 *  mỗi tick không phá luồng chính (db lỗi → 0). */
export function cleanupSpawnClaims(db, nowMs = Date.now(), ttlMs = SPAWN_CLAIM_TTL_MS) {
  try {
    const r = db
      .prepare("DELETE FROM kv WHERE key LIKE ? || '%' AND updated_at < ?")
      .run(SPAWN_CLAIM_PREFIX, nowMs - ttlMs)
    return Number(r.changes) || 0
  } catch {
    return 0
  }
}
