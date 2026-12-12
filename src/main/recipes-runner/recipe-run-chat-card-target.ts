// R2.1a — room của recipe run → bot neo card + Home Chat session (nếu đã có).
// Nguyên tắc: resolver THUẦN không tạo chat (đường tạo chat thuộc service, qua
// runtimeBotChats để mở at-rest đúng vòng đời bot). Thứ tự: bot group trùng
// tên room (meta rooms.groupName là hợp đồng) → reply bot của group; còn lại
// bot có tên 'captain' (PM mặc định của room kit).

export type RecipeCardBotLike = { id: string; name: string; chatSessionId: string | null }

export type RecipeCardGroupLike = {
  name: string
  replyMode: { kind: string; botId?: string }
}

export type RecipeRunChatTarget = { botId: string; chatSessionId: string | null } | null

export function resolveRecipeRunChatTarget(args: {
  room: string
  bots: readonly RecipeCardBotLike[]
  groups: readonly RecipeCardGroupLike[]
}): RecipeRunChatTarget {
  const { room, bots, groups } = args
  const botById = new Map(bots.map((bot) => [bot.id, bot]))
  const group = groups.find((entry) => entry.name === room)
  if (group && group.replyMode.kind === 'bot' && group.replyMode.botId) {
    const replyBot = botById.get(group.replyMode.botId)
    if (replyBot) {
      return { botId: replyBot.id, chatSessionId: replyBot.chatSessionId }
    }
  }
  const captain = bots.find((bot) => bot.name.toLowerCase() === 'captain')
  return captain ? { botId: captain.id, chatSessionId: captain.chatSessionId } : null
}
