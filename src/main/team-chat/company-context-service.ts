// Company Context BO-009 (plan §15.3) — read model CHỈ ĐỌC cho Captain /
// Chief of Staff routing + reporting. Aggregation từ 5 bảng company
// (BO-004 registry + BO-005 departments/positions + BO-006
// memberships/assignments) — KHÔNG INSERT/UPDATE/DELETE, KHÔNG audit,
// KHÔNG migration mới (v16 đủ). Đọc qua withTeamDbVal (adapter team-db);
// DB fail → context rỗng / [] (pattern listBots `?? []` — read-only không
// fail-loud), riêng resolveBotHomeDepartment fail-loud (xem dưới).
//
// Quy ước tên (§7.1/§7.4): registry không có display-name — trường *name ĐỔI
// botId; mission ĐỔI description department. KHÔNG suy luận từ SOUL/MEMORY,
// KHÔNG route theo tên/keyword/fuzzy — mọi lookup theo ID tường minh.
// Lift BO-014 (line 1354): 5 trường domain CÓ ở context — activeProjects/
// activeSquads từ company_squads, pendingApprovals từ company_approvals,
// policyVersion từ POLICY_ENGINE_ID; openRisks từ company_risks thật (BO-015).
// BO-013: activeSquadCount + concurrencyLimit CÓ ở workforce — capacity là
// chính sách §8.1, có nguồn (company_squad_members).
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  PositionLevel,
  MembershipType,
  AssignmentStatus
} from '../../shared/company/company-org-types'
import type { BotRegistryStatus } from '../../shared/company/company-bot-types'
import { DEFAULT_BOT_CONCURRENCY_LIMIT } from '../../shared/company/company-allocator-types'
import { POLICY_ENGINE_ID } from './company-policy-engine'
import type {
  CompanyContext,
  CompanyDigest,
  DepartmentMember,
  DepartmentSummary,
  PositionSummary,
  WorkforceSummary
} from '../../shared/company/company-context-types'

// Rows đọc thô từ DB — cột snake_case, cast có chủ đích như các service BO-004/005/006.
type DeptRow = {
  department_id: unknown
  code: unknown
  name: unknown
  description: unknown
  head_bot_id: unknown
}

type PositionRow = {
  position_id: unknown
  department_id: unknown
  title: unknown
  level: unknown
}

type BotRow = {
  bot_id: unknown
  status: unknown
}

type MembershipRow = {
  membership_id: unknown
  bot_id: unknown
  department_id: unknown
  membership_type: unknown
  status: unknown
  valid_from: unknown
}

type AssignmentRow = {
  assignment_id: unknown
  bot_id: unknown
  position_id: unknown
  department_id: unknown
  status: unknown
  valid_from: unknown
}

function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value)
}

/** Snapshot tổ chức 1 lần đọc — mỗi bảng 1 SELECT trong cùng mở DB. DB fail →
 *  context rỗng (generatedAt vẫn là thời điểm đọc). */
