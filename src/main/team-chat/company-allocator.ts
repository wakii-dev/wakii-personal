// Workforce Allocator BO-013 (plan §8.1, §16.2, §16.3, §22.4/ADR-011) —
// chọn bot làm việc: eligibility boolean 7 điều §8.1 TRƯỚC (mandatory filter),
// scoring CHỈ cho eligible (§16.2 KHÔNG override fail), 7 factor luôn có cho
// mọi candidate (explainable §16.3), tie-break deterministic (điểm →
// activeSquadCount thấp → botId alphabet). Audit ATOMIC 1 event
// 'allocator.evaluate' (pattern company-squad.ts). Chỉ ĐỌC registry/org/skill/
// catalog/policy/squad — KHÔNG sửa service khác, KHÔNG bảng mới. Scoring
// không chạm permission deny: bot deny + mọi factor max vẫn ineligible.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { getBot, listBots } from './company-bot-registry'
import { listBotMemberships } from './company-org-service'
import { getBotSkill } from './company-bot-skill'
import { skillCatalogAllows } from './company-skill-catalog'
import { createPolicyEngine } from './company-policy-engine'
import { listBotSquads, listSquads } from './company-squad'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'
import type {
  AllocationRequest,
  AllocationResult,
  AllocatorCandidate,
  AllocatorFactor
} from '../../shared/company/company-allocator-types'
import { DEFAULT_BOT_CONCURRENCY_LIMIT } from '../../shared/company/company-allocator-types'

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`allocator: ${field} bắt buộc không rỗng`)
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

/** Membership company ĐANG active (status='active' + validTo null hoặc > now). */
function hasActiveCompanyMembership(botId: string, now: number): boolean {
  return listBotMemberships(botId).some((m) => {
    if (m.status !== 'active') {
      return false
    }
    return m.validTo === null || m.validTo > now
  })
}

/** Đếm squad membership ĐANG active của bot — workload chiếm chỗ (§8.1). */
function countActiveSquads(botId: string, now: number): number {
  return listBotSquads(botId).filter((m) => {
    if (m.status !== 'active') {
      return false
    }
    return m.validTo === null || m.validTo > now
  }).length
}

/** Bot có squad active thuộc project này (project_context factor). */
function hasProjectContext(botId: string, projectId: string, now: number): boolean {
  const squadIds = new Set(listSquads({ projectId }).map((s) => s.squadId))
  return listBotSquads(botId).some((m) => {
    if (m.status !== 'active') {
      return false
    }
    if (m.validTo !== null && m.validTo <= now) {
      return false
    }
    return squadIds.has(m.squadId)
  })
}

type AllocMutationOutcome =
  | { kind: 'ok'; record: AllocationResult }
  | { kind: 'db'; message: string }

/** Đánh giá pool bot cho 1 allocation request (plan §8.1): eligibility 7
 *  điều boolean trước — active identity, active company membership, required
 *  skills (association + catalog enabled), policy allow, workload trong
 *  limit, KHÔNG conflict-of-interest. Eligible mới được scoring; ineligible
 *  score 0 + reason trong ineligibleReasons + factors đủ 7. Persist 1 audit
 *  event 'allocator.evaluate' subject 'allocation'. */
