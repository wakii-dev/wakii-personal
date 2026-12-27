// BO-014 acceptance tests — CEO goal-to-delivery (plan §9.1 lifecycle,
// §9.2 health reports, line 1539 decision log) qua service company-goal.ts.
// Pattern company-squad.test.ts: DB test dùng chung, tự dọn bảng company_*
// trước mỗi test theo thứ tự FK, audit đo "tăng đúng 1", throw ngoài
// withTeamDbVal fail-loud. Decision log KHÔNG bảng mới — assert trực tiếp
// company_audit_events subject_type='decision'.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_goals').run()
    db.prepare('DELETE FROM company_squad_members').run()
    db.prepare('DELETE FROM company_squads').run()
    db.prepare('DELETE FROM company_permission_grants').run()
    db.prepare('DELETE FROM company_approvals').run()
    db.prepare('DELETE FROM company_capabilities').run()
    db.prepare('DELETE FROM company_bot_skills').run()
    db.prepare('DELETE FROM company_position_assignments').run()
    db.prepare('DELETE FROM company_memberships').run()
    db.prepare('DELETE FROM company_positions').run()
    db.prepare('DELETE FROM company_departments').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    return true
  }, false)
})

function auditCount(): number {
  return withTeamDbVal((db) => {
    const row = db.prepare('SELECT COUNT(*) AS n FROM company_audit_events').get() as { n: unknown }
    return Number(row?.n ?? 0)
  }, 0)
}

function auditRows(
  subjectType: string,
  subjectId: string
): { action: unknown; before_json: unknown; after_json: unknown }[] {
  return withTeamDbVal(
    (db) =>
      db
        .prepare(
          'SELECT action, before_json, after_json FROM company_audit_events WHERE subject_type = ? AND subject_id = ? ORDER BY created_at, event_id'
        )
        .all(subjectType, subjectId) as {
        action: unknown
        before_json: unknown
        after_json: unknown
      }[],
    []
  )
}

/** Fixture: 3 bot owner/ceo/captain + project/squad cho plan. */
async function seedGoal() {
  const reg = await import('./company-bot-registry')
  const squadMod = await import('./company-squad')
  const goal = await import('./company-goal')
  reg.registerBot({ botId: 'owner-bot', source: 'native', actor: 'seed' })
  reg.registerBot({ botId: 'ceo-bot', source: 'native', actor: 'seed' })
  reg.registerBot({ botId: 'captain-bot', source: 'native', actor: 'seed' })
  const squad = squadMod.createSquad({ projectId: 'proj-alpha', actor: 'seed' })
  const created = goal.createGoal(
    {
      ownerOutcome: 'khách hàng tự onboarding không cần hỗ trợ',
      ownerBotId: 'owner-bot',
      ceoBotId: 'ceo-bot',
      priority: 3,
      successMeasures: ['onboarding < 5 phút']
    },
    'seed'
  )
  return { goal, squadMod, squad, created }
}

