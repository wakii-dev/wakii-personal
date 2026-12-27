// BO-014 — CEO goal-to-delivery lifecycle (plan §9.1). Pattern
// company-squad.ts: mutation qua service, audit ATOMIC trong cùng
// transaction, throw NGOÀI withTeamDbVal (outcome union + guard null).
// Status flip 7 giá trị CHECK ở schema v22, guard actor + status ở service.
// Helpers chung (row parse, transitionGoal, audit insert) ở
// lib/company-goal-shared.ts; decision log ở company-decision-log.ts;
// health reports ở company-health-report.ts.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import {
  assertNonEmpty,
  getGoal as getGoalRow,
  insertAuditEvent,
  requireStatus,
  rowToGoal,
  transitionGoal,
  type GoalMutationOutcome,
  type GoalRow
} from './lib/company-goal-shared'
import { getBot } from './company-bot-registry'
import { getSquad, listSquads } from './company-squad'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { GoalRecord, GoalStatus } from '../../shared/company/company-goal-types'
import type {
  CreateGoalInput,
  ClarifyGoalInput,
  PlanGoalInput,
  StartExecutionInput,
  VerifyGoalInput,
  CompleteGoalInput,
  CancelGoalInput
} from '../../shared/company/company-goal-types'

// Public API đầy đủ của BO-014 goal domain qua 1 module — decision log +
// health report sống ở file riêng (max-lines) nhưng re-export từ đây.
export { recordDecision, getDecisionLog, type RecordDecisionInput } from './company-decision-log'
export { generateCompanyHealthReport } from './company-health-report'

/** Owner tạo draft (§9.1 bước 1). owner/ceo bot phải tồn tại (getBot BO-004).
 *  Audit action 'goal.create'. */
