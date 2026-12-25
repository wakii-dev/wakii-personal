// HOI-59 SF-3 — captain respawn section (plugin main.mjs:1033-1158 parity).
// Tách khỏi team-chat-worker-watchdog.ts (max-lines 300 cho .ts); watchdog
// gọi createCaptainRespawnSection(ctx). Move-only, không đổi behavior.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { withTeamDb, withTeamDbVal, upsertCaptainRow } from './lib/team-db.mjs'
import { appendLine } from './lib/bus.mjs'
import { homeDir } from './lib/claude-root.mjs'
import { createCaptainRespawn, encodeCwdProject } from './lib/captain-respawn.mjs'
import { cleanupSpawnClaims } from './lib/spawn-claim-ttl.mjs'
import type { TeamDbRow, TeamDb } from './team-chat-worker-autonomy-shared'
import type { WatchdogSectionCtx } from './team-chat-worker-watchdog'

export function createCaptainRespawnSection(ctx: WatchdogSectionCtx) {
  const { log, cliRun, livePanes, roomWorktreeOf, cronKvClaim, wakeCaptainFor } = ctx
  // (tk_a520b8b2aa / GH #239) dọn claim key spawn mồ côi mỗi tick — TTL 24h,
  // fail-soft (db lỗi → 0, không phá watchdog).
  withTeamDb((db: TeamDb) => {
    cleanupSpawnClaims(db)
  })
  // ── captain respawn (plugin main.mjs:1033-1158) ──
  const claudeProjectsDir = join(
    process.env.CLAUDE_CONFIG_DIR || join(homeDir(), '.claude'),
    'projects'
  )
  const digTerminalHandle = (out: string): string => {
    const dig = (o: unknown): string | null => {
      if (typeof o === 'string') {
        return o.startsWith('term_') ? o : null
      }
      if (Array.isArray(o)) {
        for (const v of o) {
          const r = dig(v)
          if (r) {
            return r
          }
        }
        return null
      }
      if (o && typeof o === 'object') {
        for (const v of Object.values(o)) {
          const r = dig(v)
          if (r) {
            return r
          }
        }
      }
      return null
    }
    try {
      return dig(JSON.parse(out)) || ''
    } catch {
      return ''
    }
  }
  const respawnExec = (args: string[], timeout = 30000) => cliRun(args, timeout)
  const spawnResumeCaptain = async (
    room: string,
    cwd: string,
    sessionId: string
  ): Promise<string> => {
    // BO-001C — seam chung ORCA_CHAT_PERMISSION_MODE: chỉ 'full-access' mới
    // thêm bypass flag vào claude --resume; mode khác/absent → không (fail-closed).
    const permFlag =
      process.env.ORCA_CHAT_PERMISSION_MODE === 'full-access'
        ? ' --dangerously-skip-permissions'
        : ''
    const out = await respawnExec([
      'terminal',
      'create',
      '--worktree',
      `path:${cwd}`,
      '--command',
      `claude --resume ${sessionId}${permFlag}`,
      '--json'
    ])
    const pane = digTerminalHandle(out)
    if (!pane) {
      return ''
    }
    void (async () => {
      const TUI_RE = /Claude Code|✻|╭|⏺|Esc to interrupt|no auto-accept/
      let ready = false
      for (let i = 0; i < 20 && !ready; i++) {
        const buf = await respawnExec(['terminal', 'read', '--terminal', pane], 15000)
        if (TUI_RE.test(buf.slice(-2000))) {
          ready = true
        } else {
          await new Promise((r) => setTimeout(r, 3000))
        }
      }
      const ack =
        `Bạn vừa được RESPAWN sau crash — session cũ đã resume (claude --resume). ` +
        `ACK room #${room} bằng 1 tin team-chat, rồi tiếp tục xử lý tickets room theo HEARTBEAT rule (20-30 phút 1 tin). KHÔNG chờ lệnh CEO.`
      await respawnExec(['terminal', 'send', '--terminal', pane, '--text', ack, '--enter'], 15000)
      log(
        `[respawn] room #${room} resume ${pane}${ready ? ' (TUI ready)' : ' (TUI chưa lên 60s — prompt có thể trượt)'}`
      )
    })()
    return pane
  }
  const captainRespawn = createCaptainRespawn({
    listCaptains: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "SELECT pane, worktree FROM workers WHERE name = 'captain' AND room = ? AND ended_at IS NULL"
            )
            .all(room),
        [] as TeamDbRow[]
      ),
    livePanes,
    hasActiveTickets: (room: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')"
              )
              .get(room) || { n: 0 }
          ).n as number,
        0
      ) > 0,
    cronBusy: (room: string) =>
      withTeamDbVal((db: TeamDb) => {
        const cutoff = Date.now() - 25 * 60_000
        const fl = db
          .prepare('SELECT value FROM kv WHERE key = ?')
          .get(`team.chat.autonomy.cron.inflight.${room}`)
        if (fl && Number(fl.value) > cutoff) {
          return true
        }
        const claim = db
          .prepare(
            "SELECT 1 FROM kv WHERE key LIKE 'team.chat.autonomy.cron.spawn.' || ? || '.%' AND updated_at > ? LIMIT 1"
          )
          .get(room, cutoff)
        return Boolean(claim)
      }, false),
    readRoomSession: (room: string) =>
      withTeamDbVal((db: TeamDb) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(`captain.session.${room}`)
        if (!row) {
          return null
        }
        try {
          return JSON.parse(String(row.value))
        } catch {
          return null
        }
      }, null),
    writeRoomSession: (room: string, sess: unknown) =>
      withTeamDb((db: TeamDb) => {
        db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
          `captain.session.${room}`,
          JSON.stringify(sess),
          Date.now()
        )
      }),
    readPaneSession: (paneKey: string) =>
      withTeamDbVal((db: TeamDb) => {
        const row = db
          .prepare('SELECT value FROM kv WHERE key = ?')
          .get(`captain.session.pane.${paneKey}`)
        if (!row) {
          return null
        }
        try {
          return JSON.parse(String(row.value))
        } catch {
          return null
        }
      }, null),
    paneIdentity: async (handle: string) => {
      const out = await respawnExec(['terminal', 'list', '--json'], 15000)
      try {
        const terms = JSON.parse(out).result.terminals || []
        const hit = terms.find(
          (t: { handle?: string; tabId?: string; leafId?: string }) =>
            t.handle === handle ||
            (handle && t.handle && (handle.startsWith(t.handle) || t.handle.startsWith(handle)))
        )
        return hit && hit.tabId && hit.leafId ? `${hit.tabId}:${hit.leafId}` : null
      } catch {
        return null
      }
    },
    sessionValid: (sessionId: string, cwd: string) => {
      try {
        return existsSync(join(claudeProjectsDir, encodeCwdProject(cwd), `${sessionId}.jsonl`))
      } catch {
        return false
      }
    },
    resolveWorktree: (room: string) => roomWorktreeOf(room),
    claimRespawn: (room: string, bucket: string) =>
      cronKvClaim(`captain.respawn.claim.${room}.${bucket}`),
    claimEscalate: (room: string, bucket: string) =>
      cronKvClaim(`captain.respawn.escalate.${room}.${bucket}`),
    endCaptainRows: (room: string, keepPane: string) =>
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare(
              "UPDATE workers SET ended_at = ? WHERE name = 'captain' AND room = ? AND ended_at IS NULL AND pane <> ?"
            )
            .run(Date.now(), room, keepPane).changes,
        0
      ),
    putCaptainRow: (pane: string, room: string, worktree: string) =>
      withTeamDb((db: TeamDb) => {
        const r = upsertCaptainRow(db, pane, room, worktree)
        if (!r.ok) {
          log(`[respawn] chặn flip captain ${pane}: #${r.currentRoom} → #${room} (khoá room gốc)`)
        }
      }),
    spawnResume: (room: string, cwd: string, sessionId: string) =>
      spawnResumeCaptain(room, cwd, sessionId),
    spawnFresh: async (room: string) => {
      try {
        const r = (await wakeCaptainFor(room)) as { terminalId?: string; wt?: string } | null
        return (r && r.terminalId) || (r && r.wt ? 'registered' : '')
      } catch (e: unknown) {
        log(`[respawn] spawn fresh #${room} lỗi: ${(e as { message?: unknown })?.message || e}`)
        return ''
      }
    },
    warn: (room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    postRoom: (room: string, text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    log: (m: string) => log(`[respawn] ${m}`)
  })

  return captainRespawn
}
