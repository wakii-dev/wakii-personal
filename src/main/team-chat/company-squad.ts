/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// Squad Registry BO-012 (plan §6.1 ProjectService/SquadService — phần squad
// registry) — squad theo project trên company_squads + company_squad_members
// (migration v21). Pattern company-org-service.ts: mutation qua service, audit
// ATOMIC 1 event/mutation, throw NGOÀI withTeamDbVal. SquadService KHÔNG tạo
// Bot Identity mới (§16.2) — lead/bot validate qua getBot, không suy luận từ
// tên. project_id TEXT thuần KHÔNG FK — chưa có bảng project (plan §12.6),
// caller chịu trách nhiệm scope khi dispatch. addSquadMember chốt 3 điều
// (§3.3): assignment tồn tại + cùng bot + còn active. Bot nhiều squad không
// cap (§11 — workload là BO-013). removeSquadMember/closeSquad chỉ status
// flip + valid_to — KHÔNG DELETE (history §22.1).
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { getBot } from './company-bot-registry'
import { getPositionAssignment } from './company-position-service'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'
import type { CompanySquad, CompanySquadMembership } from '../../shared/company/company-squad-types'

type SquadRow = {
  squad_id: unknown
  project_id: unknown
  lead_bot_id: unknown
  status: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToSquad(row: SquadRow): CompanySquad {
  return {
    squadId: String(row.squad_id),
    projectId: String(row.project_id),
    leadBotId:
      row.lead_bot_id === null || row.lead_bot_id === undefined ? null : String(row.lead_bot_id),
    status: row.status as CompanySquad['status'],
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

type SquadMemberRow = {
  membership_id: unknown
  squad_id: unknown
  bot_id: unknown
  assignment_id: unknown
  responsibility: unknown
  status: unknown
  valid_from: unknown
  valid_to: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToMembership(row: SquadMemberRow): CompanySquadMembership {
  return {
    membershipId: String(row.membership_id),
    squadId: String(row.squad_id),
    botId: String(row.bot_id),
    assignmentId: String(row.assignment_id),
    responsibility: String(row.responsibility),
    status: row.status as CompanySquadMembership['status'],
    validFrom: Number(row.valid_from),
    validTo: row.valid_to === null || row.valid_to === undefined ? null : Number(row.valid_to),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`squads: ${field} bắt buộc không rỗng`)
  }
}

function insertAuditEvent(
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
    Date.now()
  )
}

type SquadMutationOutcome =
  | { kind: 'ok'; record: CompanySquad }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

/** Tạo squad theo project: leadBotId cung cấp → phải tồn tại trong
 *  company_bot_registry (getBot BO-004, không suy luận từ tên). Audit action
 *  'squad.create'. */
export function createSquad(input: {
  projectId: string
  leadBotId?: string | null
  actor: string
}): CompanySquad {
  assertNonEmpty('projectId', input.projectId)
  assertNonEmpty('actor', input.actor)
  const leadBotId = input.leadBotId ?? null
  if (leadBotId !== null) {
    assertNonEmpty('leadBotId', leadBotId)
    if (getBot(leadBotId) === null) {
      throw new Error(`squads: lead bot ${leadBotId} không tồn tại trong company_bot_registry`)
    }
  }
  const now = Date.now()
  const record: CompanySquad = {
    squadId: createNonSecureContextUuid(),
    projectId: input.projectId,
    leadBotId,
    status: 'active',
    createdAt: now,
    updatedAt: now
  }
  let outcome: SquadMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      if (leadBotId !== null) {
        const bot = db
          .prepare('SELECT bot_id FROM company_bot_registry WHERE bot_id = ?')
          .get(leadBotId)
        if (bot === undefined || bot === null) {
          db.exec('ROLLBACK')
          outcome = { kind: 'missing' }
          return
        }
      }
      db.prepare(
        `INSERT INTO company_squads
           (squad_id, project_id, lead_bot_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        record.squadId,
        record.projectId,
        record.leadBotId,
        record.status,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'squad.create',
        subjectType: 'squad',
        subjectId: record.squadId,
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
    throw new Error('squads: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // sau guard null outcome narrow về never; cast ngược union để đọc .kind
  const resolved = outcome as SquadMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`squads: lead bot ${leadBotId} không tồn tại trong company_bot_registry`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`squads: createSquad FAIL — ${resolved.message}`)
  }
  return resolved.record
}

export function getSquad(squadId: string): CompanySquad | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db.prepare('SELECT * FROM company_squads WHERE squad_id = ?').get(squadId) as
      | SquadRow
      | undefined
    return row === undefined ? null : rowToSquad(row)
  }, null)
}

/** Toàn bộ squad — filter theo projectId (plan §6.1 squad theo project);
 *  ORDER BY project_id, squad_id (đọc ổn định cho UI). */
export function listSquads(filter: { projectId?: string }): CompanySquad[] {
  const rows =
    filter.projectId === undefined
      ? withTeamDbVal(
          (db: TeamDb) =>
            db
              .prepare('SELECT * FROM company_squads ORDER BY project_id, squad_id')
              .all() as SquadRow[],
          []
        )
      : withTeamDbVal(
          (db: TeamDb) =>
            db
              .prepare(
                'SELECT * FROM company_squads WHERE project_id = ? ORDER BY project_id, squad_id'
              )
              .all(filter.projectId) as SquadRow[],
          []
        )
  return (rows ?? []).map(rowToSquad)
}

type SquadMemberMutationOutcome =
  | { kind: 'ok'; record: CompanySquadMembership }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

/** Thêm bot vào squad (plan §3.3 fence): assignment phải tồn tại VÀ thuộc
 *  đúng bot VÀ còn active — squad đóng roster đóng băng (throw). Bot nhiều
 *  squad + lặp cùng squad KHÔNG cap (§11 — workload là BO-013). Audit action
 *  'squad_member.add'. */
export function addSquadMember(input: {
  squadId: string
  botId: string
  assignmentId: string
  responsibility: string
  actor: string
}): CompanySquadMembership {
  assertNonEmpty('squadId', input.squadId)
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('assignmentId', input.assignmentId)
  assertNonEmpty('responsibility', input.responsibility)
  assertNonEmpty('actor', input.actor)
  const squad = getSquad(input.squadId)
  if (squad === null) {
    throw new Error(`squads: squad ${input.squadId} không tồn tại`)
  }
  if (squad.status === 'closed') {
    throw new Error(`squads: squad ${input.squadId} đã đóng — roster đóng băng`)
  }
  const assignment = getPositionAssignment(input.assignmentId)
  if (assignment === null) {
    throw new Error(`squads: assignment ${input.assignmentId} không tồn tại`)
  }
  if (assignment.botId !== input.botId) {
    throw new Error(
      `squads: assignment ${input.assignmentId} thuộc bot ${assignment.botId}, không phải ${input.botId} (plan §3.3)`
    )
  }
  if (assignment.status !== 'active') {
    throw new Error(`squads: assignment ${input.assignmentId} không còn hiệu lực`)
  }
  if (getBot(input.botId) === null) {
    throw new Error(`squads: bot ${input.botId} không tồn tại trong company_bot_registry`)
  }
  const now = Date.now()
  const record: CompanySquadMembership = {
    membershipId: createNonSecureContextUuid(),
    squadId: input.squadId,
    botId: input.botId,
    assignmentId: input.assignmentId,
    responsibility: input.responsibility,
    status: 'active',
    validFrom: now,
    validTo: null,
    createdAt: now,
    updatedAt: now
  }
  let outcome: SquadMemberMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const squadRow = db
        .prepare('SELECT status FROM company_squads WHERE squad_id = ?')
        .get(input.squadId) as { status: unknown } | undefined
      if (squadRow === undefined || squadRow === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      if (squadRow.status === 'closed') {
        // race: squad đóng giữa check ngoài và insert
        db.exec('ROLLBACK')
        outcome = {
          kind: 'db',
          message: `squads: squad ${input.squadId} đã đóng — roster đóng băng`
        }
        return
      }
      const assignmentRow = db
        .prepare('SELECT bot_id, status FROM company_position_assignments WHERE assignment_id = ?')
        .get(input.assignmentId) as { bot_id: unknown; status: unknown } | undefined
      if (assignmentRow === undefined || assignmentRow === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      if (String(assignmentRow.bot_id) !== input.botId || assignmentRow.status !== 'active') {
        // race: assignment end/chuyển bot giữa check ngoài và insert
        db.exec('ROLLBACK')
        outcome = {
          kind: 'db',
          message: `squads: assignment ${input.assignmentId} không còn hợp lệ (plan §3.3)`
        }
        return
      }
      const botRow = db
        .prepare('SELECT bot_id FROM company_bot_registry WHERE bot_id = ?')
        .get(input.botId)
      if (botRow === undefined || botRow === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        `INSERT INTO company_squad_members
           (membership_id, squad_id, bot_id, assignment_id, responsibility, status, valid_from, valid_to, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.membershipId,
        record.squadId,
        record.botId,
        record.assignmentId,
        record.responsibility,
        record.status,
        record.validFrom,
        record.validTo,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'squad_member.add',
        subjectType: 'squad_membership',
        subjectId: record.membershipId,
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
    throw new Error('squads: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  const resolved = outcome as SquadMemberMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(
      `squads: squad/assignment/bot biến mất giữa check và insert — squadId="${input.squadId}" assignmentId="${input.assignmentId}" botId="${input.botId}"`
    )
  }
  if (resolved.kind === 'db') {
    throw new Error(resolved.message)
  }
  return resolved.record
}

export function getSquadMembership(membershipId: string): CompanySquadMembership | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_squad_members WHERE membership_id = ?')
      .get(membershipId) as SquadMemberRow | undefined
    return row === undefined ? null : rowToMembership(row)
  }, null)
}