export function createGoal(input: CreateGoalInput, actor: string): GoalRecord {
  assertNonEmpty('ownerOutcome', input.ownerOutcome)
  assertNonEmpty('ownerBotId', input.ownerBotId)
  assertNonEmpty('ceoBotId', input.ceoBotId)
  assertNonEmpty('actor', actor)
  if (getBot(input.ownerBotId) === null) {
    throw new Error(`goals: owner bot ${input.ownerBotId} không tồn tại trong company_bot_registry`)
  }
  if (getBot(input.ceoBotId) === null) {
    throw new Error(`goals: ceo bot ${input.ceoBotId} không tồn tại trong company_bot_registry`)
  }
  const now = Date.now()
  const record: GoalRecord = {
    goalId: createNonSecureContextUuid(),
    ownerOutcome: input.ownerOutcome,
    clarifiedGoal: null,
    successMeasures: input.successMeasures ?? [],
    priority: input.priority,
    status: 'draft',
    ownerBotId: input.ownerBotId,
    ceoBotId: input.ceoBotId,
    captainBotId: null,
    projectId: null,
    squadId: null,
    acceptanceCriteria: [],
    dependencies: [],
    createdAt: now,
    updatedAt: now,
    completedAt: null
  }
  let outcome: GoalMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO company_goals
           (goal_id, owner_outcome, clarified_goal, success_measures_json, priority, status,
            owner_bot_id, ceo_bot_id, captain_bot_id, project_id, squad_id,
            acceptance_criteria_json, dependencies_json, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.goalId,
        record.ownerOutcome,
        record.clarifiedGoal,
        JSON.stringify(record.successMeasures),
        record.priority,
        record.status,
        record.ownerBotId,
        record.ceoBotId,
        record.captainBotId,
        record.projectId,
        record.squadId,
        JSON.stringify(record.acceptanceCriteria),
        JSON.stringify(record.dependencies),
        record.createdAt,
        record.updatedAt,
        record.completedAt
      )
      insertAuditEvent(db, {
        actor,
        action: 'goal.create',
        subjectType: 'goal',
        subjectId: record.goalId,
        beforeJson: null,
        afterJson: JSON.stringify(record)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record }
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
  const resolved = outcome as GoalMutationOutcome
  if (resolved.kind === 'db') {
    throw new Error(`goals: createGoal FAIL — ${resolved.message}`)
  }
  return (resolved as { kind: 'ok'; record: GoalRecord }).record
}

/** CEO clarify (§9.1 bước 2): actor phải là ceoBotId của record. Spec ghi
 *  'clarifying'→'planned' nhưng create khởi điểm 'draft' và không service
 *  nào set 'clarifying' — chấp nhận cả draft|clarifying → 'planned' để
 *  pipeline draft không là dead-end (khớp test list đã duyệt). Audit
 *  'goal.clarify'. */
export function clarifyGoal(input: ClarifyGoalInput): GoalRecord {
  assertNonEmpty('goalId', input.goalId)
  assertNonEmpty('clarifiedGoal', input.clarifiedGoal)
  assertNonEmpty('actor', input.actor)
  if (!Array.isArray(input.successMeasures)) {
    throw new Error('goals: successMeasures phải là mảng')
  }
  return transitionGoal(
    input.goalId,
    'goal.clarify',
    input.actor,
    (current) => {
      if (input.actor !== current.ceoBotId) {
        throw new Error(
          `goals: clarify chỉ CEO (${current.ceoBotId}) được làm, actor='${input.actor}'`
        )
      }
      requireStatus(current, ['draft', 'clarifying'], 'clarifyGoal')
    },
    (current) => ({
      ...current,
      clarifiedGoal: input.clarifiedGoal,
      successMeasures: input.successMeasures,
      status: 'planned'
    })
  )
}

/** Captain plan (§9.1 bước 5): actor=captainBotId; projectId phải có squad
 *  (listSquads filter), squadId phải tồn tại + active + khớp project.
 *  Status chấp nhận clarifying|planned → 'planned'. Audit 'goal.plan'. */
export function planGoal(input: PlanGoalInput): GoalRecord {
  assertNonEmpty('goalId', input.goalId)
  assertNonEmpty('captainBotId', input.captainBotId)
  assertNonEmpty('actor', input.actor)
  if (!Array.isArray(input.acceptanceCriteria) || !Array.isArray(input.dependencies)) {
    throw new Error('goals: acceptanceCriteria/dependencies phải là mảng')
  }
  let squad = null as null | ReturnType<typeof getSquad>
  if (input.squadId !== null) {
    assertNonEmpty('squadId', input.squadId)
    squad = getSquad(input.squadId)
    if (squad === null) {
      throw new Error(`goals: squad ${input.squadId} không tồn tại`)
    }
    if (squad.status !== 'active') {
      throw new Error(`goals: squad ${input.squadId} không còn active`)
    }
    if (input.projectId !== null && squad.projectId !== input.projectId) {
      throw new Error(
        `goals: squad ${input.squadId} thuộc project ${squad.projectId}, không khớp projectId ${input.projectId}`
      )
    }
  }
  if (input.projectId !== null) {
    assertNonEmpty('projectId', input.projectId)
    if (listSquads({ projectId: input.projectId }).length === 0) {
      throw new Error(`goals: projectId ${input.projectId} chưa có squad nào (listSquads rỗng)`)
    }
  }
  return transitionGoal(
    input.goalId,
    'goal.plan',
    input.actor,
    (current) => {
      if (input.actor !== input.captainBotId) {
        throw new Error(
          `goals: plan chỉ captain (${input.captainBotId}) được làm, actor='${input.actor}'`
        )
      }
      requireStatus(current, ['clarifying', 'planned'], 'planGoal')
    },
    (current) => ({
      ...current,
      acceptanceCriteria: input.acceptanceCriteria,
      dependencies: input.dependencies,
      projectId: input.projectId,
      squadId: input.squadId,
      captainBotId: input.captainBotId,
      status: 'planned'
    })
  )
}

/** Bắt đầu thi công: 'planned'→'executing'. Audit 'goal.start'. */
export function startExecution(input: StartExecutionInput): GoalRecord {
  assertNonEmpty('goalId', input.goalId)
  assertNonEmpty('actor', input.actor)
  return transitionGoal(
    input.goalId,
    'goal.start',
    input.actor,
    (current) => requireStatus(current, ['planned'], 'startExecution'),
    (current) => ({ ...current, status: 'executing' })
  )
}

/** Verify (§9.1 bước 8 prep): 'executing'→'verifying'; evidenceRefs lưu
 *  trong audit afterJson (GoalRecord không có field — schema cố định). */
export function verifyGoal(input: VerifyGoalInput): GoalRecord {
  assertNonEmpty('goalId', input.goalId)
  assertNonEmpty('actor', input.actor)
  if (!Array.isArray(input.evidenceRefs)) {
    throw new Error('goals: evidenceRefs phải là mảng')
  }
  return transitionGoal(
    input.goalId,
    'goal.verify',
    input.actor,
    (current) => requireStatus(current, ['executing'], 'verifyGoal'),
    (current) => ({ ...current, status: 'verifying' }),
    { evidenceRefs: input.evidenceRefs }
  )
}

/** Hoàn thành: 'verifying'→'done', completedAt=now. Audit 'goal.complete'. */
export function completeGoal(input: CompleteGoalInput): GoalRecord {
  assertNonEmpty('goalId', input.goalId)
  assertNonEmpty('actor', input.actor)
  return transitionGoal(
    input.goalId,
    'goal.complete',
    input.actor,
    (current) => requireStatus(current, ['verifying'], 'completeGoal'),
    (current) => ({ ...current, status: 'done', completedAt: Date.now() })
  )
}

/** Huỷ goal từ mọi status trừ done/cancelled. Lý do lưu trong audit
 *  afterJson. Audit 'goal.cancel'. */
export function cancelGoal(input: CancelGoalInput): GoalRecord {
  assertNonEmpty('goalId', input.goalId)
  assertNonEmpty('reason', input.reason)
  assertNonEmpty('actor', input.actor)
  return transitionGoal(
    input.goalId,
    'goal.cancel',
    input.actor,
    (current) => {
      if (current.status === 'done' || current.status === 'cancelled') {
        throw new Error(`goals: goal ${current.goalId} đang '${current.status}' — không huỷ được`)
      }
    },
    (current) => ({ ...current, status: 'cancelled' }),
    { reason: input.reason }
  )
}

export function getGoal(goalId: string): GoalRecord | null {
  return getGoalRow(goalId)
}

/** Filter status/ownerBotId/captainBotId — ORDER BY created_at, goal_id
 *  (đọc ổn định cho UI). */
export function listGoals(
  filter: { status?: GoalStatus; ownerBotId?: string; captainBotId?: string } = {}
): GoalRecord[] {
  const where: string[] = []
  const params: string[] = []
  if (filter.status !== undefined) {
    where.push('status = ?')
    params.push(filter.status)
  }
  if (filter.ownerBotId !== undefined) {
    where.push('owner_bot_id = ?')
    params.push(filter.ownerBotId)
  }
  if (filter.captainBotId !== undefined) {
    where.push('captain_bot_id = ?')
    params.push(filter.captainBotId)
  }
  const sql = `SELECT * FROM company_goals${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at, goal_id`
  const rows = withTeamDbVal((db: TeamDb) => db.prepare(sql).all(...params) as GoalRow[], [])
  return (rows ?? []).map(rowToGoal)
}
