// BO-011 acceptance tests — company_approvals lifecycle (plan §5.2 R4,
// §16.2, §17.4). DB thật. Fence: ApprovalService KHÔNG thực thi action —
// chỉ request → decide 1 lần (idempotent reject) + separation of duties.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_approvals').run()
    db.prepare('DELETE FROM company_audit_events').run()
    return true
  }, false)
})

describe('Approval — request lifecycle', () => {
  it('requestApproval → pending + approver null + audit approval.requested', async () => {
    const svc = await import('./company-approval')

    const record = svc.requestApproval({
      requester: 'b1',
      action: 'deploy-production',
      resource: 'environment:prod',
      reason: 'release 1.2',
      actor: 'b1'
    })
    expect(record.approvalId).toBeTruthy()
    expect(record.requester).toBe('b1')
    expect(record.action).toBe('deploy-production')
    expect(record.resource).toBe('environment:prod')
    expect(record.decision).toBe('pending')
    expect(record.approver).toBeNull()
    expect(record.reason).toBe('release 1.2')
    expect(record.evidenceRef).toBeNull()
    expect(record.createdAt).toBeGreaterThan(0)
    expect(record.updatedAt).toBe(record.createdAt)

    expect(svc.getApproval(record.approvalId)).toEqual(record)

    const reg = await import('./company-bot-registry')
    const events = reg.listAuditEvents('approval', record.approvalId)
    const requested = events.find((e) => e.action === 'approval.requested')
    expect(requested).toBeDefined()
    expect(requested?.actor).toBe('b1')
    expect(requested?.beforeJson).toBeNull()
    expect(JSON.parse(requested?.afterJson ?? '{}')).toEqual(record)
  })

  it('requestApproval reason rỗng → reason null trong record', async () => {
    const svc = await import('./company-approval')
    const record = svc.requestApproval({
      requester: 'b1',
      action: 'merge-pr',
      resource: 'pr:42',
      actor: 'b1'
    })
    expect(record.reason).toBeNull()
  })
})

describe('Approval — recordDecision', () => {
  it('recordDecision approved + evidenceRef → row + audit before(pending)/after(approved)', async () => {
    const svc = await import('./company-approval')
    const requested = svc.requestApproval({
      requester: 'b1',
      action: 'deploy-production',
      resource: 'environment:prod',
      actor: 'b1'
    })

    const decided = svc.recordDecision({
      approvalId: requested.approvalId,
      approver: 'head-bot',
      decision: 'approved',
      evidenceRef: 'ticket:BO-011-1',
      actor: 'head-bot'
    })
    expect(decided.decision).toBe('approved')
    expect(decided.approver).toBe('head-bot')
    expect(decided.evidenceRef).toBe('ticket:BO-011-1')
    expect(decided.updatedAt).toBeGreaterThanOrEqual(requested.updatedAt)
    expect(svc.getApproval(requested.approvalId)).toEqual(decided)

    const reg = await import('./company-bot-registry')
    const events = reg.listAuditEvents('approval', requested.approvalId)
    const decidedEvent = events.find((e) => e.action === 'approval.decided')
    expect(decidedEvent).toBeDefined()
    expect(JSON.parse(decidedEvent?.beforeJson ?? '{}')).toEqual(requested)
    expect(JSON.parse(decidedEvent?.afterJson ?? '{}')).toEqual(decided)
  })

  it('recordDecision denied (không evidenceRef) → decision denied + evidenceRef null', async () => {
    const svc = await import('./company-approval')
    const requested = svc.requestApproval({
      requester: 'b1',
      action: 'merge-pr',
      resource: 'pr:42',
      actor: 'b1'
    })
    const decided = svc.recordDecision({
      approvalId: requested.approvalId,
      approver: 'head-bot',
      decision: 'denied',
      actor: 'head-bot'
    })
    expect(decided.decision).toBe('denied')
    expect(decided.evidenceRef).toBeNull()
  })

  it('recordDecision lần 2 → throw (đã quyết — idempotent reject)', async () => {
    const svc = await import('./company-approval')
    const requested = svc.requestApproval({
      requester: 'b1',
      action: 'deploy-production',
      resource: 'environment:prod',
      actor: 'b1'
    })
    svc.recordDecision({
      approvalId: requested.approvalId,
      approver: 'head-bot',
      decision: 'approved',
      actor: 'head-bot'
    })
    expect(() =>
      svc.recordDecision({
        approvalId: requested.approvalId,
        approver: 'owner-bot',
        decision: 'denied',
        actor: 'owner-bot'
      })
    ).toThrow(/đã có quyết định approved/)
  })

  it('approver === requester → throw (separation of duties §17.4)', async () => {
    const svc = await import('./company-approval')
    const requested = svc.requestApproval({
      requester: 'b1',
      action: 'deploy-production',
      resource: 'environment:prod',
      actor: 'b1'
    })
    expect(() =>
      svc.recordDecision({
        approvalId: requested.approvalId,
        approver: 'b1',
        decision: 'approved',
        actor: 'b1'
      })
    ).toThrow(/separation of duties|không tự duyệt/)
  })

  it('approvalId không tồn tại → throw', async () => {
    const svc = await import('./company-approval')
    expect(() =>
      svc.recordDecision({
        approvalId: 'ghost-approval',
        approver: 'head-bot',
        decision: 'approved',
        actor: 'head-bot'
      })
    ).toThrow(/ghost-approval/)
  })

  it('decision không hợp lệ / rỗng input → throw', async () => {
    const svc = await import('./company-approval')
    const requested = svc.requestApproval({
      requester: 'b1',
      action: 'merge-pr',
      resource: 'pr:42',
      actor: 'b1'
    })
    expect(() =>
      svc.recordDecision({
        approvalId: requested.approvalId,
        approver: 'head-bot',
        decision: 'pending' as 'approved',
        actor: 'head-bot'
      })
    ).toThrow(/decision/)
    expect(() =>
      svc.requestApproval({ requester: '', action: 'merge-pr', resource: 'pr:42', actor: 'b1' })
    ).toThrow(/requester/)
    expect(() =>
      svc.requestApproval({ requester: 'b1', action: '', resource: 'pr:42', actor: 'b1' })
    ).toThrow(/action/)
    expect(() =>
      svc.requestApproval({ requester: 'b1', action: 'merge-pr', resource: '', actor: 'b1' })
    ).toThrow(/resource/)
    expect(() =>
      svc.requestApproval({ requester: 'b1', action: 'merge-pr', resource: 'pr:42', actor: ' ' })
    ).toThrow(/actor/)
  })
})

describe('Approval — list', () => {
  it('listApprovals ORDER BY created_at; filter requester; getApproval null khi thiếu', async () => {
    const svc = await import('./company-approval')
    const a1 = svc.requestApproval({
      requester: 'b1',
      action: 'merge-pr',
      resource: 'pr:1',
      actor: 'b1'
    })
    const a2 = svc.requestApproval({
      requester: 'b2',
      action: 'merge-pr',
      resource: 'pr:2',
      actor: 'b2'
    })

    const all = svc.listApprovals()
    expect(all.map((a) => a.approvalId)).toEqual([a1.approvalId, a2.approvalId])
    expect(svc.listApprovals({ requester: 'b1' }).map((a) => a.approvalId)).toEqual([a1.approvalId])
    expect(svc.listApprovals({ requester: 'ghost' })).toEqual([])
    expect(svc.getApproval('ghost')).toBeNull()
  })
})
