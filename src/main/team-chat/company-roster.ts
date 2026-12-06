// Company roster phase đầu (task_33da03e5dc3f slice 1) — danh mục nhân sự bot
// tập trung cấp công ty, kv team-chat DB (mô hình kv của bot-seat-map).
// kv per-member: `company.roster.member.<id>` = JSON CompanyRosterMember.
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { CompanyRosterMember } from '../../shared/company/company-roster-types'

export function rosterMemberKvKey(id: string): string {
  return `company.roster.member.${id}`
}

export const MEMBER_PREFIX = 'company.roster.member.'

function readMemberRow(db: TeamDb, key: string): CompanyRosterMember | null {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as
    | { value?: unknown }
    | undefined
  if (row === undefined || row.value === null) {
    return null
  }
  try {
    return JSON.parse(String(row.value)) as CompanyRosterMember
  } catch {
    return null
  }
}

/** Tuyển/update member. Chặn tên trùng (lower-case) với id KHÁC — danh mục
 *  không nhân bản nhân sự. Cùng id là UPDATE (đổi role/skill). Why throw
 *  NGOÀI withTeamDbVal: val nuốt lỗi write (GH quy ước team-db) — throw trong
 *  callback không bao giờ ra caller. */
export function upsertRosterMember(member: CompanyRosterMember): void {
  const nameKey = member.name.trim().toLowerCase()
  if (!nameKey) {
    throw new Error('company roster: member name rỗng')
  }
  for (const other of listRosterMembers()) {
    if (other.id !== member.id && other.name.trim().toLowerCase() === nameKey) {
      throw new Error(`company roster: tên nhân sự đã có — ${member.name}`)
    }
  }
  withTeamDbVal((db: TeamDb) => {
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
      rosterMemberKvKey(member.id),
      JSON.stringify(member),
      Date.now()
    )
    return true
  }, false)
}

/** Member theo id, hoặc null khi không có. */
export function getRosterMember(id: string): CompanyRosterMember | null {
  return withTeamDbVal((db: TeamDb) => readMemberRow(db, rosterMemberKvKey(id)), null)
}

/** Mọi member, sắp theo tên lower-case. */
export function listRosterMembers(): CompanyRosterMember[] {
  const rows = withTeamDbVal(
    (db: TeamDb) =>
      db.prepare('SELECT key FROM kv WHERE key LIKE ? ORDER BY key').all(`${MEMBER_PREFIX}%`) as {
        key: string
      }[],
    []
  )
  const members: CompanyRosterMember[] = []
  for (const row of rows) {
    const member = getRosterMember(row.key.slice(MEMBER_PREFIX.length))
    if (member) {
      members.push(member)
    }
  }
  return members.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
}

/** Giao phó/điều động: đổi groupId (null = thu về pool). Chỉ đụng groupId —
 *  các trường khác nguyên vẹn. Trả false khi member không tồn tại. */
export function assignMemberToGroup(id: string, groupId: string | null): boolean {
  return (
    withTeamDbVal((db: TeamDb) => {
      const member = readMemberRow(db, rosterMemberKvKey(id))
      if (!member) {
        return false
      }
      const next: CompanyRosterMember = { ...member, groupId }
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        rosterMemberKvKey(id),
        JSON.stringify(next),
        Date.now()
      )
      return true
    }, false) === true
  )
}

/** Xuất viện: xoá kv. Trả false khi member không tồn tại (remove lần 2). */
export function removeRosterMember(id: string): boolean {
  return (
    withTeamDbVal((db: TeamDb) => {
      const existed = db.prepare('SELECT key FROM kv WHERE key = ?').get(rosterMemberKvKey(id))
      if (existed === undefined) {
        return false
      }
      db.prepare('DELETE FROM kv WHERE key = ?').run(rosterMemberKvKey(id))
      return true
    }, false) === true
  )
}
