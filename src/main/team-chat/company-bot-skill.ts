// BO-010A — BotSkill association + evidence provenance (plan §3.2, §7.2,
// §16.2). Bảng company_bot_skills (migration v18) ghi nhận Skill nào gắn
// với Bot nào, nguồn khai báo (source) và evidence. KHÔNG suy permission
// (BO-011 lo sau). Pattern copy company-bot-registry.ts: MutationOutcome
// union, withTeamDbVal + BEGIN/COMMIT, insertAuditEvent cùng transaction,
// validate throw NGOÀI withTeamDbVal vì val nuốt lỗi write, null outcome →
// throw DB-open, cast `outcome as MutationOutcome` sau guard null. Audit
// đọc lại qua listAuditEvents import từ company-bot-registry.ts.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { SKILL_NAME } from './company-skill-catalog'
import { listAuditEvents } from './company-bot-registry'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  BotSkillConfidence,
  BotSkillSource,
  CompanyBotSkillRecord
} from '../../shared/company/company-bot-skill-types'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'

const SOURCES: readonly BotSkillSource[] = ['native', 'legacy-roster', 'owner']

type SkillRow = {
  bot_id: unknown
  skill_id: unknown
  source: unknown
  confidence: unknown
  proficiency: unknown
  evidence_ref: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToRecord(row: SkillRow): CompanyBotSkillRecord {
  return {
    botId: String(row.bot_id),
    skillId: String(row.skill_id),
    source: row.source as BotSkillSource,
    confidence: row.confidence as BotSkillConfidence,
    proficiency: row.proficiency === null ? null : String(row.proficiency),
    evidenceRef: row.evidence_ref === null ? null : String(row.evidence_ref),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`company_bot_skills: ${field} bắt buộc không rỗng`)
  }
}

/** Why throw NGOÀI withTeamDbVal: val nuốt lỗi write (GH quy ước team-db) —
 *  lỗi validate/duplicate phải nổi lên caller, không im lặng. */
export type GrantBotSkillInput = {
  botId: string
  skillId: string
  source: BotSkillSource
  confidence?: BotSkillConfidence
  proficiency?: string
  evidenceRef?: string
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
}

type MutationOutcome =
  | { kind: 'ok'; record: CompanyBotSkillRecord }
  | { kind: 'duplicate'; message: string }
  | { kind: 'missing'; message: string }
  | { kind: 'db'; message: string }

function isUniqueViolation(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code
  if (typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT')) {
    return true
  }
  return String((e as { message?: unknown } | null)?.message ?? '').includes('UNIQUE')
}

/** Cấp skill cho bot (mutation + audit 'grant' trong 1 transaction).
 *  Quy tắc evidence (plan §14.3): confidence 'verified' chỉ được giữ khi
 *  evidenceRef non-empty — rỗng/null → ép 'unverified' (KHÔNG nâng claim lên
 *  verified khi chưa có evidence). Bot không có trong company_bot_registry →
 *  throw (skill không tự đăng ký bot); trùng (bot_id, skill_id) → throw. */
