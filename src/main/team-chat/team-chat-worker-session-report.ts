// HOI-53 mục 3 seam — onCaptainWake session report, move-only khỏi
// team-chat-worker-runtime.ts (max-lines 300). Logic trong lib/session-report.mjs
// giữ nguyên; file này chỉ wire DB kv + announce.
import { withTeamDb, withTeamDbVal, listActiveTickets } from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { maybePostSessionReport, buildSessionReport } from './lib/session-report.mjs'
import type { TeamDbRow, TeamDb } from './team-chat-worker-autonomy-shared'

export function createCaptainWakeReport(deps: { log: (m: string) => void }) {
  const { log } = deps
  return (room: string) =>
    maybePostSessionReport({
      room,
      buildReport: () => {
        let active: TeamDbRow[] = []
        let lastDone: { identifier: string; title: string } | null = null
        withTeamDb((db: TeamDb) => {
          active = listActiveTickets(db, room)
          const row = db
            .prepare(
              "SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'done' ORDER BY updated_at DESC LIMIT 1"
            )
            .get(room)
          if (row) {
            lastDone = { identifier: row.identifier as string, title: row.title as string }
          }
        })
        return buildSessionReport({ active, lastDone, room })
      },
      getReportAt: (r: string) =>
        withTeamDbVal((db: TeamDb) => {
          const row = db
            .prepare('SELECT value FROM kv WHERE key = ?')
            .get(`team.chat.session_report.${r}`)
          if (!row) {
            return 0
          }
          const n = Number(JSON.parse(String(row.value)))
          return Number.isFinite(n) ? n : 0
        }, 0),
      setReportAt: (r: string, at: number) =>
        withTeamDb((db: TeamDb) => {
          db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
            `team.chat.session_report.${r}`,
            JSON.stringify(at),
            Date.now()
          )
        }),
      announce: (r: string, text: string) =>
        appendLine({ from: 'system', role: 'system', channel: r, text }),
      log: (m: string) => log(`[session-report] ${m}`)
    })
}
