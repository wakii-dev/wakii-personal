// Feature C SF-4 — phone approval flow trong room (design
// 2026-11-21-design-feature-c.md §4.3 + §5). Watch đã poll cloud; request đến
// cho bot có ghế trong room open → dedupe kv INSERT OR IGNORE → post card
// [ACCESS-REQUEST] vào mọi room bot đó đang ghế. Quyết vẫn cloud-authoritative
// qua decideHostAccessRequest — room KHÔNG giữ state quyết, chỉ mirror + gọi
// (trade-off §7.7).
import { insertMessage, withTeamDb, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

export function accessRequestDedupeKey(requestId: string): string {
  return `team.chat.bot.accessreq.${requestId}`
}

export type RoomAccessRequestCard = {
  requestId: string
  botId: string
  source: string
  workspaceName: string
}

export type RoomAccessCardDeps = {
  roomsForBot: (botId: string) => string[]
  postCard: (room: string, text: string) => void | Promise<void>
}

function accessCardText(request: RoomAccessRequestCard): string {
  const workspace = request.workspaceName ? ` — ${request.workspaceName}` : ''
  return `[ACCESS-REQUEST] ${request.requestId}\n🤖 ${request.botId} xin access ${request.source}${workspace}\nDuyệt / Từ chối ngay trong room — cloud authoritative.`
}

/** Post card vào mọi room bot đang ghế; dedupe kv chặn 2 instance / 2 lần poll
 *  post trùng. Bot không ghế room nào → 0 card, dedupe chưa set (room mở sau
 *  vẫn nhận được request kế). */
export async function maybePostRoomAccessCard(
  request: RoomAccessRequestCard,
  deps: RoomAccessCardDeps
): Promise<void> {
  const rooms = deps.roomsForBot(request.botId)
  if (rooms.length === 0) {
    return
  }
  const key = accessRequestDedupeKey(request.requestId)
  const claimed = withTeamDbVal((db: TeamDb) => {
    const inserted = db
      .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run(key, JSON.stringify(Date.now()), Date.now())
    return inserted.changes > 0
  }, false)
  if (!claimed) {
    return
  }
  const text = accessCardText(request)
  for (const room of rooms) {
    await deps.postCard(room, text)
  }
}

export type RoomAccessDecisionInput = {
  requestId: string
  roomId: string
  decision: 'grant' | 'deny'
  decidedBy: string
}

export type RoomAccessDecisionDeps = {
  decide: (
    requestId: string,
    decision: 'grant' | 'deny'
  ) => Promise<{ ok: boolean; error?: string }>
}

function appendSystem(room: string, text: string): void {
  withTeamDb((db) => {
    insertMessage(db, { room, from: 'system', role: 'system', text, at: Date.now() })
  })
}

/** Quyết access qua room — mirror, cloud authoritative (§5): gọi decide rồi
 *  mirror kết quả thành tin system (✅/❌ decidedBy; hết hạn/đã quyết nơi khác;
 *  signedOut dev instance hiện đúng, không crash). */
export async function decideRoomAccessRequest(
  input: RoomAccessDecisionInput,
  deps: RoomAccessDecisionDeps
): Promise<void> {
  const verb = input.decision === 'grant' ? 'đã duyệt' : 'đã từ chối'
  const icon = input.decision === 'grant' ? '✅' : '❌'
  let text: string
  try {
    const result = await deps.decide(input.requestId, input.decision)
    text =
      result.ok === true
        ? `${icon} ${input.decidedBy} ${verb} access request ${input.requestId} — qua room #${input.roomId}`
        : result.error === 'signedOut'
          ? `❌ quyết ${input.requestId} không gửi được: signedOut (dev instance không cloud)`
          : `⚠️ ${input.requestId} hết hạn hoặc đã quyết nơi khác — room không giữ state quyết`
  } catch (error) {
    text = `❌ quyết ${input.requestId} lỗi: ${(error as Error)?.message || String(error)}`
  }
  appendSystem(input.roomId, text)
}
