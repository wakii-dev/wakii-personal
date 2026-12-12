// R2.1a — room của recipe run → chat neo card. Nguyên tắc: KHÔNG tạo chat mới
// chỉ để neo card; chỉ dùng chat Home ĐANG CÓ. Thứ tự: bot group trùng tên room
// (meta rooms.groupName là hợp đồng) → reply bot của group; còn lại bot có tên
// 'captain' (PM mặc định của room kit). Không tìm thấy → null, scheduler thử
// lại lần poll sau.

export type RecipeCardBotLike = { id: string; name: string; chatSessionId: string | null }

export type RecipeCardGroupLike = {
  name: string
  replyMode: { kind: string; botId?: string }
}

export function resolveRecipeRunChatSession(args: {
  room: string
  bots: readonly RecipeCardBotLike[]
  groups: readonly RecipeCardGroupLike[]
}): string | null {
  const { room, bots, groups } = args
  const botById = new Map(bots.map((bot) => [bot.id, bot]))
  const group = groups.find((entry) => entry.name === room)
  if (group && group.replyMode.kind === 'bot' && group.replyMode.botId) {
    const session = botById.get(group.replyMode.botId)?.chatSessionId
    if (session) {
      return session
    }
  }
  const captain = bots.find((bot) => bot.name.toLowerCase() === 'captain')
  return captain?.chatSessionId ?? null
}
