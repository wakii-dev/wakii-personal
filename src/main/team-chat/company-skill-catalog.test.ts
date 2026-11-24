// Acceptance tests RED — Manage Skill phase đầu (task_33da03e5dc3f, slice 2):
// catalog skill chính thức cấp công ty — lớp duyệt/bật-tắt trên nguồn skill
// sẵn có (bundled + installed ~/.claude/skills), kv `company.skill.<name>`.
// Bot chỉ link được skill catalog cho phép (syncBotSkills lọc qua catalog).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'

// Máy dev có ~/.agents/skills thật — trỏ homedir sang dir rỗng để kiểm tồn tại
// canonical (thêm trong task CRUD skill) không chặn fixture tên kv.
vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  homedir: () => '/nonexistent-orca-skill-catalog-home'
}))

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.skill.%')
    return true
  }, false)
})

describe('Company skill catalog — lớp duyệt bật/tắt trên skill discovered', () => {
  it('ghi entry: kv company.skill.<name> = {enabled, source}, đọc ngược đúng', async () => {
    const catalog = await import('./company-skill-catalog')
    catalog.setSkillCatalogEntry('test-authoring', { enabled: true, source: 'bundled' })

    expect(readKv('company.skill.test-authoring')).toEqual({
      enabled: true,
      source: 'bundled'
    })
    expect(catalog.getSkillCatalogEntry('test-authoring')).toEqual({
      enabled: true,
      source: 'bundled'
    })
  })

  it('toggle: entry chưa có → default ALLOWED (hành vi cũ không vỡ); entry enabled=false → BLOCKED', async () => {
    const catalog = await import('./company-skill-catalog')
    // Chưa duyệt gì — skill cũ vẫn chạy (catalog chỉ là lớp TẮT khi Wakii tắt)
    expect(catalog.skillCatalogAllows('senior-backend')).toBe(true)

    catalog.setSkillCatalogEntry('senior-backend', { enabled: false, source: 'installed' })
    expect(catalog.skillCatalogAllows('senior-backend')).toBe(false)

    catalog.setSkillCatalogEntry('senior-backend', { enabled: true, source: 'installed' })
    expect(catalog.skillCatalogAllows('senior-backend')).toBe(true)
  })

  it('list catalog: đủ entry đã ghi, sắp theo tên', async () => {
    const catalog = await import('./company-skill-catalog')
    expect(catalog.listSkillCatalog()).toEqual([])
    catalog.setSkillCatalogEntry('weaver-skill', { enabled: true, source: 'installed' })
    catalog.setSkillCatalogEntry('agent-skill', { enabled: false, source: 'bundled' })
    expect(catalog.listSkillCatalog().map((e) => e.name)).toEqual(['agent-skill', 'weaver-skill'])
  })

  it('lọc skill cho bot: skill blocked bị bỏ + trả tên bị chặn (log); allowed đi qua nguyên', async () => {
    const catalog = await import('./company-skill-catalog')
    catalog.setSkillCatalogEntry('off-skill', { enabled: false, source: 'installed' })
    const result = catalog.filterCatalogSkills(['on-skill', 'off-skill', 'unreviewed-skill'])
    expect(result.allowed).toEqual(['on-skill', 'unreviewed-skill'])
    expect(result.blocked).toEqual(['off-skill'])
  })

  it('tên skill không hợp lệ (SKILL_NAME pattern) bị bỏ khỏi lọc — không link rác', async () => {
    const catalog = await import('./company-skill-catalog')
    const result = catalog.filterCatalogSkills(['../escape', 'ok-skill'])
    expect(result.allowed).toEqual(['ok-skill'])
    expect(result.blocked).toEqual([])
  })
})

function readKv(key: string): unknown {
  return withTeamDbVal((db) => {
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as
      | { value?: unknown }
      | undefined
    if (row === undefined || row.value === null) {
      return null
    }
    try {
      return JSON.parse(String(row.value))
    } catch {
      return null
    }
  }, null)
}
