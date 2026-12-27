// BO-011 — Permission grant service (plan §7.2, §17.2, §17.4). Scope = JSON
// dims; bot_id/capability_id là cột, FK đảm bảo cha tồn tại. Self-grant chặn
// ở đây (service-level — CHECK không express được). Mỗi mutation + audit
// ATOMIC trong cùng transaction (pattern company-capability.ts).
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { getCapability } from './company-capability'
import { listAuditEvents } from './company-bot-registry'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  GrantPermissionInput,
  PermissionGrant,
  PermissionGrantStatus
} from '../../shared/company/company-policy-types'

type MutationOutcome =
  | { kind: 'ok'; grant: PermissionGrant }
  | { kind: 'duplicate'; grantId: string }
  | { kind: 'missing'; grantId: string }
  | { kind: 'db' }

function assertNonEmpty(field: string, value: string): void {
  if (!value || !value.trim()) {
    throw new Error(`permission_grants: ${field} bắt buộc không rỗng`)
  }
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Error && /SQLITE_CONSTRAINT|UNIQUE constraint failed/i.test(e.message)
}

function rowToGrant(row: Record<string, unknown>): PermissionGrant {
  const scopeRaw = String(row.scope ?? '{}')
  let scope: PermissionGrant['scope']
  try {
    scope = JSON.parse(scopeRaw)
  } catch (e) {
    throw new Error(`permission_grants: scope JSON hỏng (${scopeRaw}): ${String(e)}`)
  }
  const expiresAt = row.expires_at
  return {
    grantId: String(row.grant_id),
    botId: String(row.bot_id),
    capabilityId: String(row.capability_id),
    scope,
    grantedBy: String(row.granted_by),
    reason: String(row.reason),
    policyVersion: String(row.policy_version),
    status: row.status as PermissionGrantStatus,
    expiresAt: expiresAt === null || expiresAt === undefined ? null : Number(expiresAt),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function insertAuditEvent(
  db: TeamDb,
  actor: string,
  action: string,
  subjectId: string,
  beforeJson: string | null,
  afterJson: string | null,
  now: number
): void {
  db.prepare(
    `INSERT INTO company_audit_events
       (event_id, actor, action, subject_type, subject_id, before_json, after_json, created_at)
     VALUES (?, ?, ?, 'permission_grant', ?, ?, ?, ?)`
  ).run(createNonSecureContextUuid(), actor, action, subjectId, beforeJson, afterJson, now)
}

export function grantPermission(input: GrantPermissionInput): PermissionGrant {
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('capabilityId', input.capabilityId)
  assertNonEmpty('grantedBy', input.grantedBy)
  assertNonEmpty('reason', input.reason)
  assertNonEmpty('policyVersion', input.policyVersion)
  assertNonEmpty('actor', input.actor)
  if (input.grantedBy === input.botId) {
    throw new Error(
      `permission_grants: bot ${input.botId} không tự grant cho chính mình (separation of duties §17.4)`
    )
  }
  if (input.scope !== undefined) {
    try {
      JSON.stringify(input.scope)
    } catch (e) {
      throw new Error(`permission_grants: scope không JSON-serializable: ${String(e)}`)
    }
  }
  // FK nuốt im nếu cha thiếu (sqlite FK ON) → check fail-loud TRƯỚC.
  const cap = getCapability(input.capabilityId)
  if (!cap) {
    throw new Error(
      `permission_grants: capability ${input.capabilityId} không tồn tại — grant mồ côi`
    )
  }

  const now = Date.now()
  const scopeJson = JSON.stringify(input.scope ?? {})
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const grantId = createNonSecureContextUuid()
      db.prepare(
        `INSERT INTO company_permission_grants
           (grant_id, bot_id, capability_id, scope, granted_by, reason, policy_version, status, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
      ).run(
        grantId,
        input.botId,
        input.capabilityId,
        scopeJson,
        input.grantedBy,
        input.reason,
        input.policyVersion,
        input.expiresAt ?? null,
        now,
        now
      )
      const row = db
        .prepare('SELECT * FROM company_permission_grants WHERE grant_id = ?')
        .get(grantId) as Record<string, unknown>
      const grant = rowToGrant(row)
      insertAuditEvent(
        db,
        input.actor,
        'permission_grant.granted',
        grantId,
        null,
        JSON.stringify(grant),
        now
      )
      db.exec('COMMIT')
      outcome = { kind: 'ok', grant }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* đã rollback */
      }
      outcome = isUniqueViolation(e) ? { kind: 'duplicate', grantId: '' } : { kind: 'db' }
    }
    return true
  }, false)
  if (outcome === null) {
    throw new Error('permission_grants: ghi FAIL — team-chat DB không mở được')
  }
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'duplicate') {
    throw new Error(
      `permission_grants: grant trùng (UNIQUE) cho ${input.botId}/${input.capabilityId}`
    )
  }
  if (resolved.kind === 'db') {
    throw new Error(
      `permission_grants: ghi grant cho ${input.botId}/${input.capabilityId} FAIL (DB)`
    )
  }
  return (resolved as { kind: 'ok'; grant: PermissionGrant }).grant
}

export function revokeGrant(grantId: string, opts: { actor: string }): PermissionGrant {
  assertNonEmpty('actor', opts.actor)
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const existing = db
        .prepare('SELECT * FROM company_permission_grants WHERE grant_id = ?')
        .get(grantId) as Record<string, unknown> | undefined
      if (!existing) {
        outcome = { kind: 'missing', grantId }
      } else {
        const before = rowToGrant(existing)
        const now = Date.now()
        db.prepare(
          'UPDATE company_permission_grants SET status = ?, updated_at = ? WHERE grant_id = ?'
        ).run('revoked', now, grantId)
        const row = db
          .prepare('SELECT * FROM company_permission_grants WHERE grant_id = ?')
          .get(grantId) as Record<string, unknown>
        const after = rowToGrant(row)
        insertAuditEvent(
          db,
          opts.actor,
          'permission_grant.revoked',
          grantId,
          JSON.stringify(before),
          JSON.stringify(after),
          now
        )
        outcome = { kind: 'ok', grant: after }
      }
      db.exec('COMMIT')
    } catch {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* đã rollback */
      }
      outcome = { kind: 'db' }
    }
    return true
  }, false)
  if (outcome === null) {
    throw new Error('permission_grants: ghi FAIL — team-chat DB không mở được')
  }
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`permission_grants: grant ${grantId} không tồn tại`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`permission_grants: revoke grant ${grantId} FAIL (DB)`)
  }
  return (resolved as { kind: 'ok'; grant: PermissionGrant }).grant
}

export function getPermissionGrant(grantId: string): PermissionGrant | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_permission_grants WHERE grant_id = ?')
      .get(grantId) as Record<string, unknown> | undefined
    return row ? rowToGrant(row) : null
  }, null)
}

export type ListPermissionGrantsFilter = {
  botId?: string
  capabilityId?: string
}

export function listPermissionGrants(filter: ListPermissionGrantsFilter = {}): PermissionGrant[] {
  return withTeamDbVal((db: TeamDb) => {
    const where: string[] = []
    const params: (string | number)[] = []
    if (filter.botId !== undefined) {
      where.push('bot_id = ?')
      params.push(filter.botId)
    }
    if (filter.capabilityId !== undefined) {
      where.push('capability_id = ?')
      params.push(filter.capabilityId)
    }
    const sql = `SELECT * FROM company_permission_grants${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at`
    const rows = db.prepare(sql).all(...params) as Record<string, unknown>[]
    return rows.map(rowToGrant)
  }, [])
}

export { listAuditEvents }
