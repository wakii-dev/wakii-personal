// HOI-61 — thread theo ticket HOI-xx (data-only transform, render layer).
// Tách khỏi message-item.tsx (HOI-70: max-lines) — move nguyên khối, 0 đổi hành vi.
// Tin cùng mã HOI-\d+ + cùng kind-group (marker kind), liên tiếp với ≤5 tin không
// mã chen giữa → gộp card: tin cũ thu về đếm, tin mới nhất hiện text. Tin khác mã
// chen giữa phá nhóm; tin không mã/1 tin cô đơn render như cũ (chỉ thêm chip);
// tin system giữ nhánh riêng. Không đổi thứ tự flats trong feed.
import { kindOf } from './message-parsers'
import { ticketOf } from './message-widgets'
import type { TeamChatMessage } from './room-utils'

export type TicketThreadItem =
  | { type: 'flat'; msg: TeamChatMessage }
  | { type: 'thread'; code: string; msgs: TeamChatMessage[] }

const TICKET_THREAD_GAP = 5

function kindGroupOf(m: TeamChatMessage): string {
  return kindOf(m.text)?.kind ?? ''
}

export function groupTicketThreads(messages: TeamChatMessage[]): TicketThreadItem[] {
  type Ctx = { code: string; kind: string; msgs: TeamChatMessage[]; gap: number }
  const out: TicketThreadItem[] = []
  let cur: Ctx | null = null
  const flush = (): void => {
    if (!cur) {
      return
    }
    if (cur.msgs.length >= 2) {
      out.push({ type: 'thread', code: cur.code, msgs: cur.msgs })
    } else {
      out.push({ type: 'flat', msg: cur.msgs[0] as TeamChatMessage })
    }
    cur = null
  }
  for (const m of messages) {
    const code = m.role === 'system' ? null : ticketOf(m.text)
    if (code && cur && code === cur.code && kindGroupOf(m) === cur.kind) {
      cur.msgs.push(m)
      cur.gap = 0
      continue
    }
    if (code && cur) {
      flush()
    }
    if (code) {
      cur = { code, kind: kindGroupOf(m), msgs: [m], gap: 0 }
      continue
    }
    if (cur) {
      cur.gap += 1
      if (cur.gap > TICKET_THREAD_GAP) {
        flush()
      }
    }
    out.push({ type: 'flat', msg: m })
  }
  flush()
  return out
}
