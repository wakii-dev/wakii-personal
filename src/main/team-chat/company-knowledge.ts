/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// BO-015 — Knowledge artifact registry (plan §27.1–27.3). Risk registry ở
// company-risk.ts (tách riêng vì max-lines). FENCE §27.2: Knowledge Service
// KHÔNG tự biến report thành policy — KHÔNG có API ghi company_approvals/
// policy/grants; chỉ registry + retrieval. §27.3: bots nhận REFERENCE
// (contentRef), không nhồi nội dung. Mutation atomic 1 audit/mutation, throw
// NGOÀI withTeamDbVal.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { insertAuditEvent } from './lib/company-goal-shared'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  ArtifactKind,
  ArtifactStatus,
  KnowledgeArtifact,
  PublishArtifactInput,
  SupersedeArtifactInput
} from '../../shared/company/company-knowledge-types'

const ARTIFACT_KINDS: ArtifactKind[] = [
  'project_brief',
  'adr',
  'research_report',
  'codebase_map',
  'task_handoff',
  'test_evidence',
  'release_evidence'
]
const DAY_MS = 86_400_000

type MutationOutcome<T> =
  | { kind: 'ok'; record: T }
  | { kind: 'missing'; message: string }
  | { kind: 'db' }

// Prefix domain riêng (pattern company-approval) — KHÔNG dùng assertNonEmpty
// chung company-goal-shared (prefix 'goals:' cứng).
function assertNonEmpty(field: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`knowledge: ${field} không được rỗng`)
  }
  return value
}

function assertOneOf(field: string, value: string, allowed: string[]): string {
  if (!allowed.includes(value)) {
    throw new Error(`knowledge: ${field} '${value}' không hợp lệ (chỉ ${allowed.join('|')})`)
  }
  return value
}

function rowToArtifact(row: Record<string, unknown>): KnowledgeArtifact {
  return {
    artifactId: String(row.artifact_id),
    kind: String(row.kind) as ArtifactKind,
    title: String(row.title),
    ownerBotId: String(row.owner_bot_id),
    version: Number(row.version),
    source: String(row.source),
    status: String(row.status) as ArtifactStatus,
    freshnessDays: Number(row.freshness_days),
    accessScope: String(row.access_scope),
    contentRef: String(row.content_ref),
    supersededBy:
      row.superseded_by === null || row.superseded_by === undefined
        ? null
        : String(row.superseded_by),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function resolveOutcome<T>(outcome: MutationOutcome<T> | null, op: string): T {
  if (outcome === null) {
    throw new Error(`knowledge: ${op} FAIL — team-chat DB không mở được (thấy log [team-db])`)
  }
  if (outcome.kind === 'missing') {
    throw new Error(outcome.message)
  }
  if (outcome.kind === 'db') {
    throw new Error(`knowledge: ${op} FAIL — DB write lỗi (đã ROLLBACK)`)
  }
  return outcome.record
}

/** Publish artifact mới: version=1, status='published', freshnessDays default
 *  14 (>0 nếu truyền). Audit 'knowledge.publish' (atomic). */
export function publishArtifact(input: PublishArtifactInput): KnowledgeArtifact {
  assertOneOf('kind', assertNonEmpty('kind', input.kind), ARTIFACT_KINDS)
  assertNonEmpty('title', input.title)
  assertNonEmpty('ownerBotId', input.ownerBotId)
  assertNonEmpty('source', input.source)
  assertNonEmpty('accessScope', input.accessScope)
  assertNonEmpty('contentRef', input.contentRef)
  assertNonEmpty('actor', input.actor)
  const freshnessDays = input.freshnessDays ?? 14
  if (typeof freshnessDays !== 'number' || !(freshnessDays > 0)) {
    throw new Error('knowledge: freshnessDays phải > 0')
  }
  const now = Date.now()
  const artifact: KnowledgeArtifact = {
    artifactId: createNonSecureContextUuid(),
    kind: input.kind,
    title: input.title,
    ownerBotId: input.ownerBotId,
    version: 1,
    source: input.source,
    status: 'published',
    freshnessDays,
    accessScope: input.accessScope,
    contentRef: input.contentRef,
    supersededBy: null,
    createdAt: now,
    updatedAt: now
  }
  let outcome: MutationOutcome<KnowledgeArtifact> | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO company_knowledge_artifacts
           (artifact_id, kind, title, owner_bot_id, version, source, status, freshness_days, access_scope, content_ref, superseded_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        artifact.artifactId,
        artifact.kind,
        artifact.title,
        artifact.ownerBotId,
        artifact.version,
        artifact.source,
        artifact.status,
        artifact.freshnessDays,
        artifact.accessScope,
        artifact.contentRef,
        artifact.supersededBy,
        artifact.createdAt,
        artifact.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'knowledge.publish',
        subjectType: 'knowledge',
        subjectId: artifact.artifactId,
        beforeJson: null,
        afterJson: JSON.stringify(artifact)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: artifact }
    } catch {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* connection đã chết — bỏ qua */
      }
      outcome = { kind: 'db' }
    }
    return true
  }, false)
  return resolveOutcome(outcome, 'publishArtifact')
}

