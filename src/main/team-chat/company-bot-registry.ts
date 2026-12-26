/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// Bot Registry BO-004 — bảng company_bot_registry + audit company_audit_events
// (migration v14). Adapter là lớp đọc mới SONG SONG với company roster cũ:
// CompanyRosterMember GIỮ NGUYÊN, không dual-write. Mutation chỉ qua hàm service
// dưới đây (plan §7.3: không ai ghi table trực tiếp) — mỗi mutation ghi 1 audit
// event ATOMIC (BEGIN/COMMIT chung transaction với row chính). botId canonical
// KHÔNG suy luận từ tên (plan §7.4): identityRef convention `bots:<botId>` trỏ
// về Bots system — SOUL/MEMORY vẫn 1 nguồn sự thật ở Bots, registry chỉ giữ
// con trỏ identity.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { listAllBotSeats } from './bot-seat-map'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  BotRegistryMigrationReport,
  BotRegistryStatus,
  BotSource,
  CompanyAuditEvent,
  CompanyBotRecord
} from '../../shared/company/company-bot-types'

const SOURCES: readonly BotSource[] = ['native', 'adopted']
const STATUSES: readonly BotRegistryStatus[] = ['active', 'inactive', 'suspended', 'retired']

/** Convention identityRef — 1 bot Bots = 1 record registry (UNIQUE ở DB). */
export function botIdentityRef(botId: string): string {
  return `bots:${botId}`
}

/** Gỡ botId từ identityRef CHÍNH XÁC prefix `bots:` — không suy luận botId từ
 *  tên (plan §7.4); ref sai prefix / rỗng → null, caller tự quyết (không đoán). */
export function botIdFromIdentityRef(identityRef: string): string | null {
  if (!identityRef.startsWith('bots:')) {
    return null
  }
  const botId = identityRef.slice('bots:'.length)
  return botId === '' ? null : botId
}

type RegistryRow = {
  bot_id: unknown
  identity_ref: unknown
  source: unknown
  status: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToRecord(row: RegistryRow): CompanyBotRecord {
  return {
    botId: String(row.bot_id),
    identityRef: String(row.identity_ref),
    source: row.source as BotSource,
    status: row.status as BotRegistryStatus,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`company_bot_registry: ${field} bắt buộc không rỗng`)
  }
}

/** Why throw NGOÀI withTeamDbVal: val nuốt lỗi write (GH quy ước team-db) —
 *  lỗi validate/duplicate phải nổi lên caller, không im lặng. */
export type RegisterBotInput = {
  botId: string
  source: BotSource
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
  /** Mặc định `bots:<botId>`; cho adopted identity ngoài convention. */
  identityRef?: string
}

type MutationOutcome =
  | { kind: 'ok'; record: CompanyBotRecord }
  | { kind: 'duplicate'; message: string }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

function isUniqueViolation(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code
  if (typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT')) {
    return true
  }
  return String((e as { message?: unknown } | null)?.message ?? '').includes('UNIQUE')
}

/** Đăng ký bot canonical (mutation + audit 'register' trong 1 transaction).
 *  Trùng bot_id/identity_ref → throw (DB UNIQUE là lưới cuối, check trước để
 *  lỗireadable + chống race writer khác chen giữa check và insert). */