export function grantBotSkill(input: GrantBotSkillInput): CompanyBotSkillRecord {
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('skillId', input.skillId)
  assertNonEmpty('actor', input.actor)
  if (!SOURCES.includes(input.source)) {
    throw new Error(`company_bot_skills: source không hợp lệ — ${String(input.source)}`)
  }
  if (!SKILL_NAME.test(input.skillId)) {
    throw new Error(`company_bot_skills: skillId không khớp SKILL_NAME — ${input.skillId}`)
  }
  const evidenceRef = input.evidenceRef?.trim() ?? ''
  // Rule §14.3: verified KHÔNG giữ khi thiếu evidence — ép về unverified.
  const confidence: BotSkillConfidence =
    evidenceRef !== '' && (input.confidence ?? 'unverified') === 'verified' ? 'verified' : 'unverified'
  const proficiency = input.proficiency?.trim() || null
  const now = Date.now()
  const record: CompanyBotSkillRecord = {
    botId: input.botId,
    skillId: input.skillId,
    source: input.source,
    confidence,
    proficiency,
    evidenceRef: evidenceRef === '' ? null : evidenceRef,
    createdAt: now,
    updatedAt: now
  }
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      // bot KHÔNG có trong registry → throw missing (skill không tự đăng ký bot)
      const bot = db.prepare('SELECT bot_id FROM company_bot_registry WHERE bot_id = ?').get(input.botId)
      if (bot === undefined || bot === null) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'missing',
          message: `company_bot_skills: không có bot ${input.botId} trong registry`
        }
        return
      }
      const clash = db
        .prepare('SELECT bot_id FROM company_bot_skills WHERE bot_id = ? AND skill_id = ?')
        .get(input.botId, input.skillId)
      if (clash !== undefined && clash !== null) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'duplicate',
          message: `skill claim đã tồn tại — ${input.botId}:${input.skillId}`
        }
        return
      }
      db.prepare(
        `INSERT INTO company_bot_skills
           (bot_id, skill_id, source, confidence, proficiency, evidence_ref, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.botId,
        record.skillId,
        record.source,
        record.confidence,
        record.proficiency,
        record.evidenceRef,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'grant',
        subjectType: 'bot_skill',
        subjectId: `${input.botId}:${input.skillId}`,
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
      outcome = isUniqueViolation(e)
        ? {
            kind: 'duplicate',
            message: `skill claim đã tồn tại (UNIQUE race) — ${input.botId}:${input.skillId}`
          }
        : { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('company_bot_skills: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // sau guard null outcome narrow về never; cast ngược union để đọc .kind
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'duplicate') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'missing') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_bot_skills: grant FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_bot_skills: grant FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
}

/** Thu hồi skill (DELETE hẳn + audit 'revoke' 1 transaction). Row không tồn
 *  tại → throw. Plan không có status cho BotSkill — không bịa thêm. */
export function revokeBotSkill(botId: string, skillId: string, actor: string): CompanyBotSkillRecord {
  assertNonEmpty('botId', botId)
  assertNonEmpty('skillId', skillId)
  assertNonEmpty('actor', actor)
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_bot_skills WHERE bot_id = ? AND skill_id = ?')
        .get(botId, skillId) as SkillRow | undefined
      if (row === undefined) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'missing',
          message: `company_bot_skills: không có claim ${botId}:${skillId}`
        }
        return
      }
      const before = rowToRecord(row)
      db.prepare('DELETE FROM company_bot_skills WHERE bot_id = ? AND skill_id = ?').run(botId, skillId)
      insertAuditEvent(db, {
        actor,
        action: 'revoke',
        subjectType: 'bot_skill',
        subjectId: `${botId}:${skillId}`,
        beforeJson: JSON.stringify(before),
        afterJson: null
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: before }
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
    throw new Error('company_bot_skills: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_bot_skills: revoke FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_bot_skills: revoke FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
}

/** Claim theo (botId, skillId), hoặc null khi không có. */
export function getBotSkill(botId: string, skillId: string): CompanyBotSkillRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_bot_skills WHERE bot_id = ? AND skill_id = ?')
      .get(botId, skillId) as SkillRow | undefined
    return row === undefined ? null : rowToRecord(row)
  }, null)
}

/** Mọi record, hoặc theo bot — ORDER BY bot_id, skill_id. */
export function listBotSkills(botId?: string): CompanyBotSkillRecord[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (botId === undefined
          ? db.prepare('SELECT * FROM company_bot_skills ORDER BY bot_id, skill_id').all()
          : db
              .prepare('SELECT * FROM company_bot_skills WHERE bot_id = ? ORDER BY bot_id, skill_id')
              .all(botId)) as SkillRow[],
      []
    )?.map(rowToRecord) ?? []
  )
}

/** Copy private insertAuditEvent (pattern registry — không export bản gốc). */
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

export { listAuditEvents }
