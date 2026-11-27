// Captain adopt/release slot consume (plugin main.mjs:1447-1497 parity).
// Bug 18/11 — consumeWakeSlot bỏ qua adopt/release ("plugin xử lý + tự clear")
// nhưng plugin tick đã chết từ SF-3 (builtin mode) → slot kẹt, không ACK.
// Builtin giờ xử lý HẾT: adopt = terminal sống (livePanes) thành captain room
// (upsertCaptainRow, khoá room gốc qua guardPaneRoomFlip) + brief vai vào
// terminal + ACK; release = end row captain room + ACK. Electron-free.
import { join } from 'node:path'
import {
  loadRoomsDb,
  releaseCaptainRows,
  upsertCaptainRow,
  withTeamDb,
  withTeamDbVal
} from './lib/team-db.mjs'
import { appendLine, normalizeChannel } from './lib/bus.mjs'
import { homeDir } from './lib/claude-root.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

export type CaptainCmdSectionCtx = {
  log: (msg: string) => void
  cliRun: (args: string[], timeoutMs?: number) => Promise<string>
  livePanes: () => Promise<Set<string>>
}

export type CaptainCmdReq = { action: string; room?: string; pane?: string }

const PANE_RE = /^term_[A-Za-z0-9-]+$/

type FlipResult = { ok: boolean; currentRoom: string | null }

export function createCaptainCmdSection(ctx: CaptainCmdSectionCtx) {
  const { log, cliRun, livePanes } = ctx

  const consumeCaptainCmd = async (req: CaptainCmdReq): Promise<void> => {
    const room = normalizeChannel(String(req.room || 'general'))
    const say = (text: string) =>
      appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {})
    try {
      if (req.action === 'adopt') {
        const pane = String(req.pane || '')
        if (!PANE_RE.test(pane)) {
          await say(
            `⚠ 🤝 Adopt cần terminal id hợp lệ (term_…) — nhận được "${pane || '(trống)'}".`
          )
          return
        }
        const live = await livePanes()
        if (!live.has(pane)) {
          await say(`⚠ 🤝 Không adopt được: ${pane} không online — terminal đã đóng?`)
          return
        }
        let wt = ''
        try {
          withTeamDb((db: TeamDb) => {
            const rooms = loadRoomsDb(db)
            wt = String((rooms[room] as { worktree?: unknown } | undefined)?.worktree || '')
          })
        } catch {
          /* rooms DB chưa có */
        }
        // Plugin parity: gỡ captain cũ của room TRƯỚC rồi đăng ký pane mới
        // (reg delete + re-add); guard flip khoá pane đang trực room khác.
        const flip = withTeamDbVal(
          (db: TeamDb): FlipResult => {
            db.prepare(
              "UPDATE workers SET ended_at = ? WHERE name = 'captain' AND room = ? AND ended_at IS NULL AND pane <> ?"
            ).run(Date.now(), room, pane)
            return upsertCaptainRow(db, pane, room, wt)
          },
          { ok: false, currentRoom: '' }
        )
        if (!flip.ok) {
          await say(
            `⛔ Adopt từ chối: ${pane} đang trực #${flip.currentRoom} (registration live) — release 🔓 room #${flip.currentRoom} trước khi adopt sang #${room}.`
          )
          log(`[adopt] chặn flip room ${pane}: #${flip.currentRoom} → #${room}`)
          return
        }
        await say(`🤝 Captain mới #${room}: ${pane}${wt ? ` — worktree ${wt}` : ''}`)
        // GỬI BRIEF vào terminal (plugin bug 3/11: adopt chỉ đăng ký mà không
        // phân vai — terminal không biết mình là captain).
        const cl = process.env.CLAUDE_CONFIG_DIR || join(homeDir(), '.claude')
        const brief =
          `Bạn được Wakii chỉ định làm CAPTAIN trực room #${room} của Wakii team. HỢP ĐỒNG ĐẦY ĐỦ: ` +
          `${cl}/agents/captain.md — đọc NGAY (CHAT STYLE · PHÂN CÔNG cứng · Verify-first · Cleanup-on-done · Commit hygiene cấm trailer AI · HEARTBEAT · DISPATCH=CÓ CHỨNG CỨ · JOURNAL · BẢN GHẾ 6 chỗ). Mọi trả lời PHẢI kèm --channel ${room}. ` +
          `Điều phối: ${cl}/bin/team-orch (feature-open/worker-start/gate-resolve/cleanup). Ngữ cảnh: ${cl}/bin/team-chat read --last 15 --channel ${room}. ` +
          `Journal: ${cl}/chat/notes/${room}.md. Worktree: ${wt}. Xác nhận bằng 1 tin team-chat (CHAT STYLE, vào room #${room}) rồi nằm chờ lệnh Wakii.`
        void cliRun(
          ['terminal', 'send', '--terminal', pane, '--text', brief, '--enter'],
          15000
        ).catch(() => {})
        return
      }
      // release — end mọi row captain LIVE của room (lối thoát của guard flip:
      // không end row thì pane bị khoá room cũ đến 24h).
      try {
        withTeamDb((db: TeamDb) => {
          releaseCaptainRows(db, room)
        })
      } catch (e: unknown) {
        log(`[release] end row captain lỗi: ${(e as { message?: unknown })?.message || e}`)
      }
      await say(`🔓 Released Captain #${room} — bấm 🔔 hoặc gửi tin để tự đánh thức.`)
    } catch (e: unknown) {
      const msg = (e as { message?: unknown })?.message || String(e)
      log(`[captain-cmd] lỗi: ${msg}`)
      await say(`⚠ 🤝 Lệnh ${req.action} room #${room} lỗi: ${msg}`)
    }
  }

  return { consumeCaptainCmd }
}