export function evaluateAllocation(request: AllocationRequest): AllocationResult {
  assertNonEmpty('action', request.action)
  assertNonEmpty('actor', request.actor)
  const now = Date.now()
  const concurrencyLimit = request.concurrencyLimit ?? DEFAULT_BOT_CONCURRENCY_LIMIT
  const engine = createPolicyEngine()
  const candidates: AllocatorCandidate[] = []
  for (const bot of listBots()) {
    const botId = bot.botId
    const ineligibleReasons: string[] = []
    const factors: AllocatorFactor[] = []
    // 1. identity active
    const identityActive = getBot(botId)?.status === 'active'
    // 2. membership company active
    const membershipActive = hasActiveCompanyMembership(botId, now)
    // 3. required skills
    const missingSkills = request.requiredSkills.filter((skillId) => {
      const assoc = getBotSkill(botId, skillId)
      return assoc === null || !skillCatalogAllows(skillId)
    })
    // 4. policy — chỉ 'allow' pass (deny/approval_required/unknown fail-closed)
    const decision = engine.authorize(request.action, botId, {
      projectId: request.projectId ?? null
    })
    const policyAllowed = decision.effect === 'allow'
    // 5. workload
    const activeSquadCount = countActiveSquads(botId, now)
    const workloadOk = activeSquadCount < concurrencyLimit
    // 6. conflict-of-interest (ADR-011 §22.4)
    const conflict =
      request.independentOfBotId !== null &&
      request.independentOfBotId !== undefined &&
      request.independentOfBotId === botId
    const eligible =
      identityActive &&
      membershipActive &&
      missingSkills.length === 0 &&
      policyAllowed &&
      workloadOk &&
      !conflict
    // factors — đủ 7 cho MỌI candidate (explainable §16.3)
    const skillFitScore = eligible
      ? request.requiredSkills.length * 3 +
        (request.preferredSkills ?? []).filter((s) => getBotSkill(botId, s) !== null).length
      : 0
    factors.push(
      {
        factorId: 'skill_fit',
        score: skillFitScore,
        reason:
          missingSkills.length > 0
            ? `thiếu required skills: ${missingSkills.join(', ')}`
            : `${request.requiredSkills.length} required + ${(request.preferredSkills ?? []).length} preferred`
      },
      {
        factorId: 'capability_permission',
        score: eligible && policyAllowed ? 2 : 0,
        reason:
          decision.effect === 'allow'
            ? 'policy allow'
            : `policy ${decision.effect}: ${(decision as { reason?: string }).reason ?? ''}`
      },
      {
        factorId: 'availability',
        score: eligible && identityActive ? 1 : 0,
        reason: identityActive
          ? 'identity active'
          : `identity ${getBot(botId)?.status ?? 'missing'}`
      },
      {
        factorId: 'workload',
        score: eligible ? Math.max(0, concurrencyLimit - activeSquadCount) : 0,
        reason: `${activeSquadCount}/${concurrencyLimit} squad active`
      },
      {
        factorId: 'project_context',
        score:
          eligible &&
          request.projectId !== null &&
          request.projectId !== undefined &&
          hasProjectContext(botId, request.projectId, now)
            ? 2
            : 0,
        reason:
          request.projectId === null || request.projectId === undefined
            ? 'không có projectId trong request'
            : hasProjectContext(botId, request.projectId, now)
              ? `bot đang trong squad active của project ${request.projectId}`
              : `bot chưa vào squad nào của project ${request.projectId}`
      },
      {
        factorId: 'conflict_of_interest',
        score: 0,
        reason: conflict
          ? `conflict: bot là owner deliverable (${botId} = independentOfBotId)`
          : 'no conflict'
      },
      {
        factorId: 'reliability',
        score: 0,
        reason: 'BO-015 chưa có dữ liệu'
      }
    )
    if (!identityActive) {
      ineligibleReasons.push(`identity ${getBot(botId)?.status ?? 'missing'} — KHÔNG active`)
    }
    if (!membershipActive) {
      ineligibleReasons.push('không có company membership active')
    }
    if (missingSkills.length > 0) {
      ineligibleReasons.push(`thiếu required skills: ${missingSkills.join(', ')}`)
    }
    if (!policyAllowed) {
      ineligibleReasons.push(
        `policy ${decision.effect} action ${request.action}: ${(decision as { reason?: string }).reason ?? 'no reason'}`
      )
    }
    if (!workloadOk) {
      ineligibleReasons.push(
        `workload: ${activeSquadCount}/${concurrencyLimit} squad active — hết limit`
      )
    }
    if (conflict) {
      ineligibleReasons.push(`conflict-of-interest: independentOfBotId = ${botId}`)
    }
    const score = eligible ? factors.reduce((sum, f) => sum + f.score, 0) : 0
    candidates.push({ botId, eligible, score, factors, ineligibleReasons })
  }
  // selected: eligible cao điểm nhất; hòa → ít squad active hơn; vẫn hòa →
  // botId alphabet (deterministic — chạy lại cùng kết quả)
  const eligibleSorted = candidates
    .filter((c) => c.eligible)
    .map((c) => ({
      botId: c.botId,
      score: c.score,
      activeSquadCount: countActiveSquads(c.botId, now)
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.activeSquadCount - b.activeSquadCount ||
        (a.botId < b.botId ? -1 : a.botId > b.botId ? 1 : 0)
    )
  const result: AllocationResult = {
    allocationId: createNonSecureContextUuid(),
    candidates,
    selectedBotId: eligibleSorted.length > 0 ? eligibleSorted[0].botId : null,
    generatedAt: now
  }
  // audit ATOMIC 1 event — pattern company-squad.ts (write fail → throw ngoài)
  let outcome: AllocMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      insertAuditEvent(db, {
        actor: request.actor,
        action: 'allocator.evaluate',
        subjectType: 'allocation',
        subjectId: result.allocationId,
        beforeJson: null,
        afterJson: JSON.stringify(result)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: result }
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
    throw new Error('allocator: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  const resolved = outcome as AllocMutationOutcome
  if (resolved.kind === 'db') {
    throw new Error(`allocator: evaluateAllocation audit FAIL — ${resolved.message}`)
  }
  return resolved.record
}
