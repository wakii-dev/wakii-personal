/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// BO-007 — migrateRosterToRegistry + listMembersCompat (plan §7.4/§14.1/§14.5).
// Dry-run: walk y hệt nhưng KHÔNG mutation; counters = "sẽ tạo", skippedExisting=0.
// Resolve botId: member.id regex /^roster-import-(.+)$/ → getBot exact → nếu
// thiếu + bots.list() có bot.id === candidate → registerBot native CHỈ cho
// member đang migrate (captain ghi chú 1: KHÔNG bulk-import Bots). Không botId
// → unresolved identity. Group→department: mapping duyệt (default RỖNG);
// role→Position: mapping duyệt (default RỖNG); unmapped → unresolved
// group/role. Backfill qua service BO-005/006: createDepartment nếu thiếu,
// addMembership + assignPosition primary; membership chỉ tạo khi groupId có
// mapping; position chỉ tạo khi role có mapping + departmentCode TỒN TẠI
// (migration không tự tạo department theo role — spec điểm 4). Tên nhân sự
// trùng lower-case (≥2 id) bị loại khỏi migration → unresolved conflict.
// Lỗi service (UNIQUE, ghế primary đụng...) → conflict, KHÔNG crash run.
// Idempotent: run 2 check active membership/assignment theo botId →
// skippedExisting++. Original roster KV KHÔNG đụng. listMembersCompat: sync
// dual-read roster + registry merge by botId, registry-only bot KHÔNG tổng hợp.
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import { listRosterMembers, MEMBER_PREFIX } from './company-roster'
import { botIdentityRef, registerBot, getBot } from './company-bot-registry'
import {
  createDepartment,
  listDepartments,
  addMembership,
  listBotMemberships
} from './company-org-service'
import {
  createPosition,
  listPositionsByDepartment,
  assignPosition,
  listBotPositions
} from './company-position-service'
import type { BotController } from '../bots/bot-controller'
import type { CompanyRosterMember } from '../../shared/company/company-roster-types'
import type { BotRegistryStatus } from '../../shared/company/company-bot-types'
import type { PositionLevel } from '../../shared/company/company-org-types'
import type {
  RosterGroupMapping,
  RosterRoleMapping,
  RosterMigrationReport,
  CompanyRosterMemberCompat
} from '../../shared/company/company-roster-migration-types'

/** Mapping explicit groupId → department (owner duyệt, default RỖNG). */
export const ROSTER_GROUP_TO_DEPARTMENT: Record<string, RosterGroupMapping> = {}

/** Mapping explicit role → Position (owner duyệt, default RỖNG). */
export const ROSTER_ROLE_TO_POSITION: Record<string, RosterRoleMapping> = {}

const IMPORT_BOT_ID = /^roster-import-(.+)$/

type Deps = {
  bots?: Pick<BotController, 'enabled' | 'list'>
  actor?: string
  dryRun?: boolean
  groupToDepartment?: Record<string, RosterGroupMapping>
  roleToPosition?: Record<string, RosterRoleMapping>
}

function makeDeps(d: Deps = {}) {
  return {
    bots: d.bots,
    actor: d.actor ?? 'roster-migration',
    dryRun: d.dryRun ?? false,
    groupToDepartment: d.groupToDepartment ?? ROSTER_GROUP_TO_DEPARTMENT,
    roleToPosition: d.roleToPosition ?? ROSTER_ROLE_TO_POSITION
  }
}

type ResolvedDeps = ReturnType<typeof makeDeps>

function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function countInvalidJson(): number {
  let invalid = 0
  withTeamDbVal((db: TeamDb) => {
    const rows = db.prepare('SELECT value FROM kv WHERE key LIKE ?').all(`${MEMBER_PREFIX}%`) as {
      value: unknown
    }[]
    for (const row of rows) {
      if (row.value === null) {
        continue
      }
      try {
        JSON.parse(String(row.value))
      } catch {
        invalid++
      }
    }
    return true
  }, false)
  return invalid
}

function nameKeyOf(m: CompanyRosterMember): string {
  return m.name.trim().toLowerCase()
}

export function resolveBotId(
  member: CompanyRosterMember,
  bots?: Pick<BotController, 'enabled' | 'list'>
): string | null {
  const m = IMPORT_BOT_ID.exec(member.id)
  if (!m) {
    return null
  }
  const candidate = m[1]
  if (getBot(candidate)) {
    return candidate
  }
  if (!bots) {
    return null
  }
  return bots.list().some((b) => b.id === candidate) ? candidate : null
}

/** Department theo CODE (UNIQUE) — getDepartment chỉ nhận departmentId UUID. */
function findDeptByCode(code: string) {
  return listDepartments().find((d) => d.code === code) ?? null
}

/** Kết quả ensure*: id rỗng = không dùng được (lỗi thật); dry-run không ghi nên
 *  đi tiếp bằng id giả `dry-run:...` để đường walk đồng nhất với run thật. */