/** Toàn bộ membership của 1 squad (mọi status — history giữ nguyên §22.1) —
 *  ORDER BY valid_from, membership_id (đọc ổn định cho UI). */
export function listSquadMembers(squadId: string): CompanySquadMembership[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare(
              'SELECT * FROM company_squad_members WHERE squad_id = ? ORDER BY valid_from, membership_id'
            )
            .all(squadId) as SquadMemberRow[]
        ).map(rowToMembership),
      []
    ) ?? []
  )
}

/** Toàn bộ squad membership của 1 bot (mọi status) — dùng cho workload BO-013. */
export function listBotSquads(botId: string): CompanySquadMembership[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare(
              'SELECT * FROM company_squad_members WHERE bot_id = ? ORDER BY valid_from, membership_id'
            )
            .all(botId) as SquadMemberRow[]
        ).map(rowToMembership),
      []
    ) ?? []
  )
}

/** Rời squad: set status=inactive + valid_to=now — KHÔNG xoá dòng (history
 *  giữ nguyên §22.1). Đã inactive trước đó → no-op trả record, KHÔNG write
 *  KHÔNG audit (pattern endPositionAssignment no-op). Audit action
 *  'squad_member.remove'. */
export function removeSquadMember(
  membershipId: string,
  input: { actor: string }
): CompanySquadMembership {
  assertNonEmpty('actor', input.actor)
  const before = getSquadMembership(membershipId)
  if (before === null) {
    throw new Error(`squads: không có membership ${membershipId}`)
  }
  if (before.status === 'inactive') {
    return before
  }
  const now = Date.now()
  const after: CompanySquadMembership = {
    ...before,
    status: 'inactive',
    validTo: now,
    updatedAt: now
  }
  let outcome: SquadMemberMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT status FROM company_squad_members WHERE membership_id = ?')
        .get(membershipId) as { status: unknown } | undefined
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        'UPDATE company_squad_members SET status = ?, valid_to = ?, updated_at = ? WHERE membership_id = ?'
      ).run(after.status, after.validTo, after.updatedAt, membershipId)
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'squad_member.remove',
        subjectType: 'squad_membership',
        subjectId: membershipId,
        beforeJson: JSON.stringify(before),
        afterJson: JSON.stringify(after)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: after }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // transaction đã rollback — bỏ qua
      }
      outcome = { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('squads: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  const resolved = outcome as SquadMemberMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`squads: không có membership ${membershipId}`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`squads: removeSquadMember FAIL — ${resolved.message}`)
  }
  return resolved.record
}

