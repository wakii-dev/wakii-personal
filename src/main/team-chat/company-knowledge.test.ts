// BO-015 acceptance tests — Knowledge artifact registry + Risk registry (plan
// §27.1–27.3). publishArtifact 6 validates + defaults (version=1, status=published,
// freshnessDays=14); supersedeArtifact old→superseded+supersededBy new
// version+1 (cùng kind/title/owner/accessScope/freshnessDays); archiveArtifact
// published/draft→archived; isFresh strict < freshnessDays*DAY_MS; openRisk
// status open, updateRisk open→mitigated→closed (closedAt set, closed
// terminal); audit ATOMIC 1 event/mutation; persistence reopen DB; schema v23
// migration (4 bảng + 6 index sqlite_master sorted).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { withTeamDbVal, initTeamDb } from './lib/team-db.mjs'
import type {
  PublishArtifactInput,
  SupersedeArtifactInput,
  ArtifactKind,
  RiskSeverity,
  RiskStatus
} from '../../shared/company/company-knowledge-types'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_learning_entries').run()
    db.prepare('DELETE FROM company_performance_records').run()
    db.prepare('DELETE FROM company_risks').run()
    db.prepare('DELETE FROM company_knowledge_artifacts').run()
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

/** created_at dùng Date.now() — sleep 2ms để 2 record liên tiếp có mốc khác
 *  nhau, ORDER BY created_at đo được thật (không rơi vào tie-break id ngẫu nhiên). */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function artifactInput(overrides: Partial<PublishArtifactInput> = {}): PublishArtifactInput {
  return {
    kind: 'adr',
    title: 'Use Vitest',
    ownerBotId: 'bot-a',
    source: 'dispatch',
    accessScope: 'company',
    contentRef: 'memory://adr-1',
    actor: 'bot-a',
    ...overrides
  }
}

function supersedeInput(overrides: Partial<SupersedeArtifactInput> = {}): SupersedeArtifactInput {
  return {
    artifactId: 'art-1',
    contentRef: 'memory://adr-2',
    source: 'dispatch',
    actor: 'bot-a',
    ...overrides
  }
}