export function registerBot(input: RegisterBotInput): CompanyBotRecord {
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('actor', input.actor)
  if (!SOURCES.includes(input.source)) {
    throw new Error(`company_bot_registry: source không hợp lệ — ${String(input.source)}`)
  }
  const identityRef = input.identityRef ?? botIdentityRef(input.botId)
  assertNonEmpty('identityRef', identityRef)
  const now = Date.now()
  const record: CompanyBotRecord = {
    botId: input.botId,
    identityRef,
    source: input.source,
    status: 'active',
    createdAt: now,
    updatedAt: now
  }
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const clash = db
        .prepare('SELECT bot_id FROM company_bot_registry WHERE identity_ref = ? OR bot_id = ?')
        .get(identityRef, input.botId)
      if (clash !== undefined && clash !== null) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'duplicate',
          message: `bot đã tồn tại trong registry — identityRef=${identityRef} / botId=${input.botId}`
        }
        return
      }
      db.prepare(
        `INSERT INTO company_bot_registry (bot_id, identity_ref, source, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        record.botId,
        record.identityRef,
        record.source,
        record.status,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'register',
        subjectType: 'bot',
        subjectId: record.botId,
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
            message: `bot đã tồn tại trong registry (UNIQUE race) — identityRef=${identityRef} / botId=${input.botId}`
          }
        : { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error(
      'company_bot_registry: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // sau guard null outcome narrow về never; cast ngược union để đọc .kind
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'duplicate') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_bot_registry: register FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_bot_registry: register FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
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

type AuditRow = {
  event_id: unknown
  actor: unknown
  action: unknown
  subject_type: unknown
  subject_id: unknown
  before_json: unknown
  after_json: unknown
  created_at: unknown
}

function rowToAudit(row: AuditRow): CompanyAuditEvent {
  return {
    eventId: String(row.event_id),
    actor: String(row.actor),
    action: String(row.action),
    subjectType: String(row.subject_type),
    subjectId: String(row.subject_id),
    beforeJson: row.before_json === null ? null : String(row.before_json),
    afterJson: row.after_json === null ? null : String(row.after_json),
    createdAt: Number(row.created_at)
  }
}

/** Audit trail — filter theo subject (BO-004: subjectType 'bot'); mới nhất trước. */
export function listAuditEvents(
  subjectType?: string,
  subjectId?: string,
  limit = 100
): CompanyAuditEvent[] {
  const clauses: string[] = []
  const params: string[] = []
  if (subjectType !== undefined) {
    clauses.push('subject_type = ?')
    params.push(subjectType)
  }
  if (subjectId !== undefined) {
    clauses.push('subject_id = ?')
    params.push(subjectId)
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  params.push(String(limit))
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare(
              `SELECT * FROM company_audit_events ${where} ORDER BY created_at DESC, rowid DESC LIMIT ?`
            )
            .all(...params) as AuditRow[]
        ).map(rowToAudit),
      []
    ) ?? []
  )
}

export function getBot(botId: string): CompanyBotRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db.prepare('SELECT * FROM company_bot_registry WHERE bot_id = ?').get(botId) as
      | RegistryRow
      | undefined
    return row === undefined ? null : rowToRecord(row)
  }, null)
}

export function listBots(): CompanyBotRecord[] {
  return (
    withTeamDbVal((db: TeamDb) =>
      (db.prepare('SELECT * FROM company_bot_registry ORDER BY bot_id').all() as RegistryRow[]).map(
        rowToRecord
      )
    ) ?? []
  )
}

/** Resolve identity CHÍNH XÁC theo identity_ref (exact lookup, không suy luận). */
export function resolveIdentity(identityRef: string): CompanyBotRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_bot_registry WHERE identity_ref = ?')
      .get(identityRef) as RegistryRow | undefined
    return row === undefined ? null : rowToRecord(row)
  }, null)
}

/** Đổi vòng đời (mutation + audit 'set_status' before/after, 1 transaction).
 *  Status y nguyên cũ → KHÔNG phải mutation → không ghi audit (comment tại
 *  test). Bot không tồn tại → throw. */
export function setBotStatus(
  botId: string,
  status: BotRegistryStatus,
  actor: string
): CompanyBotRecord {
  assertNonEmpty('botId', botId)
  assertNonEmpty('actor', actor)
  if (!STATUSES.includes(status)) {
    throw new Error(`company_bot_registry: status không hợp lệ — ${String(status)}`)
  }
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db.prepare('SELECT * FROM company_bot_registry WHERE bot_id = ?').get(botId) as
        | RegistryRow
        | undefined
      if (row === undefined) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      const before = rowToRecord(row)
      if (before.status === status) {
        db.exec('ROLLBACK')
        outcome = { kind: 'ok', record: before }
        return
      }
      const now = Date.now()
      const after: CompanyBotRecord = { ...before, status, updatedAt: now }
      db.prepare('UPDATE company_bot_registry SET status = ?, updated_at = ? WHERE bot_id = ?').run(
        after.status,
        after.updatedAt,
        after.botId
      )
      insertAuditEvent(db, {
        actor,
        action: 'set_status',
        subjectType: 'bot',
        subjectId: after.botId,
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
    throw new Error(
      'company_bot_registry: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`company_bot_registry: không có bot ${botId}`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_bot_registry: set_status FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_bot_registry: set_status FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
}

/** Bootstrap seed (plan §5 bước bootstrap): registry RỖNG → seed native từ
 *  Bots system qua identity thật hiện có (ghế bot kv team.chat.botseat.* —
 *  bot-seat-map trỏ kv tới Bots; không hardcode tên bot). Registry ĐÃ CÓ dữ
 *  liệu → no-op {registered: 0} (không re-seed). Ghế botId không hợp lệ →
 *  chỉ liệt kê unresolved trong report, KHÔNG tự active (plan §7.4). */
export function bootstrapBotRegistry(actor = 'bootstrap'): BotRegistryMigrationReport {
  const report: BotRegistryMigrationReport = { registered: 0, unresolved: [] }
  withTeamDbVal((db: TeamDb) => {
    const countRow = db.prepare('SELECT COUNT(*) AS n FROM company_bot_registry').get() as {
      n: unknown
    }
    if (Number(countRow?.n ?? 0) > 0) {
      return
    }
    const seen = new Set<string>()
    for (const seat of listAllBotSeats()) {
      const botId = seat.botId.trim()
      if (botId === '' || botId === 'null' || botId === 'undefined') {
        report.unresolved.push({
          origin: `kv:team.chat.botseat.${seat.room}.${seat.seatId}`,
          reason: `ghế trỏ botId không map được: ${JSON.stringify(seat.botId)}`
        })
        continue
      }
      if (seen.has(botId)) {
        continue // nhiều ghế cùng bot → 1 record (identity không nhân bản)
      }
      seen.add(botId)
      const now = Date.now()
      const record: CompanyBotRecord = {
        botId,
        identityRef: botIdentityRef(botId),
        source: 'native',
        status: 'active',
        createdAt: now,
        updatedAt: now
      }
      db.exec('BEGIN')
      db.prepare(
        `INSERT INTO company_bot_registry (bot_id, identity_ref, source, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        record.botId,
        record.identityRef,
        record.source,
        record.status,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor,
        action: 'register',
        subjectType: 'bot',
        subjectId: record.botId,
        beforeJson: null,
        afterJson: JSON.stringify(record)
      })
      db.exec('COMMIT')
      report.registered += 1
    }
  }, null)
  return report
}