/** Đóng squad: set status=closed — roster đóng băng (addSquadMember throw),
 *  member giữ nguyên trạng thái riêng (không tự remove, §22.1), KHÔNG xoá
 *  dòng. Đã closed → no-op trả record, KHÔNG write KHÔNG audit. Audit action
 *  'squad.close'. */
export function closeSquad(squadId: string, input: { actor: string }): CompanySquad {
  assertNonEmpty('actor', input.actor)
  const before = getSquad(squadId)
  if (before === null) {
    throw new Error(`squads: squad ${squadId} không tồn tại`)
  }
  if (before.status === 'closed') {
    return before
  }
  const now = Date.now()
  const after: CompanySquad = { ...before, status: 'closed', updatedAt: now }
  let outcome: SquadMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT status FROM company_squads WHERE squad_id = ?')
        .get(squadId) as { status: unknown } | undefined
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare('UPDATE company_squads SET status = ?, updated_at = ? WHERE squad_id = ?').run(
        after.status,
        after.updatedAt,
        squadId
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'squad.close',
        subjectType: 'squad',
        subjectId: squadId,
        beforeJson: JSON.stringify(before),
        afterJson: JSON.stringify(after)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: after }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // transaction đã rollback — bỏ qua
      }
      outcome = { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('squads: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  const resolved = outcome as SquadMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`squads: squad ${squadId} không tồn tại`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`squads: closeSquad FAIL — ${resolved.message}`)
  }
  return resolved.record
}