export function getCompanyContext(): CompanyContext {
  const generatedAt = Date.now()
  return (
    withTeamDbVal((db: TeamDb): CompanyContext => {
      const deptRows = db
        .prepare('SELECT * FROM company_departments ORDER BY code')
        .all() as DeptRow[]
      const positionRows = db
        .prepare('SELECT * FROM company_positions ORDER BY department_id, title')
        .all() as PositionRow[]
      const botRows = db
        .prepare('SELECT * FROM company_bot_registry ORDER BY bot_id')
        .all() as BotRow[]
      const membershipRows = db
        .prepare(
          "SELECT * FROM company_memberships WHERE status = 'active' ORDER BY valid_from, membership_id"
        )
        .all() as MembershipRow[]
      const assignmentRows = db
        .prepare(
          "SELECT * FROM company_position_assignments WHERE status = 'active' ORDER BY valid_from, assignment_id"
        )
        .all() as AssignmentRow[]
      // BO-013 §8.1 capacity: active squad membership count per bot — 1 query
      // GROUP BY (status='active' + validTo null/> generatedAt, pattern §8.1).
      const activeSquadsByBot = new Map<string, number>()
      const squadMemberRows = db
        .prepare(
          `SELECT bot_id, COUNT(*) AS n FROM company_squad_members
             WHERE status = 'active' AND (valid_to IS NULL OR valid_to > ?)
             GROUP BY bot_id`
        )
        .all(generatedAt) as { bot_id: unknown; n: unknown }[]
      for (const row of squadMemberRows) {
        activeSquadsByBot.set(String(row.bot_id), Number(row.n))
      }

      // Lift BO-014 (line 1354): domain counts — squad theo project (BO-012),
      // approvals pending (BO-011). openRisks = company_risks status 'open' (BO-015).
      const squadCountRow = db
        .prepare(
          "SELECT COUNT(*) AS n, COUNT(DISTINCT project_id) AS p FROM company_squads WHERE status = 'active'"
        )
        .get() as { n: unknown; p: unknown }
      const pendingApprovalsRow = db
        .prepare("SELECT COUNT(*) AS n FROM company_approvals WHERE decision = 'pending'")
        .get() as { n: unknown }
      const openRisksRow = db
        .prepare("SELECT COUNT(*) AS n FROM company_risks WHERE status = 'open'")
        .get() as { n: unknown }

      const botNameById = new Map(botRows.map((row) => [String(row.bot_id), String(row.bot_id)]))
      const titleByPositionId = new Map(
        positionRows.map((row) => [String(row.position_id), String(row.title)])
      )
      const deptNameById = new Map(
        deptRows.map((row) => [String(row.department_id), String(row.name)])
      )

      const activeMembersByDept = new Map<string, number>()
      const homeByBot = new Map<string, string>()
      for (const row of membershipRows) {
        const departmentId = String(row.department_id)
        activeMembersByDept.set(departmentId, (activeMembersByDept.get(departmentId) ?? 0) + 1)
        if (row.membership_type === 'primary') {
          homeByBot.set(String(row.bot_id), departmentId)
        }
      }

      const titlesByBot = new Map<string, string[]>()
      const activeAssignmentsByPosition = new Map<string, number>()
      for (const row of assignmentRows) {
        const positionId = String(row.position_id)
        activeAssignmentsByPosition.set(
          positionId,
          (activeAssignmentsByPosition.get(positionId) ?? 0) + 1
        )
        const titles = titlesByBot.get(String(row.bot_id)) ?? []
        const title = titleByPositionId.get(positionId)
        if (title !== undefined) {
          titles.push(title)
        }
        titlesByBot.set(String(row.bot_id), titles)
      }

      const departments: DepartmentSummary[] = deptRows.map((row) => {
        const departmentId = String(row.department_id)
        const headBotId = nullableString(row.head_bot_id)
        return {
          departmentId,
          name: String(row.name),
          mission: nullableString(row.description),
          headBotId,
          headName: headBotId === null ? null : (botNameById.get(headBotId) ?? null),
          activeMemberCount: activeMembersByDept.get(departmentId) ?? 0
        }
      })

      const positions: PositionSummary[] = positionRows.map((row) => {
        const positionId = String(row.position_id)
        return {
          positionId,
          title: String(row.title),
          departmentId: String(row.department_id),
          level: row.level as PositionLevel,
          activeAssignmentCount: activeAssignmentsByPosition.get(positionId) ?? 0
        }
      })

      const workforce: WorkforceSummary[] = botRows.map((row) => {
        const botId = String(row.bot_id)
        const homeDepartmentId = homeByBot.get(botId) ?? null
        return {
          botId,
          name: botNameById.get(botId) ?? botId,
          status: row.status as BotRegistryStatus,
          homeDepartmentId,
          homeDepartmentName:
            homeDepartmentId === null ? null : (deptNameById.get(homeDepartmentId) ?? null),
          activePositionTitles: (titlesByBot.get(botId) ?? []).sort(),
          activeSquadCount: activeSquadsByBot.get(botId) ?? 0,
          concurrencyLimit: DEFAULT_BOT_CONCURRENCY_LIMIT
        }
      })

      return {
        departments,
        positions,
        workforce,
        generatedAt,
        activeProjects: Number(squadCountRow?.p ?? 0),
        activeSquads: Number(squadCountRow?.n ?? 0),
        openRisks: Number(openRisksRow?.n ?? 0),
        pendingApprovals: Number(pendingApprovalsRow?.n ?? 0),
        policyVersion: POLICY_ENGINE_ID
      }
    }) ?? {
      departments: [],
      positions: [],
      workforce: [],
      generatedAt,
      activeProjects: 0,
      activeSquads: 0,
      openRisks: 0,
      pendingApprovals: 0,
      policyVersion: POLICY_ENGINE_ID
    }
  )
}

