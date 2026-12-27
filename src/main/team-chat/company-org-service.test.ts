// BO-005 acceptance tests — Department + Position registry (org + position
// service). CRUD + audit ATOMIC per mutation; duplicate code, head qua adapter
// BO-004, cycle A→B→A chặn ở update; seed 7 department idempotent; migration
// v15 mở/đóng DB mới — bảng tồn tại, dữ liệu giữ nguyên.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác (không nằm FRESH_DB_PER_TEST_FILES) — tự
// dọn bảng company_* trước mỗi test theo thứ tự FK (position → department →
// bot registry → audit).
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_positions').run()
    db.prepare('DELETE FROM company_departments').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    return true
  }, false)
})

describe('Department — CRUD qua service', () => {
  it('createDepartment → getDepartment round-trip đủ trường; listDepartments ORDER BY code', async () => {
    const reg = await import('./company-bot-registry')
    const org = await import('./company-org-service')
    reg.registerBot({ botId: 'smith', source: 'native', actor: 'seed' })
    const parent = org.createDepartment({
      code: 'product',
      name: 'Product',
      description: 'Sản phẩm — discovery, roadmap',
      actor: 'ceo'
    })
    expect(parent.status).toBe('active')
    expect(parent.headBotId).toBeNull()
    expect(parent.parentDepartmentId).toBeNull()

    const child = org.createDepartment({
      code: 'engineering',
      name: 'Engineering',
      description: 'Kỹ thuật — kiến trúc, phát triển',
      headBotId: 'smith',
      parentDepartmentId: parent.departmentId,
      actor: 'ceo'
    })
    expect(child.headBotId).toBe('smith')
    expect(child.parentDepartmentId).toBe(parent.departmentId)
    expect(org.getDepartment(child.departmentId)).toEqual(child)
    expect(org.getDepartment('missing-dept')).toBeNull()
    expect(org.listDepartments().map((d) => d.code)).toEqual(['engineering', 'product'])
  })
})