describe('Goal — createGoal (Owner draft, §9.1 bước 1)', () => {
  it('createGoal ok → status draft + audit goal.create subject goal, audit tăng đúng 1', async () => {
    const { goal, created } = await seedGoal()
    expect(created.status).toBe('draft')
    expect(created.ownerOutcome).toContain('onboarding')
    expect(created.clarifiedGoal).toBeNull()
    expect(created.captainBotId).toBeNull()
    expect(created.completedAt).toBeNull()
    expect(created.createdAt).toBeGreaterThan(0)
    expect(goal.getGoal(created.goalId)).toEqual(created)
    const events = auditRows('goal', created.goalId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('goal.create')
    expect(events[0].before_json).toBeNull()
    expect(JSON.parse(String(events[0].after_json)).status).toBe('draft')
    // seed (registerBot/createSquad) cũng ghi audit — đếm theo subject 'goal'
    const goalAudit = withTeamDbVal((db) => {
      const row = db
        .prepare("SELECT COUNT(*) AS n FROM company_audit_events WHERE subject_type = 'goal'")
        .get() as { n: unknown }
      return Number(row?.n ?? 0)
    }, 0)
    expect(goalAudit).toBe(1)
  })

  it('createGoal owner/ceo bot không tồn tại → throw (getBot, không suy luận)', async () => {
    const { goal } = await seedGoal()
    expect(() =>
      goal.createGoal(
        { ownerOutcome: 'x', ownerBotId: 'ghost-owner', ceoBotId: 'ceo-bot', priority: 1 },
        'seed'
      )
    ).toThrow(/ghost-owner/)
    expect(() =>
      goal.createGoal(
        { ownerOutcome: 'x', ownerBotId: 'owner-bot', ceoBotId: 'ghost-ceo', priority: 1 },
        'seed'
      )
    ).toThrow(/ghost-ceo/)
  })

  it('createGoal ownerOutcome rỗng → throw', async () => {
    const { goal } = await seedGoal()
    expect(() =>
      goal.createGoal(
        { ownerOutcome: '  ', ownerBotId: 'owner-bot', ceoBotId: 'ceo-bot', priority: 1 },
        'seed'
      )
    ).toThrow(/ownerOutcome/)
  })
})

describe('Goal — clarifyGoal (CEO, §9.1 bước 2)', () => {
  it('clarify happy → status planned + clarifiedGoal/successMeasures set + audit goal.clarify có before/after', async () => {
    const { goal, created } = await seedGoal()
    const clarified = goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'onboarding self-serve hoàn chỉnh cho workspace mới',
      successMeasures: ['activation rate > 60%'],
      actor: 'ceo-bot'
    })
    expect(clarified.status).toBe('planned')
    expect(clarified.clarifiedGoal).toContain('self-serve')
    expect(clarified.successMeasures).toEqual(['activation rate > 60%'])
    const events = auditRows('goal', created.goalId)
    expect(events).toHaveLength(2)
    expect(events[1].action).toBe('goal.clarify')
    expect(JSON.parse(String(events[1].before_json)).status).toBe('draft')
    expect(JSON.parse(String(events[1].after_json)).status).toBe('planned')
  })

  it('clarify actor ≠ ceoBotId → throw', async () => {
    const { goal, created } = await seedGoal()
    expect(() =>
      goal.clarifyGoal({
        goalId: created.goalId,
        clarifiedGoal: 'x',
        successMeasures: ['m'],
        actor: 'captain-bot'
      })
    ).toThrow(/ceo/)
  })

  it('clarify goal không tồn tại → throw', async () => {
    const { goal } = await seedGoal()
    expect(() =>
      goal.clarifyGoal({
        goalId: 'goal-missing',
        clarifiedGoal: 'x',
        successMeasures: ['m'],
        actor: 'ceo-bot'
      })
    ).toThrow(/goal-missing/)
  })
})

describe('Goal — planGoal (Captain, §9.1 bước 5)', () => {
  it('plan happy → planned + acceptanceCriteria/dependencies/captain/project/squad set + audit goal.plan', async () => {
    const { goal, created, squad } = await seedGoal()
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    const planned = goal.planGoal({
      goalId: created.goalId,
      acceptanceCriteria: ['e2e onboarding pass'],
      dependencies: ['squad-onboarding'],
      projectId: 'proj-alpha',
      squadId: squad.squadId,
      captainBotId: 'captain-bot',
      actor: 'captain-bot'
    })
    expect(planned.status).toBe('planned')
    expect(planned.acceptanceCriteria).toEqual(['e2e onboarding pass'])
    expect(planned.dependencies).toEqual(['squad-onboarding'])
    expect(planned.captainBotId).toBe('captain-bot')
    expect(planned.projectId).toBe('proj-alpha')
    expect(planned.squadId).toBe(squad.squadId)
    const events = auditRows('goal', created.goalId)
    expect(events[2].action).toBe('goal.plan')
  })

  it('plan actor ≠ captainBotId → throw', async () => {
    const { goal, created, squad } = await seedGoal()
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    expect(() =>
      goal.planGoal({
        goalId: created.goalId,
        acceptanceCriteria: [],
        dependencies: [],
        projectId: 'proj-alpha',
        squadId: squad.squadId,
        captainBotId: 'captain-bot',
        actor: 'owner-bot'
      })
    ).toThrow(/captain/)
  })

  it('plan projectId chưa có squad / squad không tồn tại / squad mismatch project → throw', async () => {
    const { goal, created, squad } = await seedGoal()
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    expect(() =>
      goal.planGoal({
        goalId: created.goalId,
        acceptanceCriteria: [],
        dependencies: [],
        projectId: 'proj-empty',
        squadId: null,
        captainBotId: 'captain-bot',
        actor: 'captain-bot'
      })
    ).toThrow(/proj-empty/)
    expect(() =>
      goal.planGoal({
        goalId: created.goalId,
        acceptanceCriteria: [],
        dependencies: [],
        projectId: null,
        squadId: 'squad-missing',
        captainBotId: 'captain-bot',
        actor: 'captain-bot'
      })
    ).toThrow(/squad-missing/)
    expect(() =>
      goal.planGoal({
        goalId: created.goalId,
        acceptanceCriteria: [],
        dependencies: [],
        projectId: 'proj-other',
        squadId: squad.squadId,
        captainBotId: 'captain-bot',
        actor: 'captain-bot'
      })
    ).toThrow(/không khớp/)
  })

  it('plan khi goal đã executing → throw (guard status)', async () => {
    const { goal, created, squad } = await seedGoal()
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    goal.planGoal({
      goalId: created.goalId,
      acceptanceCriteria: [],
      dependencies: [],
      projectId: 'proj-alpha',
      squadId: squad.squadId,
      captainBotId: 'captain-bot',
      actor: 'captain-bot'
    })
    goal.startExecution({ goalId: created.goalId, actor: 'captain-bot' })
    expect(() =>
      goal.planGoal({
        goalId: created.goalId,
        acceptanceCriteria: [],
        dependencies: [],
        projectId: null,
        squadId: null,
        captainBotId: 'captain-bot',
        actor: 'captain-bot'
      })
    ).toThrow(/planGoal cần status/)
  })
})