describe('Knowledge — publishArtifact', () => {
  it('happy: version=1, status=published, freshnessDays=14 mặc định, audit knowledge.publish +1', async () => {
    const svc = await import('./company-knowledge')
    const reg = await import('./company-bot-registry')
    const before = auditCount()
    const art = svc.publishArtifact(artifactInput())
    expect(art.artifactId).toBeTruthy()
    expect(art.version).toBe(1)
    expect(art.status).toBe('published')
    expect(art.freshnessDays).toBe(14)
    expect(art.kind).toBe('adr')
    expect(art.title).toBe('Use Vitest')
    expect(art.ownerBotId).toBe('bot-a')
    expect(art.source).toBe('dispatch')
    expect(art.accessScope).toBe('company')
    expect(art.contentRef).toBe('memory://adr-1')
    expect(art.supersededBy).toBeNull()
    expect(art.createdAt).toBeGreaterThan(0)
    expect(art.updatedAt).toBe(art.createdAt)
    expect(auditCount()).toBe(before + 1)
    const events = reg.listAuditEvents('knowledge', art.artifactId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('knowledge.publish')
    expect(events[0].subjectType).toBe('knowledge')
    expect(events[0].beforeJson).toBeNull()
    expect(JSON.parse(events[0].afterJson ?? '{}').title).toBe('Use Vitest')
  })

  it('freshnessDays truyền vào >0 → dùng giá trị đó; 0/âm → throw', async () => {
    const svc = await import('./company-knowledge')
    const art1 = svc.publishArtifact(
      artifactInput({ freshnessDays: 30, contentRef: 'memory://adr-30' })
    )
    expect(art1.freshnessDays).toBe(30)
    expect(() =>
      svc.publishArtifact(artifactInput({ freshnessDays: 0, contentRef: 'memory://adr-0' }))
    ).toThrow(/freshnessDays/)
    expect(() =>
      svc.publishArtifact(artifactInput({ freshnessDays: -1, contentRef: 'memory://adr-neg' }))
    ).toThrow(/freshnessDays/)
  })

  it('validate 6 trường rỗng + kind lạ → throw, không ghi audit', async () => {
    const svc = await import('./company-knowledge')
    expect(() =>
      svc.publishArtifact(artifactInput({ kind: 'unknown' as PublishArtifactInput['kind'] }))
    ).toThrow(/kind/)
    expect(() => svc.publishArtifact(artifactInput({ title: ' ' }))).toThrow(/title/)
    expect(() => svc.publishArtifact(artifactInput({ ownerBotId: '' }))).toThrow(/ownerBotId/)
    expect(() => svc.publishArtifact(artifactInput({ source: '' }))).toThrow(/source/)
    expect(() => svc.publishArtifact(artifactInput({ accessScope: '' }))).toThrow(/accessScope/)
    expect(() => svc.publishArtifact(artifactInput({ contentRef: ' ' }))).toThrow(/contentRef/)
    expect(() => svc.publishArtifact(artifactInput({ actor: '' }))).toThrow(/actor/)
    expect(auditCount()).toBe(0)
  })

  it('persist qua reopen DB — connection mới đọc lại đúng row', async () => {
    const svc = await import('./company-knowledge')
    const art = svc.publishArtifact(artifactInput({ contentRef: 'memory://persist' }))
    const db2 = initTeamDb()
    try {
      const row = db2
        .prepare('SELECT * FROM company_knowledge_artifacts WHERE artifact_id = ?')
        .get(art.artifactId) as Record<string, unknown> | undefined
      expect(row).toBeDefined()
      expect(String(row?.content_ref)).toBe('memory://persist')
      expect(Number(row?.freshness_days)).toBe(14)
      expect(String(row?.status)).toBe('published')
    } finally {
      db2.close()
    }
  })
})

describe('Knowledge — supersedeArtifact', () => {
  it('happy: bản cũ status=superseded + supersededBy=id mới; bản mới version+1, cùng kind/title/owner/accessScope/freshnessDays, status=published, contentRef/source mới; audit knowledge.supersede subjectId=id mới', async () => {
    const svc = await import('./company-knowledge')
    const reg = await import('./company-bot-registry')
    const old = svc.publishArtifact(artifactInput({ title: 'ADR-1', contentRef: 'memory://adr-1' }))
    const fresh = svc.supersedeArtifact(
      supersedeInput({ artifactId: old.artifactId, contentRef: 'memory://adr-2', source: 'review' })
    )
    expect(fresh.artifactId).not.toBe(old.artifactId)
    expect(fresh.version).toBe(old.version + 1)
    expect(fresh.kind).toBe(old.kind)
    expect(fresh.title).toBe(old.title)
    expect(fresh.ownerBotId).toBe(old.ownerBotId)
    expect(fresh.accessScope).toBe(old.accessScope)
    expect(fresh.freshnessDays).toBe(old.freshnessDays)
    expect(fresh.status).toBe('published')
    expect(fresh.contentRef).toBe('memory://adr-2')
    expect(fresh.source).toBe('review')
    expect(fresh.supersededBy).toBeNull()
    // Bản cũ cập nhật
    const oldAfter = svc.getArtifact(old.artifactId)
    expect(oldAfter?.status).toBe('superseded')
    expect(oldAfter?.supersededBy).toBe(fresh.artifactId)
    // Audit
    const events = reg.listAuditEvents('knowledge', fresh.artifactId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('knowledge.supersede')
    expect(events[0].subjectId).toBe(fresh.artifactId)
    expect(JSON.parse(events[0].beforeJson ?? '{}').artifactId).toBe(old.artifactId)
    expect(JSON.parse(events[0].afterJson ?? '{}').artifactId).toBe(fresh.artifactId)
  })

  it('throw: artifactId không tồn tại', async () => {
    const svc = await import('./company-knowledge')
    expect(() => svc.supersedeArtifact(supersedeInput({ artifactId: 'no-such-id' }))).toThrow(
      /không tồn tại/
    )
  })

  it('throw: artifact không phải status=published', async () => {
    const svc = await import('./company-knowledge')
    const art = svc.publishArtifact(artifactInput({ contentRef: 'memory://adr-draft' }))
    svc.archiveArtifact(art.artifactId, 'bot-a')
    expect(() => svc.supersedeArtifact(supersedeInput({ artifactId: art.artifactId }))).toThrow(
      /chỉ supersede artifact 'published'/
    )
    // superseded cũng fail
    const art2 = svc.publishArtifact(artifactInput({ contentRef: 'memory://adr-super' }))
    svc.supersedeArtifact(supersedeInput({ artifactId: art2.artifactId }))
    expect(() => svc.supersedeArtifact(supersedeInput({ artifactId: art2.artifactId }))).toThrow(
      /chỉ supersede artifact 'published'/
    )
  })

  it('validate rỗng + artifactId không tồn tại → throw', async () => {
    const svc = await import('./company-knowledge')
    expect(() => svc.supersedeArtifact(supersedeInput({ artifactId: '' }))).toThrow(/artifactId/)
    expect(() => svc.supersedeArtifact(supersedeInput({ contentRef: '' }))).toThrow(/contentRef/)
    expect(() => svc.supersedeArtifact(supersedeInput({ source: '' }))).toThrow(/source/)
    expect(() => svc.supersedeArtifact(supersedeInput({ actor: '' }))).toThrow(/actor/)
  })
})

describe('Knowledge — archiveArtifact', () => {
  it('happy: published→archived, updatedAt mới; audit knowledge.archive', async () => {
    const svc = await import('./company-knowledge')
    const reg = await import('./company-bot-registry')
    const art = svc.publishArtifact(artifactInput())
    const before = auditCount()
    const archived = svc.archiveArtifact(art.artifactId, 'bot-a')
    expect(archived.status).toBe('archived')
    expect(archived.updatedAt).toBeGreaterThanOrEqual(art.updatedAt)
    expect(archived.artifactId).toBe(art.artifactId)
    expect(auditCount()).toBe(before + 1)
    // 2 event cho cùng subjectId: publish (lúc tạo) + archive (vừa rồi) —
    // listAuditEvents sort mới nhất trước
    const events = reg.listAuditEvents('knowledge', art.artifactId)
    expect(events).toHaveLength(2)
    expect(events[0].action).toBe('knowledge.archive')
    expect(events[1].action).toBe('knowledge.publish')
    expect(events[0].subjectType).toBe('knowledge')
  })

  it('throw: archived→archive', async () => {
    const svc = await import('./company-knowledge')
    const art = svc.publishArtifact(artifactInput())
    svc.archiveArtifact(art.artifactId, 'bot-a')
    expect(() => svc.archiveArtifact(art.artifactId, 'bot-a')).toThrow(
      /chỉ archive từ 'published'\/'draft'/
    )
  })

  it('draft→archive via direct DB insert → service archive thành công', async () => {
    const svc = await import('./company-knowledge')
    const draftId = `draft-${Date.now()}`
    const db = initTeamDb()
    try {
      db.exec('BEGIN')
      db.prepare(
        `INSERT INTO company_knowledge_artifacts
           (artifact_id, kind, title, owner_bot_id, version, source, status, freshness_days, access_scope, content_ref, superseded_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        draftId,
        'adr',
        'Draft ADR',
        'bot-a',
        1,
        'dispatch',
        'draft',
        14,
        'company',
        'memory://draft',
        null,
        Date.now(),
        Date.now()
      )
      db.exec('COMMIT')
    } finally {
      db.close()
    }
    const archived = svc.archiveArtifact(draftId, 'bot-a')
    expect(archived.status).toBe('archived')
  })

  it('validate rỗng → throw', async () => {
    const svc = await import('./company-knowledge')
    expect(() => svc.archiveArtifact('', 'bot-a')).toThrow(/artifactId/)
    expect(() => svc.archiveArtifact('id', '')).toThrow(/actor/)
  })
})

describe('Knowledge — getArtifact + listArtifacts', () => {
  it('getArtifact: tìm thấy roundtrip; không thấy → null', async () => {
    const svc = await import('./company-knowledge')
    const art = svc.publishArtifact(artifactInput())
    expect(svc.getArtifact(art.artifactId)).toEqual(art)
    expect(svc.getArtifact('no-such')).toBeNull()
  })

  it('listArtifacts filter kind / status / ownerBotId / accessScope; ORDER BY created_at, artifact_id', async () => {
    const svc = await import('./company-knowledge')
    const a1 = svc.publishArtifact(artifactInput({ kind: 'adr', title: 'ADR-1' }))
    await sleep(2)
    const a2 = svc.publishArtifact(
      artifactInput({
        kind: 'project_brief',
        title: 'Brief',
        ownerBotId: 'bot-b',
        accessScope: 'department'
      })
    )
    await sleep(2)
    const a3 = svc.publishArtifact(artifactInput({ kind: 'adr', title: 'ADR-2' }))
    const a2arch = svc.archiveArtifact(a2.artifactId, 'bot-a')
    expect(svc.listArtifacts()).toEqual([a1, a2arch, a3])
    expect(svc.listArtifacts({ kind: 'adr' })).toEqual([a1, a3])
    expect(svc.listArtifacts({ status: 'published' })).toEqual([a1, a3])
    expect(svc.listArtifacts({ status: 'archived' })).toEqual([a2arch])
    expect(svc.listArtifacts({ ownerBotId: 'bot-b' })).toEqual([a2arch])
    expect(svc.listArtifacts({ accessScope: 'department' })).toEqual([a2arch])
    expect(svc.listArtifacts({ kind: 'adr', status: 'published' })).toEqual([a1, a3])
    expect(svc.listArtifacts({ kind: 'ghost' as ArtifactKind })).toEqual([])
  })
})

describe('Knowledge — isFresh (pure, strict < freshnessDays*DAY_MS)', () => {
  it('fresh true khi now - updatedAt < freshnessDays*DAY_MS; 15d stale false; đúng 14d false (strict)', async () => {
    const svc = await import('./company-knowledge')
    const art = svc.publishArtifact(artifactInput({ freshnessDays: 14 }))
    const now = art.updatedAt
    expect(svc.isFresh(art, now)).toBe(true)
    expect(svc.isFresh(art, now + 13 * 86_400_000)).toBe(true)
    expect(svc.isFresh(art, now + 14 * 86_400_000)).toBe(false)
    expect(svc.isFresh(art, now + 15 * 86_400_000)).toBe(false)
    // freshnessDays 30
    const art30 = svc.publishArtifact(
      artifactInput({ freshnessDays: 30, contentRef: 'memory://f30' })
    )
    expect(svc.isFresh(art30, art30.updatedAt + 29 * 86_400_000)).toBe(true)
    expect(svc.isFresh(art30, art30.updatedAt + 30 * 86_400_000)).toBe(false)
  })
})

describe('Knowledge — openRisk + updateRisk lifecycle', () => {
  it('openRisk: status=open, closedAt=null, audit risk.open +1', async () => {
    const svc = await import('./company-risk')
    const reg = await import('./company-bot-registry')
    const before = auditCount()
    const risk = svc.openRisk({
      title: 'Flaky tests',
      severity: 'high',
      ownerBotId: 'bot-a',
      actor: 'bot-a',
      linkedGoalId: 'goal-1',
      linkedProjectId: 'proj-1'
    })
    expect(risk.riskId).toBeTruthy()
    expect(risk.status).toBe('open')
    expect(risk.closedAt).toBeNull()
    expect(risk.severity).toBe('high')
    expect(risk.linkedGoalId).toBe('goal-1')
    expect(risk.linkedProjectId).toBe('proj-1')
    expect(auditCount()).toBe(before + 1)
    const events = reg.listAuditEvents('risk', risk.riskId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('risk.open')
    expect(events[0].subjectType).toBe('risk')
  })

  it('updateRisk: open→mitigated→closed (closedAt=now); closed terminal — throw chuyển tiếp từ closed', async () => {
    const svc = await import('./company-risk')
    const risk = svc.openRisk({
      title: 'Risk',
      severity: 'critical',
      ownerBotId: 'bot-a',
      actor: 'bot-a'
    })
    const m1 = svc.updateRisk(risk.riskId, 'mitigated', 'bot-a')
    expect(m1.status).toBe('mitigated')
    expect(m1.closedAt).toBeNull()
    const m2 = svc.updateRisk(risk.riskId, 'closed', 'bot-a')
    expect(m2.status).toBe('closed')
    expect(m2.closedAt).toBeGreaterThan(0)
    expect(() => svc.updateRisk(risk.riskId, 'open', 'bot-a')).toThrow(/đã closed/)
    expect(() => svc.updateRisk(risk.riskId, 'mitigated', 'bot-a')).toThrow(/đã closed/)
  })

  it('throw: riskId không tồn tại; severity/status lạ', async () => {
    const svc = await import('./company-risk')
    expect(() => svc.updateRisk('no-such', 'open', 'bot-a')).toThrow(/không tồn tại/)
    expect(() =>
      svc.openRisk({ title: 't', severity: 'unknown' as RiskSeverity, ownerBotId: 'b', actor: 'a' })
    ).toThrow(/severity/)
    expect(() => svc.updateRisk('id', 'invalid' as RiskStatus, 'a')).toThrow(/status/)
  })

  it('validate rỗng → throw', async () => {
    const svc = await import('./company-risk')
    expect(() =>
      svc.openRisk({ title: '', severity: 'high', ownerBotId: 'b', actor: 'a' })
    ).toThrow(/title/)
    expect(() =>
      svc.openRisk({ title: 't', severity: 'high', ownerBotId: '', actor: 'a' })
    ).toThrow(/ownerBotId/)
    expect(() =>
      svc.openRisk({ title: 't', severity: 'high', ownerBotId: 'b', actor: '' })
    ).toThrow(/actor/)
    expect(() => svc.updateRisk('', 'open', 'a')).toThrow(/riskId/)
    expect(() => svc.updateRisk('id', 'open', '')).toThrow(/actor/)
  })
})

describe('Knowledge — listRisks filters', () => {
  it('filter status / severity / linkedGoalId; ORDER BY created_at, risk_id', async () => {
    const svc = await import('./company-risk')
    const r1 = svc.openRisk({
      title: 'R1',
      severity: 'critical',
      ownerBotId: 'bot-a',
      actor: 'bot-a',
      linkedGoalId: 'goal-1'
    })
    const r2 = svc.openRisk({
      title: 'R2',
      severity: 'high',
      ownerBotId: 'bot-b',
      actor: 'bot-a',
      linkedGoalId: 'goal-1'
    })
    const r3 = svc.openRisk({
      title: 'R3',
      severity: 'medium',
      ownerBotId: 'bot-a',
      actor: 'bot-a',
      linkedGoalId: 'goal-2'
    })
    svc.updateRisk(r1.riskId, 'mitigated', 'bot-a')
    svc.updateRisk(r2.riskId, 'closed', 'bot-a')
    // listRisks() without filter should return all risks regardless of status (sorted by created_at, risk_id)
    const all = svc.listRisks()
    expect(all).toHaveLength(3)
    expect(svc.listRisks({ status: 'open' })).toEqual([r3])
    expect(svc.listRisks({ status: 'mitigated' })).toHaveLength(1)
    expect(svc.listRisks({ status: 'closed' })).toHaveLength(1)
    expect(svc.listRisks({ severity: 'critical' })).toHaveLength(1)
    expect(svc.listRisks({ severity: 'high' })).toHaveLength(1)
    expect(svc.listRisks({ linkedGoalId: 'goal-1' })).toHaveLength(2)
    expect(svc.listRisks({ linkedGoalId: 'goal-2' })).toEqual([r3])
    expect(svc.listRisks({ linkedGoalId: 'none' })).toEqual([])
  })
})

describe('Knowledge — context integration getCompanyContext.openRisks', () => {
  it('openRisks đếm company_risks status=open (2 sau openRisk×2)', async () => {
    const svc = await import('./company-risk')
    const ctxSvc = await import('./company-context-service')
    svc.openRisk({ title: 'R1', severity: 'high', ownerBotId: 'bot-a', actor: 'bot-a' })
    svc.openRisk({ title: 'R2', severity: 'medium', ownerBotId: 'bot-b', actor: 'bot-a' })
    const ctx = ctxSvc.getCompanyContext()
    expect(ctx.openRisks).toBe(2)
  })
})

describe('Knowledge — schema v23 migration (BO-015)', () => {
  it('sqlite_master: 4 bảng + 6 index có tạo (sorted); company_risks insert không FK parent; close/reopen DB data intact; schema_migrations version=23', async () => {
    const db = initTeamDb()
    try {
      const tables = db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'company_%' ORDER BY name`
        )
        .all() as { name: string }[]
      const tableNames = tables.map((t) => t.name)
      expect(tableNames).toContain('company_knowledge_artifacts')
      expect(tableNames).toContain('company_risks')
      expect(tableNames).toContain('company_performance_records')
      expect(tableNames).toContain('company_learning_entries')

      const indexes = db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_company_%' ORDER BY name`
        )
        .all() as { name: string }[]
      const indexNames = indexes.map((i) => i.name).sort()
      expect(indexNames).toContain('idx_company_knowledge_artifacts_kind')
      expect(indexNames).toContain('idx_company_knowledge_artifacts_status')
      expect(indexNames).toContain('idx_company_knowledge_artifacts_owner_bot_id')
      expect(indexNames).toContain('idx_company_knowledge_artifacts_access_scope')
      expect(indexNames).toContain('idx_company_risks_status')
      expect(indexNames).toContain('idx_company_risks_severity')

      // company_risks insert không FK parent — FK không tồn tại (v23 spec)
      db.prepare(
        `INSERT INTO company_risks (risk_id, title, severity, status, linked_goal_id, linked_project_id, owner_bot_id, created_at, updated_at, closed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        'risk-mig-1',
        'Migration risk',
        'high',
        'open',
        null,
        null,
        'bot-a',
        Date.now(),
        Date.now(),
        null
      )

      // Close + reopen DB
      db.close()
      const db2 = initTeamDb()
      try {
        const row = db2
          .prepare('SELECT * FROM company_risks WHERE risk_id = ?')
          .get('risk-mig-1') as Record<string, unknown> | undefined
        expect(row).toBeDefined()
        expect(String(row?.title)).toBe('Migration risk')
        expect(String(row?.status)).toBe('open')

        // schema_migrations version mới nhất (v24 rooms.captain_session_id)
        const mig = db2
          .prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1')
          .get() as { version: unknown } | undefined
        expect(Number(mig?.version ?? 0)).toBeGreaterThanOrEqual(23)
      } finally {
        db2.close()
      }
    } finally {
      // db đã close ở trong — bỏ qua
    }
  })
})