describe('Department — duplicate code', () => {
  it('code trùng bị chặn; mutation FAIL KHÔNG ghi audit', async () => {
    const org = await import('./company-org-service')
    org.createDepartment({ code: 'product', name: 'Product', description: 'd', actor: 'ceo' })
    expect(() =>
      org.createDepartment({ code: 'product', name: 'Product 2', description: 'd', actor: 'ceo' })
    ).toThrow(/product/)
  })

  it('audit chỉ có event của mutation thành công', async () => {
    const org = await import('./company-org-service')
    const dept = org.createDepartment({
      code: 'product',
      name: 'Product',
      description: 'd',
      actor: 'ceo'
    })
    expect(() =>
      org.createDepartment({ code: 'product', name: 'Product 2', description: 'd', actor: 'ceo' })
    ).toThrow()
    const reg = await import('./company-bot-registry')
    const events = reg.listAuditEvents('department', dept.departmentId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('department.create')
  })
})

describe('Department — headBotId qua adapter BO-004', () => {
  it('headBotId không tồn tại trong registry → throw; đăng ký bot rồi tạo OK', async () => {
    const reg = await import('./company-bot-registry')
    const org = await import('./company-org-service')
    expect(() =>
      org.createDepartment({
        code: 'eng',
        name: 'Engineering',
        description: 'd',
        headBotId: 'ghost-bot',
        actor: 'x'
      })
    ).toThrow(/ghost-bot/)
    reg.registerBot({ botId: 'smith', source: 'native', actor: 'seed' })
    const created = org.createDepartment({
      code: 'eng',
      name: 'Engineering',
      description: 'd',
      headBotId: 'smith',
      actor: 'x'
    })
    expect(created.headBotId).toBe('smith')
  })
})

describe('Department — parent + cycle', () => {
  it('parentDepartmentId không tồn tại → throw; cycle A→B→A chặn ở update; null xoá parent', async () => {
    const org = await import('./company-org-service')
    expect(() =>
      org.createDepartment({
        code: 'eng',
        name: 'Engineering',
        description: 'd',
        parentDepartmentId: 'dept-missing',
        actor: 'x'
      })
    ).toThrow(/dept-missing/)

    const a = org.createDepartment({ code: 'alpha', name: 'A', description: 'd', actor: 'x' })
    const b = org.createDepartment({
      code: 'beta',
      name: 'B',
      description: 'd',
      parentDepartmentId: a.departmentId,
      actor: 'x'
    })
    // B đang parent A — gán A parent B tạo vòng
    expect(() =>
      org.updateDepartment(a.departmentId, { parentDepartmentId: b.departmentId }, 'x')
    ).toThrow(/cycle/)

    const cleared = org.updateDepartment(b.departmentId, { parentDepartmentId: null }, 'x')
    expect(cleared.parentDepartmentId).toBeNull()
  })
})

describe('assignDepartmentHead', () => {
  it('head không tồn tại → throw; gán hợp lệ + clear null; audit action org.assign-head', async () => {
    const reg = await import('./company-bot-registry')
    const org = await import('./company-org-service')
    const dept = org.createDepartment({
      code: 'eng',
      name: 'Engineering',
      description: 'd',
      actor: 'x'
    })
    expect(() => org.assignDepartmentHead(dept.departmentId, 'ghost', 'ceo')).toThrow(/ghost/)

    reg.registerBot({ botId: 'smith', source: 'native', actor: 'seed' })
    const assigned = org.assignDepartmentHead(dept.departmentId, 'smith', 'ceo')
    expect(assigned.headBotId).toBe('smith')
    const cleared = org.assignDepartmentHead(dept.departmentId, null, 'ceo')
    expect(cleared.headBotId).toBeNull()

    const headAudits = reg
      .listAuditEvents('department', dept.departmentId)
      .filter((e) => e.action === 'org.assign-head')
    expect(headAudits).toHaveLength(2)
    expect(JSON.parse(headAudits[0].afterJson ?? '{}').headBotId).toBeNull() // newest = clear
    expect(JSON.parse(headAudits[1].afterJson ?? '{}').headBotId).toBe('smith')
  })
})

describe('Position — createPosition qua service', () => {
  it('department thiếu → throw; tạo đủ trường; level sai throw; list ORDER BY title', async () => {
    const org = await import('./company-org-service')
    const pos = await import('./company-position-service')
    const dept = org.createDepartment({
      code: 'eng',
      name: 'Engineering',
      description: 'd',
      actor: 'x'
    })

    expect(() =>
      pos.createPosition({ departmentId: 'dept-missing', title: 'T', level: 'lead', actor: 'x' })
    ).toThrow(/dept-missing/)

    const p1 = pos.createPosition({
      departmentId: dept.departmentId,
      title: 'Senior Engineer',
      level: 'lead',
      charterRef: 'docs/charter.md',
      actor: 'x'
    })
    const p2 = pos.createPosition({
      departmentId: dept.departmentId,
      title: 'QA Engineer',
      level: 'specialist',
      actor: 'x'
    })
    expect(p1.charterRef).toBe('docs/charter.md')
    expect(p2.charterRef).toBeNull()
    expect(() =>
      pos.createPosition({
        departmentId: dept.departmentId,
        title: 'Wizard',
        level: 'wizard' as never,
        actor: 'x'
      })
    ).toThrow(/level/)

    expect(pos.getPosition(p1.positionId)).toEqual(p1)
    expect(pos.getPosition('missing-position')).toBeNull()
    expect(pos.listPositionsByDepartment(dept.departmentId).map((p) => p.title)).toEqual([
      'QA Engineer',
      'Senior Engineer'
    ])
    expect(pos.listPositions().map((p) => p.title)).toEqual(['QA Engineer', 'Senior Engineer'])
  })
})

describe('seedDefaultDepartments', () => {
  it('bảng rỗng → seed đúng 7 department (code/name chuẩn, head null); lần 2 no-op {seeded: 0}', async () => {
    const org = await import('./company-org-service')
    const report = org.seedDefaultDepartments()
    expect(report).toEqual({ seeded: 7 })

    const depts = org.listDepartments()
    expect(depts.map((d) => d.code)).toEqual([
      'devops-infrastructure',
      'engineering',
      'executive-office',
      'product',
      'quality-assurance',
      'research',
      'support-maintenance'
    ])
    expect(depts.map((d) => d.name)).toEqual([
      'DevOps & Infrastructure',
      'Engineering',
      'Executive Office',
      'Product',
      'Quality Assurance',
      'Research',
      'Support & Maintenance'
    ])
    expect(depts.every((d) => d.headBotId === null && d.parentDepartmentId === null)).toBe(true)

    expect(org.seedDefaultDepartments()).toEqual({ seeded: 0 })
    expect(org.listDepartments()).toHaveLength(7)
  })
})

describe('Audit per mutation', () => {
  it('create/update mỗi mutation đúng 1 event (subject department, before/after JSON); no-op không audit', async () => {
    const reg = await import('./company-bot-registry')
    const org = await import('./company-org-service')
    const dept = org.createDepartment({
      code: 'eng',
      name: 'Engineering',
      description: 'd0',
      actor: 'ceo'
    })

    const created = reg.listAuditEvents('department', dept.departmentId)
    expect(created).toHaveLength(1)
    expect(created[0].action).toBe('department.create')
    expect(created[0].actor).toBe('ceo')
    expect(created[0].subjectType).toBe('department')
    expect(created[0].beforeJson).toBeNull()
    expect(JSON.parse(created[0].afterJson ?? '{}')).toEqual(dept)

    org.updateDepartment(dept.departmentId, { description: 'd1' }, 'ceo')
    const updated = reg.listAuditEvents('department', dept.departmentId)
    expect(updated).toHaveLength(2)
    expect(updated[0].action).toBe('department.update')
    expect(JSON.parse(updated[0].beforeJson ?? '{}').description).toBe('d0')
    expect(JSON.parse(updated[0].afterJson ?? '{}').description).toBe('d1')

    // patch y nguyên giá trị hiện tại → no-op: KHÔNG thêm audit
    org.updateDepartment(dept.departmentId, { description: 'd1' }, 'ceo')
    expect(reg.listAuditEvents('department', dept.departmentId)).toHaveLength(2)
  })
})

describe('Migration v15 — company_departments + company_positions', () => {
  it('mở DB mới: đủ bảng + index; đóng mở lại: idempotent, dữ liệu giữ nguyên', async () => {
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'bo005-migration-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      const db1 = initTeamDb(dbPath)
      const names = (
        db1
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE (type='table' AND name IN ('company_departments','company_positions'))
                OR (type='index' AND name = 'idx_company_positions_dept')
             ORDER BY name`
          )
          .all() as { name: string }[]
      ).map((r) => r.name)
      expect(names).toEqual([
        'company_departments',
        'company_positions',
        'idx_company_positions_dept'
      ])

      db1
        .prepare(
          `INSERT INTO company_departments
             (department_id, code, name, description, head_bot_id, parent_department_id, status, created_at, updated_at)
           VALUES ('dept-mig', 'mig-dept', 'Migration Dept', NULL, NULL, NULL, 'active', 1, 1)`
        )
        .run()
      db1.close()

      const db2 = initTeamDb(dbPath) // lần 2: migration bỏ qua qua schema_migrations
      expect(
        db2
          .prepare('SELECT department_id FROM company_departments WHERE department_id = ?')
          .get('dept-mig')
      ).toEqual({ department_id: 'dept-mig' })
      expect(db2.prepare('SELECT version FROM schema_migrations WHERE version = 15').get()).toEqual(
        {
          version: 15
        }
      )
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
