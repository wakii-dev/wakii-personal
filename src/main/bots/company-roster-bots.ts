// Company roster phase đầu (task_33da03e5dc3f slice 3) — tuyển bot 1 LẦN ở
// cấp công ty từ roster store (company-roster kv). Bot đã giữ tên member là
// ADOPT: không tái tạo, botId nguyên vẹn — ghế kv bot-seat còn trỏ đúng.
// Assignment member→group chỉ đụng dữ liệu roster (company-roster.ts), module
// này KHÔNG liên quan phòng ban. Bot xuất viện khỏi roster do owner quản —
// KHÔNG tự xoá bot.
import { listRosterMembers, upsertRosterMember } from '../team-chat/company-roster'
import type { BotController } from './bot-controller'
import { BOT_TEMPLATES_CODING } from '../../shared/bots/bot-template-catalog/coding'
import { mascotAvatar } from '../../shared/bot-avatar'

export type RosterBotsDeps = {
  bots: Pick<BotController, 'enabled' | 'list' | 'create'>
  /** One line per member. */
  log?: (line: string) => void
}

export type RosterBotsResult = {
  /** Members made a bot this run, roster order. */
  created: string[]
  /** Members whose name a bot held already. */
  adopted: string[]
}

export async function ensureRosterBots(deps: RosterBotsDeps): Promise<RosterBotsResult> {
  const result: RosterBotsResult = { created: [], adopted: [] }
  const log = deps.log ?? ((line: string) => console.log(line))
  if (!deps.bots.enabled()) {
    return result
  }
  const held = new Set(deps.bots.list().map((bot) => bot.name.trim().toLowerCase()))
  // Bot imported rồi rename: member vẫn trỏ botId cũ qua `roster-import-<botId>` —
  // match theo id trước tên, không tạo bot trùng tên member.
  const botsById = new Map(deps.bots.list().map((bot) => [bot.id, bot]))
  const members = listRosterMembers()
  for (const [index, member] of members.entries()) {
    const name = member.name.trim()
    const key = name.toLowerCase()
    if (!key) {
      continue
    }
    const importBotId = /^roster-import-(.+)$/.exec(member.id)?.[1]
    if (importBotId && botsById.has(importBotId)) {
      result.adopted.push(name)
      continue
    }
    if (held.has(key)) {
      result.adopted.push(name)
      continue
    }
    try {
      const bot = await deps.bots.create({
        name,
        // A coding template's mascot, one per member in roster order (same rule
        // as seed-worker-bots so company-hired bots look at home next to them).
        avatar: mascotAvatar(BOT_TEMPLATES_CODING[index % BOT_TEMPLATES_CODING.length].mascot),
        seed: { purpose: member.role || 'Company roster member' }
      })
      held.add(key)
      result.created.push(name)
      log(`[company-roster] ${name}: hired bot ${bot.id} (role: ${member.role || '—'})`)
    } catch (error) {
      // One member's failure (a name another instance took meanwhile) keeps the others hiring.
      log(
        `[company-roster] ${name}: could not hire — ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }
  return result
}

export type ImportBotsResult = {
  /** Existing bots entered into the pool this run. */
  imported: string[]
  /** Existing bots whose name the roster held already. */
  existing: string[]
}

/** Migration (task bug Wakii 23:0x): bots created before the roster existed
 *  (seed-worker-bots từ ORCA_APP_DATA/bots + ~/.orca/bots) never got a roster
 *  member, so the company pool reads empty forever. Match by this bot's member
 *  id (`roster-import-<botId>`) first, then by lower-case name: a bot renamed
 *  after its import keeps its member (the name match alone would orphan it and
 *  create a duplicate). A bot without a member is upserted into the pool
 *  (groupId null), the bot itself stays untouched. Idempotent: the second run
 *  finds every member by id and imports nothing. */
export function importExistingBotsIntoRoster(
  bots: Pick<BotController, 'enabled' | 'list'>,
  log?: (line: string) => void
): ImportBotsResult {
  const result: ImportBotsResult = { imported: [], existing: [] }
  const logLine = log ?? ((line: string) => console.log(line))
  if (!bots.enabled()) {
    return result
  }
  const membersById = new Map(listRosterMembers().map((member) => [member.id, member]))
  const rosterNames = new Set(listRosterMembers().map((member) => member.name.trim().toLowerCase()))
  for (const bot of bots.list()) {
    const key = bot.name.trim().toLowerCase()
    if (!key) {
      continue
    }
    if (membersById.has(`roster-import-${bot.id}`) || rosterNames.has(key)) {
      result.existing.push(bot.name)
      continue
    }
    try {
      upsertRosterMember({
        id: `roster-import-${bot.id}`,
        name: bot.name,
        role: 'worker',
        skillIds: [],
        groupId: null
      })
      rosterNames.add(key)
      result.imported.push(bot.name)
      logLine(`[company-roster] ${bot.name}: imported existing bot into the company pool`)
    } catch (error) {
      logLine(
        `[company-roster] ${bot.name}: could not import — ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }
  return result
}
