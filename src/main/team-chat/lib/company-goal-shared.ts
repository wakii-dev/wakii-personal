// BO-014 shared helpers for company-goal, company-decision-log, company-health-report
import { createNonSecureContextUuid } from '../../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './team-db.mjs'
import type { TeamDb } from '../team-chat-worker-autonomy-shared'
import type { CompanyAuditEvent } from '../../../shared/company/company-bot-types'
import type { GoalRecord, GoalStatus } from '../../../shared/company/company-goal-types'

export type GoalRow = {
  goal_id: unknown
  owner_outcome: unknown
  clarified_goal: unknown
  success_measures_json: unknown
  priority: unknown
  status: unknown
  owner_bot_id: unknown
  ceo_bot_id: unknown
  captain_bot_id: unknown
  project_id: unknown
  squad_id: unknown
  acceptance_criteria_json: unknown
  dependencies_json: unknown
  created_at: unknown
  updated_at: unknown
  completed_at: unknown
}

export function parseStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string' || raw === '') {
    return []
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function rowToGoal(row: GoalRow): GoalRecord {
  return {
    goalId: String(row.goal_id),
    ownerOutcome: String(row.owner_outcome),
    clarifiedGoal:
      row.clarified_goal === null || row.clarified_goal === undefined
        ? null
        : String(row.clarified_goal),
    successMeasures: parseStringArray(row.success_measures_json),
    priority: Number(row.priority),
    status: row.status as GoalStatus,
    ownerBotId: String(row.owner_bot_id),
    ceoBotId: String(row.ceo_bot_id),
    captainBotId:
      row.captain_bot_id === null || row.captain_bot_id === undefined
        ? null
        : String(row.captain_bot_id),
    projectId:
      row.project_id === null || row.project_id === undefined ? null : String(row.project_id),
    squadId: row.squad_id === null || row.squad_id === undefined ? null : String(row.squad_id),
    acceptanceCriteria: parseStringArray(row.acceptance_criteria_json),
    dependencies: parseStringArray(row.dependencies_json),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    completedAt:
      row.completed_at === null || row.completed_at === undefined ? null : Number(row.completed_at)
  }
}

export function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`goals: ${field} bắt buộc không rỗng`)
  }
}

// Audit cùng-millisecond: event_id là uuid ngẫu nhiên nên ORDER BY
// created_at, event_id KHÔNG ổn định khi 2 event ghi trong cùng 1ms —
// đồng hồ cục bộ tăng đơn điệu giữ thứ tự ghi.
let lastAuditAt = 0
export function nextAuditAt(): number {
  const now = Date.now()
  lastAuditAt = now > lastAuditAt ? now : lastAuditAt + 1
  return lastAuditAt
}

export function insertAuditEvent(
  db: TeamDb,
  event: Omit<CompanyAuditEvent, 'eventId' | 'createdAt'>
): void {
  db.prepare(
    `INSERT INTO company_audit_events
       (event_id, actor, action, subject_type, subject_id, before_json, after_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    createNonSecureContextUuid(),
    event.actor,
    event.action,
    event.subjectType,
    event.subjectId,
    event.beforeJson,
    event.afterJson,
    nextAuditAt()
  )
}

export type GoalMutationOutcome =
  | { kind: 'ok'; record: GoalRecord }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

export const GOAL_UPDATE_SQL = `UPDATE company_goals SET
  status = ?, clarified_goal = ?, success_measures_json = ?, priority = ?,
  captain_bot_id = ?, project_id = ?, squad_id = ?,
  acceptance_criteria_json = ?, dependencies_json = ?,
  updated_at = ?, completed_at = ?
 WHERE goal_id = ?`

export function updateGoalRow(db: TeamDb, record: GoalRecord): void {
  db.prepare(GOAL_UPDATE_SQL).run(
    record.status,
    record.clarifiedGoal,
    JSON.stringify(record.successMeasures),
    record.priority,
    record.captainBotId,
    record.projectId,
    record.squadId,
    JSON.stringify(record.acceptanceCriteria),
    JSON.stringify(record.dependencies),
    record.updatedAt,
    record.completedAt,
    record.goalId
  )
}

/** 1 transition: guard ngoài (fail-loud sớm) + guard lại trong transaction
 *  (race — throw trong try → ROLLBACK → outcome 'db'), UPDATE full-row,
 *  audit before/after, COMMIT. Throw ngoài withTeamDbVal. */
export function transitionGoal(
  goalId: string,
  action: string,
  actor: string,
  guard: (current: GoalRecord) => void,
  build: (current: GoalRecord) => GoalRecord,
  extras: Record<string, unknown> = {}
): GoalRecord {
  const before = getGoal(goalId)
  if (before === null) {
    throw new Error(`goals: không có goal ${goalId}`)
  }
  guard(before)
  let outcome: GoalMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db.prepare('SELECT * FROM company_goals WHERE goal_id = ?').get(goalId) as
        | GoalRow
        | undefined
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      const current = rowToGoal(row)
      guard(current)
      const after = { ...build(current), updatedAt: Date.now() }
      updateGoalRow(db, after)
      insertAuditEvent(db, {
        actor,
        action,
        subjectType: 'goal',
        subjectId: goalId,
        beforeJson: JSON.stringify(current),
        afterJson: JSON.stringify({ ...after, ...extras })
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: after }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // transaction đã rollback — bỏ qua, goal không giữ lock
      }
      outcome = { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('goals: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // cast ngược union để đọc .kind
  const resolved = outcome as GoalMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`goals: không có goal ${goalId}`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`goals: ${action} FAIL — ${resolved.message}`)
  }
  return resolved.record
}

export function requireStatus(
  current: GoalRecord,
  allowed: GoalStatus[],
  transition: string
): void {
  if (!allowed.includes(current.status)) {
    throw new Error(
      `goals: ${transition} cần status ${allowed.join('|')}, goal ${current.goalId} đang '${current.status}'`
    )
  }
}

// Need getGoal for transitionGoal guard outside - import from company-goal.ts creates cycle
// So we define a minimal getGoal here using withTeamDbVal directly
export function getGoal(goalId: string): GoalRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db.prepare('SELECT * FROM company_goals WHERE goal_id = ?').get(goalId) as
      | GoalRow
      | undefined
    return row === undefined ? null : rowToGoal(row)
  }, null)
}
