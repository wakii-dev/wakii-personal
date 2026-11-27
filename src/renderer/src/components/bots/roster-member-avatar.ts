import { PICKABLE_BOT_MASCOT_IDS, mascotAvatar } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'

// Roster member không giữ avatar riêng — hình của nó là avatar của bot cùng
// tên, hoặc mascot mặc định chọn ổn định theo hash tên (Wakii 23:3x).

export function nameMascotAvatar(name: string): string {
  let hash = 0
  for (const ch of name.trim().toLowerCase()) {
    hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) | 0
  }
  const id = PICKABLE_BOT_MASCOT_IDS[Math.abs(hash) % PICKABLE_BOT_MASCOT_IDS.length] ?? 'A1'
  return mascotAvatar(id)
}

export function rosterMemberAvatar(
  name: string,
  bots: readonly Pick<Bot, 'name' | 'avatar'>[]
): string {
  const key = name.trim().toLowerCase()
  return bots.find((bot) => bot.name.trim().toLowerCase() === key)?.avatar ?? nameMascotAvatar(name)
}