describe('Goal — lifecycle thi công → verify → done (§9.1)', () => {
  async function toVerifying() {
    const { goal, created, squad } = await seedGoal()
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    goal.planGoal({
      goalId: created.goalId,
      acceptanceCriteria: ['ac'],
      dependencies: [],
      projectId: 'proj-alpha',
      squadId: squad.squadId,
      captainBotId: 'captain-bot',
      actor: 'captain-bot'
    })
    const executing = goal.startExecution({ goalId: created.goalId, actor: 'captain-bot' })
    const verifying = goal.verifyGoal({
      goalId: created.goalId,
      evidenceRefs: ['pr:42', 'log:abc'],
      actor: 'captain-bot'
    })
    return { goal, created, executing, verifying }
  }

  it('startExecution planned → executing; verify executing → verifying + evidenceRefs trong audit afterJson', async () => {
    const { created, executing, verifying } = await toVerifying()
    expect(executing.status).toBe('executing')
    expect(verifying.status).toBe('verifying')
    const events = auditRows('goal', created.goalId)
    expect(events[3].action).toBe('goal.start')
    const verifyAfter = JSON.parse(String(events[4].after_json))
    expect(events[4].action).toBe('goal.verify')
    expect(verifyAfter.evidenceRefs).toEqual(['pr:42', 'log:abc'])
  })

  it('startExecution từ draft → throw; verify từ planned → throw', async () => {
    const { goal, created } = await seedGoal()
    expect(() => goal.startExecution({ goalId: created.goalId, actor: 'x' })).toThrow(
      /startExecution cần status/
    )
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    expect(() => goal.verifyGoal({ goalId: created.goalId, evidenceRefs: [], actor: 'x' })).toThrow(
      /verifyGoal cần status/
    )
  })

  it('completeGoal verifying → done + completedAt set; complete từ executing → throw', async () => {
    const { goal, created, verifying } = await toVerifying()
    const done = goal.completeGoal({ goalId: created.goalId, actor: 'ceo-bot' })
    expect(done.status).toBe('done')
    expect(done.completedAt).toBeGreaterThan(0)
    expect(done.completedAt).toBeGreaterThanOrEqual(verifying.updatedAt)
    const events = auditRows('goal', created.goalId)
    expect(events[5].action).toBe('goal.complete')
    expect(JSON.parse(String(events[5].after_json)).status).toBe('done')
    expect(() => goal.completeGoal({ goalId: created.goalId, actor: 'ceo-bot' })).toThrow(
      /completeGoal cần status/
    )
  })

  it('cancelGoal executing → cancelled + reason trong audit afterJson; goal done → throw', async () => {
    const { goal, created, executing } = await toVerifying()
    const cancelled = goal.cancelGoal({
      goalId: created.goalId,
      reason: 'thay đổi ưu tiên',
      actor: 'ceo-bot'
    })
    expect(cancelled.status).toBe('cancelled')
    expect(executing.completedAt).toBeNull()
    const events = auditRows('goal', created.goalId)
    expect(events[5].action).toBe('goal.cancel')
    expect(JSON.parse(String(events[5].after_json)).reason).toBe('thay đổi ưu tiên')
    // goal cancelled không cancel lại; goal done không cancel
    expect(() =>
      goal.cancelGoal({ goalId: created.goalId, reason: 'lần 2', actor: 'ceo-bot' })
    ).toThrow(/không huỷ/)
    const goal2 = goal.createGoal(
      { ownerOutcome: 'y', ownerBotId: 'owner-bot', ceoBotId: 'ceo-bot', priority: 1 },
      'seed'
    )
    goal.clarifyGoal({
      goalId: goal2.goalId,
      clarifiedGoal: 'y',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    goal.startExecution({ goalId: goal2.goalId, actor: 'x' })
    goal.verifyGoal({ goalId: goal2.goalId, evidenceRefs: [], actor: 'x' })
    goal.completeGoal({ goalId: goal2.goalId, actor: 'x' })
    expect(() =>
      goal.cancelGoal({ goalId: goal2.goalId, reason: 'muộn', actor: 'ceo-bot' })
    ).toThrow(/không huỷ/)
  })
})

describe('Goal — getGoal/listGoals', () => {
  it('getGoal không có → null; listGoals filter status/ownerBotId/captainBotId', async () => {
    const { goal, created, squad } = await seedGoal()
    expect(goal.getGoal('goal-missing')).toBeNull()
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    goal.planGoal({
      goalId: created.goalId,
      acceptanceCriteria: [],
      dependencies: [],
      projectId: 'proj-alpha',
      squadId: squad.squadId,
      captainBotId: 'captain-bot',
      actor: 'captain-bot'
    })
    const draft2 = goal.createGoal(
      { ownerOutcome: 'goal 2', ownerBotId: 'owner-bot', ceoBotId: 'ceo-bot', priority: 1 },
      'seed'
    )
    expect(goal.listGoals({ status: 'planned' }).map((g) => g.goalId)).toEqual([created.goalId])
    expect(goal.listGoals({ status: 'draft' }).map((g) => g.goalId)).toEqual([draft2.goalId])
    expect(goal.listGoals({ ownerBotId: 'owner-bot' })).toHaveLength(2)
    expect(goal.listGoals({ ownerBotId: 'captain-bot' })).toEqual([])
    expect(goal.listGoals({ captainBotId: 'captain-bot' }).map((g) => g.goalId)).toEqual([
      created.goalId
    ])
    expect(goal.listGoals()).toHaveLength(2)
  })
})

describe('Decision log — recordDecision/getDecisionLog (line 1539)', () => {
  it('recordDecision happy → entry đủ semantics + 1 row company_audit_events subject_type decision', async () => {
    const { goal, created } = await seedGoal()
    const before = auditCount()
    const entry = goal.recordDecision({
      correlationId: createdCorrelation(created.goalId),
      actor: 'ceo-bot',
      action: 'pause-squad',
      rationale: 'capacity cạn, ưu tiên goal khác',
      source: 'capacity-review',
      confidence: 0.85
    })
    expect(entry.decisionId).toBeTruthy()
    expect(entry.actor).toBe('ceo-bot')
    expect(entry.action).toBe('pause-squad')
    expect(entry.rationale).toContain('capacity')
    expect(entry.source).toBe('capacity-review')
    expect(entry.confidence).toBe(0.85)
    expect(entry.createdAt).toBeGreaterThan(0)
    expect(auditCount()).toBe(before + 1)
    const rows = withTeamDbVal((db) => {
      return db
        .prepare(
          "SELECT event_id, actor, action, subject_type, subject_id, after_json FROM company_audit_events WHERE subject_type = 'decision'"
        )
        .all() as {
        event_id: unknown
        actor: unknown
        action: unknown
        subject_type: unknown
        subject_id: unknown
        after_json: unknown
      }[]
    }, [])
    expect(rows).toHaveLength(1)
    expect(String(rows[0].action)).toBe('decision.log')
    expect(String(rows[0].subject_type)).toBe('decision')
    expect(String(rows[0].subject_id)).toBe(entry.correlationId)
    const after = JSON.parse(String(rows[0].after_json))
    expect(after.action).toBe('pause-squad')
    expect(after.confidence).toBe(0.85)
  })

  it('recordDecision confidence ngoài [0,1] / field rỗng → throw', async () => {
    const { goal } = await seedGoal()
    expect(() =>
      goal.recordDecision({
        correlationId: 'c1',
        actor: 'ceo-bot',
        action: 'a',
        rationale: 'r',
        source: 's',
        confidence: 1.5
      })
    ).toThrow(/confidence/)
    expect(() =>
      goal.recordDecision({
        correlationId: 'c1',
        actor: 'ceo-bot',
        action: 'a',
        rationale: 'r',
        source: 's',
        confidence: -0.1
      })
    ).toThrow(/confidence/)
    expect(() =>
      goal.recordDecision({
        correlationId: ' ',
        actor: 'ceo-bot',
        action: 'a',
        rationale: 'r',
        source: 's',
        confidence: 0.5
      })
    ).toThrow(/correlationId/)
  })

  it('getDecisionLog trả đúng thứ tự theo correlationId; correlationId khác → []', async () => {
    const { goal, created } = await seedGoal()
    const correlation = createdCorrelation(created.goalId)
    goal.recordDecision({
      correlationId: correlation,
      actor: 'ceo-bot',
      action: 'first',
      rationale: 'r1',
      source: 's1',
      confidence: 0.5
    })
    goal.recordDecision({
      correlationId: correlation,
      actor: 'captain-bot',
      action: 'second',
      rationale: 'r2',
      source: 's2',
      confidence: 0.9
    })
    goal.recordDecision({
      correlationId: 'khac',
      actor: 'ceo-bot',
      action: 'other',
      rationale: 'r3',
      source: 's3',
      confidence: 0.1
    })
    const log = goal.getDecisionLog(correlation)
    expect(log).toHaveLength(2)
    expect(log[0].action).toBe('first')
    expect(log[1].action).toBe('second')
    expect(log[1].confidence).toBe(0.9)
    expect(log[1].correlationId).toBe(correlation)
    expect(goal.getDecisionLog('empty-correlation')).toEqual([])
  })
})

function createdCorrelation(goalId: string): string {
  return `corr-${goalId}`
}

describe('Company health reports — generateCompanyHealthReport (§9.2)', () => {
  it('6 types: mỗi metric có value/denominator/timeWindow/source/evidenceRef + narrative non-empty', async () => {
    const { goal } = await seedGoal()
    const types = [
      'company',
      'department',
      'project',
      'quality',
      'workforce',
      'governance'
    ] as const
    for (const type of types) {
      const report = goal.generateCompanyHealthReport(type)
      expect(report.reportId).toBeTruthy()
      expect(report.type).toBe(type)
      expect(report.generatedAt).toBeGreaterThan(0)
      const keys = Object.keys(report.metrics)
      expect(keys.length).toBeGreaterThan(0)
      for (const key of keys) {
        const m = report.metrics[key]
        expect(typeof m.value).toBe('number')
        expect(typeof m.denominator).toBe('number')
        expect(m.timeWindow).toBeTruthy()
        expect(m.source).toBeTruthy()
        expect('evidenceRef' in m).toBe(true)
      }
      expect(report.narrative.length).toBeGreaterThan(10)
    }
  })

  it('report type sai → throw', async () => {
    const { goal } = await seedGoal()
    expect(() => goal.generateCompanyHealthReport('galactic' as never)).toThrow(/report type/)
  })

  it('governance đọc pendingApprovals thật từ company_approvals; company đọc deliveryConfidence/blockedOutcomes từ company_goals', async () => {
    const { goal, created } = await seedGoal()
    withTeamDbVal((db) => {
      const now = Date.now()
      db.prepare(
        "INSERT INTO company_approvals (approval_id, requester, action, resource, decision, created_at, updated_at) VALUES ('ap-1', 'smith', 'deploy', 'prod', 'pending', ?, ?)"
      ).run(now, now)
      db.prepare(
        "INSERT INTO company_approvals (approval_id, requester, action, resource, decision, created_at, updated_at) VALUES ('ap-2', 'smith', 'deploy', 'prod', 'denied', ?, ?)"
      ).run(now, now)
      return true
    }, false)
    const gov = goal.generateCompanyHealthReport('governance')
    expect(gov.metrics.pendingApprovals.value).toBe(1)
    expect(gov.metrics.deniedActions.value).toBe(1)
    // 1 goal draft (blocked) + sau clarify là planned → blocked giảm
    const company = goal.generateCompanyHealthReport('company')
    expect(company.metrics.blockedOutcomes.value).toBe(1)
    expect(company.metrics.deliveryConfidence.value).toBe(0)
    goal.clarifyGoal({
      goalId: created.goalId,
      clarifiedGoal: 'x',
      successMeasures: ['m'],
      actor: 'ceo-bot'
    })
    const after = goal.generateCompanyHealthReport('company')
    expect(after.metrics.blockedOutcomes.value).toBe(0)
    // workforce/quality là placeholder BO-013/BO-015 — value 0, source khai placeholder
    const workforce = goal.generateCompanyHealthReport('workforce')
    expect(workforce.metrics.availability.value).toBe(0)
    expect(workforce.metrics.availability.source).toContain('placeholder')
  })
})