export function getArtifact(artifactId: string): KnowledgeArtifact | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_knowledge_artifacts WHERE artifact_id = ?')
      .get(artifactId) as Record<string, unknown> | undefined
    return row ? rowToArtifact(row) : null
  }, null)
}

export function listArtifacts(
  filter: {
    kind?: ArtifactKind
    status?: ArtifactStatus
    ownerBotId?: string
    accessScope?: string
  } = {}
): KnowledgeArtifact[] {
  const clauses: string[] = []
  const args: (string | number)[] = []
  if (filter.kind !== undefined) {
    clauses.push('kind = ?')
    args.push(filter.kind)
  }
  if (filter.status !== undefined) {
    clauses.push('status = ?')
    args.push(filter.status)
  }
  if (filter.ownerBotId !== undefined) {
    clauses.push('owner_bot_id = ?')
    args.push(filter.ownerBotId)
  }
  if (filter.accessScope !== undefined) {
    clauses.push('access_scope = ?')
    args.push(filter.accessScope)
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  return withTeamDbVal((db: TeamDb) => {
    const rows = db
      .prepare(
        `SELECT * FROM company_knowledge_artifacts ${where} ORDER BY created_at, artifact_id`
      )
      .all(...args) as Record<string, unknown>[]
    return rows.map(rowToArtifact)
  }, [])
}

/** Supersede artifact 'published': bản mới version+1 (cùng kind/title/owner/
 *  accessScope/freshnessDays, contentRef/source mới) status 'published'; bản cũ
 *  'superseded' + supersededBy=id mới. Audit 'knowledge.supersede' (atomic,
 *  subjectId=id mới, before=bản cũ, after=bản mới). */
export function supersedeArtifact(input: SupersedeArtifactInput): KnowledgeArtifact {
  assertNonEmpty('artifactId', input.artifactId)
  assertNonEmpty('contentRef', input.contentRef)
  assertNonEmpty('source', input.source)
  assertNonEmpty('actor', input.actor)
  let outcome: MutationOutcome<KnowledgeArtifact> | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_knowledge_artifacts WHERE artifact_id = ?')
        .get(input.artifactId) as Record<string, unknown> | undefined
      if (!row) {
        throw new Error(
          `knowledge: supersedeArtifact — artifact '${input.artifactId}' không tồn tại`
        )
      }
      const old = rowToArtifact(row)
      if (old.status !== 'published') {
        throw new Error(
          `knowledge: supersedeArtifact — chỉ supersede artifact 'published' (hiện '${old.status}')`
        )
      }
      const now = Date.now()
      const fresh: KnowledgeArtifact = {
        artifactId: createNonSecureContextUuid(),
        kind: old.kind,
        title: old.title,
        ownerBotId: old.ownerBotId,
        version: old.version + 1,
        source: input.source,
        status: 'published',
        freshnessDays: old.freshnessDays,
        accessScope: old.accessScope,
        contentRef: input.contentRef,
        supersededBy: null,
        createdAt: now,
        updatedAt: now
      }
      db.prepare(
        `INSERT INTO company_knowledge_artifacts
           (artifact_id, kind, title, owner_bot_id, version, source, status, freshness_days, access_scope, content_ref, superseded_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        fresh.artifactId,
        fresh.kind,
        fresh.title,
        fresh.ownerBotId,
        fresh.version,
        fresh.source,
        fresh.status,
        fresh.freshnessDays,
        fresh.accessScope,
        fresh.contentRef,
        fresh.supersededBy,
        fresh.createdAt,
        fresh.updatedAt
      )
      db.prepare(
        `UPDATE company_knowledge_artifacts SET status = 'superseded', superseded_by = ?, updated_at = ? WHERE artifact_id = ?`
      ).run(fresh.artifactId, now, old.artifactId)
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'knowledge.supersede',
        subjectType: 'knowledge',
        subjectId: fresh.artifactId,
        beforeJson: JSON.stringify(old),
        afterJson: JSON.stringify(fresh)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: fresh }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* connection đã chết — bỏ qua */
      }
      const message = e instanceof Error ? e.message : String(e)
      // Business-throw (missing/non-published) ra NGOÀI với message gốc; còn
      // lại là lỗi DB → kind 'db'.
      outcome = message.startsWith('knowledge: supersedeArtifact —')
        ? { kind: 'missing', message }
        : { kind: 'db' }
    }
    return true
  }, false)
  return resolveOutcome(outcome, 'supersedeArtifact')
}

/** Archive artifact từ 'published'/'draft' → 'archived'. 'superseded'/'archived'
 *  không archive được. Audit 'knowledge.archive' (atomic). */
export function archiveArtifact(artifactId: string, actor: string): KnowledgeArtifact {
  assertNonEmpty('artifactId', artifactId)
  assertNonEmpty('actor', actor)
  let outcome: MutationOutcome<KnowledgeArtifact> | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_knowledge_artifacts WHERE artifact_id = ?')
        .get(artifactId) as Record<string, unknown> | undefined
      if (!row) {
        throw new Error(`knowledge: archiveArtifact — artifact '${artifactId}' không tồn tại`)
      }
      const old = rowToArtifact(row)
      if (old.status !== 'published' && old.status !== 'draft') {
        throw new Error(
          `knowledge: archiveArtifact — chỉ archive từ 'published'/'draft' (hiện '${old.status}')`
        )
      }
      const now = Date.now()
      const updated: KnowledgeArtifact = { ...old, status: 'archived', updatedAt: now }
      db.prepare(
        `UPDATE company_knowledge_artifacts SET status = 'archived', updated_at = ? WHERE artifact_id = ?`
      ).run(now, artifactId)
      insertAuditEvent(db, {
        actor,
        action: 'knowledge.archive',
        subjectType: 'knowledge',
        subjectId: artifactId,
        beforeJson: JSON.stringify(old),
        afterJson: JSON.stringify(updated)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: updated }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* connection đã chết — bỏ qua */
      }
      const message = e instanceof Error ? e.message : String(e)
      outcome = message.startsWith('knowledge: archiveArtifact —')
        ? { kind: 'missing', message }
        : { kind: 'db' }
    }
    return true
  }, false)
  return resolveOutcome(outcome, 'archiveArtifact')
}

/** Artifact còn fresh? now − updatedAt < freshnessDays ngày (strict < — đúng
 *  hạn 14d là stale). Pure function, không đọc DB. */
export function isFresh(artifact: KnowledgeArtifact, now: number = Date.now()): boolean {
  return now - artifact.updatedAt < artifact.freshnessDays * DAY_MS
}
