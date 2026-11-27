// Countdown poll autonomy 7' — logic dùng chung AutonomyPanel + header tab row
// (TeamChatPanel), tách khỏi AutonomyPanel để không nhân bản (CEO 19/11).
export const POLL_INTERVAL_MS = 7 * 60 * 1000

export function countdownText(enabled: boolean, fromMs: number | null, now: number): string {
  if (!enabled) {
    return '—'
  }
  if (fromMs === null) {
    return '07:00'
  }
  const remaining = Math.max(0, fromMs + POLL_INTERVAL_MS - now)
  const minutes = Math.floor(remaining / 60000)
  const seconds = Math.floor((remaining % 60000) / 1000)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