/** Home department của bot = membership primary ĐANG active (duy nhất — BO-006
 *  chặn ở addMembership). Secondary không đếm (plan §3.3). 0 primary → null.
 *  >1 primary active (state ghi ngoài service) → THROW fail-loud, không im
 *  lặng chọn cái đầu — routing Captain cần đúng (§7.4). Throw NGOÀI
 *  withTeamDbVal vì val nuốt lỗi trong callback (GH quy ước team-db); DB fail
 *  cũng fail-loud ở đây (khác các read khác — null là kết quả hợp lệ, không
 *  thể dùng làm tín hiệu lỗi). */
export function resolveBotHomeDepartment(botId: string): string | null {
  const rows = withTeamDbVal(
    (db: TeamDb) =>
      db
        .prepare(
          'SELECT department_id, membership_type, status FROM company_memberships WHERE bot_id = ? ORDER BY valid_from, membership_id'
        )
        .all(botId) as MembershipRow[],
    undefined
  )
  if (rows === undefined) {
    throw new Error(
      `company_context: resolveBotHomeDepartment FAIL — team-chat DB không mở được (botId="${botId}", thấy log [team-db])`
    )
  }
  const activePrimary = rows.filter(
    (row) => row.membership_type === 'primary' && row.status === 'active'
  )
  if (activePrimary.length === 0) {
    return null
  }
  if (activePrimary.length > 1) {
    throw new Error(
      `company_context: bot "${botId}" có ${activePrimary.length} membership primary active (${activePrimary
        .map((row) => String(row.department_id))
        .join(', ')}) — invariant home department đơn gãy, state ghi ngoài service`
    )
  }
  return String(activePrimary[0].department_id)
}

/** Thành viên đang active của 1 department — gồm cả secondary (plan §3.3),
 *  sort theo valid_from rồi membership_id cho ổn định. DB fail → []. */
export function listDepartmentMembers(departmentId: string): DepartmentMember[] {
  return (
    withTeamDbVal((db: TeamDb): DepartmentMember[] => {
      const rows = db
        .prepare(
          "SELECT membership_id, bot_id, membership_type, status, valid_from FROM company_memberships WHERE department_id = ? AND status = 'active' ORDER BY valid_from, membership_id"
        )
        .all(departmentId) as MembershipRow[]
      const botNameById = new Map(
        (db.prepare('SELECT bot_id FROM company_bot_registry').all() as BotRow[]).map((row) => [
          String(row.bot_id),
          String(row.bot_id)
        ])
      )
      return rows.map((row) => ({
        botId: String(row.bot_id),
        name: botNameById.get(String(row.bot_id)) ?? String(row.bot_id),
        membershipType: row.membership_type as MembershipType,
        status: row.status as AssignmentStatus,
        validFrom: Number(row.valid_from)
      }))
    }) ?? []
  )
}

/** Digest số đếm cho báo cáo định kỳ — botCount/departmentCount đếm TẤT CẢ
 *  dòng; các count còn lại chỉ status='active' (xem CompanyDigest). DB fail →
 *  digest zero (generatedAt vẫn là thời điểm đọc). */
export function getCompanyDigest(): CompanyDigest {
  const generatedAt = Date.now()
  return (
    withTeamDbVal((db: TeamDb): CompanyDigest => {
      const bot = db
        .prepare(
          "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS activeCount FROM company_bot_registry"
        )
        .get() as { total: unknown; activeCount: unknown }
      const dept = db
        .prepare(
          'SELECT COUNT(*) AS total, SUM(CASE WHEN head_bot_id IS NOT NULL THEN 1 ELSE 0 END) AS filledHeads FROM company_departments'
        )
        .get() as { total: unknown; filledHeads: unknown }
      const membershipActive = db
        .prepare("SELECT COUNT(*) AS n FROM company_memberships WHERE status = 'active'")
        .get() as { n: unknown }
      const assignmentActive = db
        .prepare("SELECT COUNT(*) AS n FROM company_position_assignments WHERE status = 'active'")
        .get() as { n: unknown }
      return {
        botCount: Number(bot?.total ?? 0),
        activeBotCount: Number(bot?.activeCount ?? 0),
        departmentCount: Number(dept?.total ?? 0),
        filledHeadCount: Number(dept?.filledHeads ?? 0),
        membershipActiveCount: Number(membershipActive?.n ?? 0),
        assignmentActiveCount: Number(assignmentActive?.n ?? 0),
        generatedAt
      }
    }) ?? {
      botCount: 0,
      activeBotCount: 0,
      departmentCount: 0,
      filledHeadCount: 0,
      membershipActiveCount: 0,
      assignmentActiveCount: 0,
      generatedAt
    }
  )
}