type Ensured = { id: string; created: boolean; error?: string }

function ensureDepartment(dep: ResolvedDeps, code: string, name: string): Ensured {
  let dept = findDeptByCode(code)
  const created = dept === null
  if (created && !dep.dryRun) {
    try {
      dept = createDepartment({ code, name, description: '', actor: dep.actor })
    } catch (e) {
      return { id: '', created: false, error: errMessage(e) }
    }
  }
  if (!dept) {
    return { id: `dry-run:${code}`, created: true }
  }
  return { id: dept.departmentId, created }
}

function ensurePosition(
  dep: ResolvedDeps,
  departmentId: string,
  title: string,
  level: PositionLevel
): Ensured {
  const positions = listPositionsByDepartment(departmentId)
  let pos = positions.find((p) => p.title === title && p.level === level)
  const created = !pos
  if (created && !dep.dryRun) {
    try {
      pos = createPosition({ departmentId, title, level, actor: dep.actor })
    } catch (e) {
      return { id: '', created: false, error: errMessage(e) }
    }
  }
  if (!pos) {
    return { id: `dry-run:${departmentId}:${title}:${level}`, created: true }
  }
  return { id: pos.positionId, created }
}

function hasActiveMembership(botId: string, departmentId: string): boolean {
  const memberships = listBotMemberships(botId)
  return memberships.some((m) => m.status === 'active' && m.departmentId === departmentId)
}

function hasActiveAssignment(botId: string, positionId: string): boolean {
  const assignments = listBotPositions(botId)
  return assignments.some((a) => a.status === 'active' && a.positionId === positionId)
}

/** Chạy migration roster → registry. Options:
 *  - dryRun: true = báo cáo "sẽ làm gì", KHÔNG mutation
 *  - groupToDepartment / roleToPosition: override mapping cho test
 *  - bots: {enabled, list} cho registerBot native (chỉ member đang migrate)
 *  - actor: ghi audit (mặc định 'roster-migration')
 *  Trả về RosterMigrationReport. */
