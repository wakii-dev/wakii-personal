// Company HR IPC (task_33da03e5dc3f slice 4) — renderer surface cho roster
// nhân sự công ty + skill catalog (Manage Skill). Handlers thuần test được
// không cần electron; registerCompanyHrHandlers gọi 1 lần ở register-core.
import { ipcMain } from 'electron'
import type { BotController } from '../bots/bot-controller'
import { ensureRosterBots } from '../bots/company-roster-bots'
import {
  assignMemberToGroup,
  listRosterMembers,
  removeRosterMember,
  upsertRosterMember
} from '../team-chat/company-roster'
import {
  listSkillCatalog,
  setSkillCatalogEntry,
  SKILL_NAME
} from '../team-chat/company-skill-catalog'
import type { CompanyRosterMember } from '../../shared/company/company-roster-types'
import type { CompanySkillCatalogEntry } from '../team-chat/company-skill-catalog'

type Ok = { ok: true }
type Fail = { ok: false; error: string }

export function handleRosterList(): { ok: true; members: CompanyRosterMember[] } {
  return { ok: true, members: listRosterMembers() }
}

export function handleRosterUpsert(rawArgs?: unknown): Ok | Fail {
  const args = rawArgs as Partial<CompanyRosterMember> | undefined
  if (
    !args ||
    typeof args.id !== 'string' ||
    !args.id.trim() ||
    typeof args.name !== 'string' ||
    !args.name.trim()
  ) {
    return { ok: false, error: 'company roster: member thiếu id/name' }
  }
  // Trim trước khi làm kv key: id lệch khoảng trắng tạo member "mới" trùng người.
  const id = args.id.trim()
  try {
    upsertRosterMember({
      id,
      name: args.name,
      role: typeof args.role === 'string' ? args.role : 'worker',
      skillIds: Array.isArray(args.skillIds)
        ? args.skillIds.filter((s): s is string => typeof s === 'string')
        : [],
      groupId: typeof args.groupId === 'string' && args.groupId.trim() ? args.groupId : null
    })
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function handleRosterAssign(rawArgs?: unknown): Ok | Fail {
  const args = rawArgs as { id?: unknown; groupId?: unknown } | undefined
  if (!args || typeof args.id !== 'string') {
    return { ok: false, error: 'company roster: assign thiếu id' }
  }
  // Trim đối xứng với upsert: id lệch khoảng trắng sẽ báo member không tồn tại.
  const id = args.id.trim()
  const groupId =
    typeof args.groupId === 'string' && args.groupId.trim() ? args.groupId.trim() : null
  return assignMemberToGroup(id, groupId)
    ? { ok: true }
    : { ok: false, error: 'company roster: member không tồn tại' }
}

export function handleRosterRemove(rawArgs?: unknown): Ok | Fail {
  const args = rawArgs as { id?: unknown } | undefined
  if (!args || typeof args.id !== 'string') {
    return { ok: false, error: 'company roster: remove thiếu id' }
  }
  // Trim đối xứng với upsert.
  return removeRosterMember(args.id.trim())
    ? { ok: true }
    : { ok: false, error: 'company roster: member không tồn tại' }
}

export function handleSkillList(): {
  ok: true
  skills: (CompanySkillCatalogEntry & { name: string })[]
} {
  return { ok: true, skills: listSkillCatalog() }
}

export function handleSkillSet(rawArgs?: unknown): Ok | Fail {
  const args = rawArgs as { name?: unknown; enabled?: unknown; source?: unknown } | undefined
  if (
    !args ||
    typeof args.name !== 'string' ||
    !args.name.trim() ||
    typeof args.enabled !== 'boolean' ||
    (args.source !== 'bundled' && args.source !== 'installed')
  ) {
    return { ok: false, error: 'company skill catalog: args hỏng' }
  }
  // Kv key là tên skill: tên lệch pattern ô nhiễm catalog vô hạn (không có nguồn
  // discovery tương ứng). Cùng rule SKILL_NAME với seed-worker-bots.
  if (!SKILL_NAME.test(args.name.trim())) {
    return { ok: false, error: 'company skill catalog: tên skill không hợp lệ' }
  }
  setSkillCatalogEntry(args.name.trim(), { enabled: args.enabled, source: args.source })
  return { ok: true }
}

type HireBotsOk = { ok: true; created: string[]; adopted: string[] }

export function handleHireBots(
  bots?: Pick<BotController, 'enabled' | 'list' | 'create'>
): Promise<HireBotsOk | Fail> {
  if (!bots) {
    return Promise.resolve({ ok: false, error: 'company roster: bots controller chưa sẵn sàng' })
  }
  return ensureRosterBots({ bots }).then((result) => ({ ok: true, ...result }))
}

export function registerCompanyHrHandlers(
  getBots: () => Pick<BotController, 'enabled' | 'list' | 'create'> | undefined
): void {
  const channel = 'company:roster.list'
  ipcMain.removeHandler(channel)
  ipcMain.handle(channel, () => handleRosterList())
  for (const [name, handler] of [
    ['company:roster.upsert', handleRosterUpsert],
    ['company:roster.assign', handleRosterAssign],
    ['company:roster.remove', handleRosterRemove],
    ['company:skill.list', handleSkillList],
    ['company:skill.set', handleSkillSet]
  ] as const) {
    ipcMain.removeHandler(name)
    ipcMain.handle(name, (_event, rawArgs?: unknown) => handler(rawArgs))
  }
  ipcMain.removeHandler('company:hireBots')
  ipcMain.handle('company:hireBots', () => handleHireBots(getBots()))
}