export function migrateRosterToRegistry(options: Deps = {}): RosterMigrationReport {
  const dep = makeDeps(options)
  const members = listRosterMembers()
  const invalidJson = countInvalidJson()

  // Nhóm tên trùng lower-case (≥2 member id cùng key) — cả nhóm bị loại khỏi
  // migration, vào unresolved conflict chờ owner quyết (không tự chọn đại).
  const nameOwners = new Map<string, Set<string>>()
  for (const m of members) {
    const key = nameKeyOf(m)
    const owners = nameOwners.get(key) ?? new Set<string>()
    owners.add(m.id)
    nameOwners.set(key, owners)
  }
  const dupKeys = new Set(
    [...nameOwners.entries()].filter(([, ids]) => ids.size > 1).map(([key]) => key)
  )
  const duplicateNames = members.filter((m) => dupKeys.has(nameKeyOf(m))).length

  const report: RosterMigrationReport = {
    dryRun: dep.dryRun,
    totalMembers: members.length,
    invalidJson,
    duplicateNames,
    mapped: 0,
    pool: 0,
    departmentsCreated: 0,
    positionsCreated: 0,
    membershipsCreated: 0,
    assignmentsCreated: 0,
    skippedExisting: 0,
    unresolved: []
  }

  // code → departmentId đã ensure trong run này (thật hoặc dry-run synthetic) —
  // role mapping tra departmentCode phải thấy dept do group mapping vừa tạo,
  // kể cả dry-run (không ghi DB nên findDeptByCode không thấy).
  const ensuredDeptIds = new Map<string, string>()

  for (const member of members) {
    const key = nameKeyOf(member)
    if (dupKeys.has(key)) {
      report.unresolved.push({
        kind: 'conflict',
        origin: key,
        reason: `tên nhân sự trùng lower-case "${key}" (2+ member id) — owner quyết xong mới migrate`
      })
      continue
    }

    const botId = resolveBotId(member, dep.bots)
    if (!botId) {
      report.unresolved.push({
        kind: 'identity',
        origin: member.id,
        reason: `member.id không khớp /^roster-import-(.+)$/ hoặc botId không có trong registry/Bots.list()`
      })
      continue
    }

    if (!getBot(botId) && !dep.dryRun) {
      try {
        registerBot({
          botId,
          source: 'native',
          actor: dep.actor,
          identityRef: botIdentityRef(botId)
        })
      } catch (e) {
        report.unresolved.push({
          kind: 'conflict',
          origin: member.id,
          reason: `registerBot "${botId}" fail: ${errMessage(e)}`
        })
        continue
      }
    }
    report.mapped++

    if (!member.groupId) {
      report.pool++
      continue
    }

    const groupMap = dep.groupToDepartment[member.groupId]
    if (!groupMap) {
      report.unresolved.push({
        kind: 'group',
        origin: `${member.id}:${member.groupId}`,
        reason: `groupId "${member.groupId}" chưa có mapping duyệt ROSTER_GROUP_TO_DEPARTMENT`
      })
      continue
    }

    const deptEnsured = ensureDepartment(dep, groupMap.code, groupMap.name)
    if (deptEnsured.error) {
      report.unresolved.push({
        kind: 'conflict',
        origin: `${member.id}:${member.groupId}`,
        reason: `createDepartment "${groupMap.code}" fail: ${deptEnsured.error}`
      })
      continue
    }
    if (!deptEnsured.id) {
      report.unresolved.push({
        kind: 'group',
        origin: `${member.id}:${member.groupId}`,
        reason: `department code "${groupMap.code}" không tạo được`
      })
      continue
    }
    if (deptEnsured.created) {
      report.departmentsCreated++
    }
    ensuredDeptIds.set(groupMap.code, deptEnsured.id)

    if (hasActiveMembership(botId, deptEnsured.id)) {
      report.skippedExisting++
    } else {
      if (!dep.dryRun) {
        try {
          addMembership({
            botId,
            departmentId: deptEnsured.id,
            membershipType: 'primary',
            actor: dep.actor
          })
        } catch (e) {
          report.unresolved.push({
            kind: 'conflict',
            origin: `${member.id}:${deptEnsured.id}`,
            reason: `addMembership "${botId}" fail: ${errMessage(e)}`
          })
          continue
        }
      }
      report.membershipsCreated++
    }

    const roleMap = dep.roleToPosition[member.role]
    if (!roleMap) {
      report.unresolved.push({
        kind: 'role',
        origin: `${member.id}:${member.role}`,
        reason: `role "${member.role}" chưa có mapping duyệt ROSTER_ROLE_TO_POSITION`
      })
      continue
    }

    // departmentCode của role mapping phải TỒN TẠI (từ group mapping hoặc DB) —
    // migration không tự tạo department theo role (spec BO-007 điểm 4).
    const posDeptId =
      findDeptByCode(roleMap.departmentCode)?.departmentId ??
      ensuredDeptIds.get(roleMap.departmentCode) ??
      null
    if (!posDeptId) {
      report.unresolved.push({
        kind: 'role',
        origin: `${member.id}:${member.role}`,
        reason: `departmentCode "${roleMap.departmentCode}" của role mapping không tồn tại`
      })
      continue
    }

    const posEnsured = ensurePosition(dep, posDeptId, roleMap.title, roleMap.level)
    if (posEnsured.error) {
      report.unresolved.push({
        kind: 'conflict',
        origin: `${member.id}:${member.role}`,
        reason: `createPosition "${roleMap.title}" fail: ${posEnsured.error}`
      })
      continue
    }
    if (!posEnsured.id) {
      report.unresolved.push({
        kind: 'role',
        origin: `${member.id}:${member.role}`,
        reason: `position "${roleMap.title}" level "${roleMap.level}" không tạo được`
      })
      continue
    }
    if (posEnsured.created) {
      report.positionsCreated++
    }

    if (hasActiveAssignment(botId, posEnsured.id)) {
      report.skippedExisting++
    } else {
      if (!dep.dryRun) {
        try {
          assignPosition({
            botId,
            positionId: posEnsured.id,
            departmentId: posDeptId,
            assignmentType: 'primary',
            actor: dep.actor
          })
        } catch (e) {
          report.unresolved.push({
            kind: 'conflict',
            origin: `${member.id}:${posEnsured.id}`,
            reason: `assignPosition "${botId}" fail: ${errMessage(e)}`
          })
          continue
        }
      }
      report.assignmentsCreated++
    }
  }

  // dedupe unresolved by kind+origin
  const seenUnresolved = new Set<string>()
  report.unresolved = report.unresolved.filter((u) => {
    const k = `${u.kind}:${u.origin}`
    if (seenUnresolved.has(k)) {
      return false
    }
    seenUnresolved.add(k)
    return true
  })

  return report
}

/** Dual-read compat: merge roster cũ + registry theo botId. registry-only bot
 *  KHÔNG được tổng hợp (import bot qua ensureRosterBots là đường riêng). */
export function listMembersCompat(): CompanyRosterMemberCompat[] {
  const members = listRosterMembers()
  const result: CompanyRosterMemberCompat[] = []

  for (const m of members) {
    const botId = resolveBotId(m)
    let registryStatus: BotRegistryStatus | null = null
    let departmentIds: string[] = []
    if (botId) {
      const bot = getBot(botId)
      if (bot) {
        registryStatus = bot.status
        departmentIds = listBotMemberships(botId)
          .filter((mem) => mem.status === 'active')
          .map((mem) => mem.departmentId)
      }
    }
    result.push({ ...m, botId, registryStatus, departmentIds })
  }
  return result
}
