// @vitest-environment node

// Acceptance tests — create/update/delete skill qua IPC handlers (task_d0904f814472):
// create phủ mọi provider detected (canonical + alias/_copy per provider root),
// chặn trùng tên / tên sai format / path traversal, delete gỡ cả placements,
// status per provider ready/missing. Provider detection được mock.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const osHome = vi.hoisted(() => ({ dir: '' }))
const detected = vi.hoisted(() => ({ providers: [] as string[] }))

vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  homedir: () => osHome.dir
}))
vi.mock('../../preflight/agent-detection', () => ({
  detectInstalledAgentsWithShellPathHydration: () => Promise.resolve(detected.providers)
}))

import {
  canonicalSkillsRoot,
  createSkillForAllProviders,
  deleteHomeSkill,
  homeSkillProviderStatus,
  readHomeSkill,
  skillFrontmatter,
  syncHomeSkill,
  updateHomeSkill,
  updateHomeSkillPlacements
} from './skill-create-home'

beforeEach(() => {
  osHome.dir = mkdtempSync(join(tmpdir(), 'orca-skill-create-home-'))
  detected.providers = ['claude', 'cursor']
})

afterEach(() => {
  rmSync(osHome.dir, { recursive: true, force: true })
})

describe('createSkillForAllProviders — tạo skill phủ mọi provider', () => {
  it('happy: ghi canonical root + placement claude/cursor; codex (canonical) không cần đặt', async () => {
    detected.providers = ['codex', 'claude', 'cursor']
    const result = await createSkillForAllProviders({
      name: 'fresh-skill',
      description: 'Does fresh things',
      content: '# Fresh\nSteps here.'
    })
    expect(result.ok).toBe(true)
    if (!result.ok) {
      return
    }
    const canonical = join(canonicalSkillsRoot(osHome.dir), 'fresh-skill', 'SKILL.md')
    expect(result.canonicalPath).toBe(join(canonicalSkillsRoot(osHome.dir), 'fresh-skill'))
    expect(readFileSync(canonical, 'utf8')).toContain('name: fresh-skill')
    // claude + cursor có globalSegments riêng → alias/copy tại root của chúng.
    expect(existsSync(join(osHome.dir, '.claude', 'skills', 'fresh-skill', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(osHome.dir, '.cursor', 'skills', 'fresh-skill', 'SKILL.md'))).toBe(true)
    // codex đọc thẳng canonical → status 'canonical', không phải placement riêng.
    const codex = result.placements.find((placement) => placement.provider === 'codex')
    expect(codex?.status).toBe('canonical')
    const claude = result.placements.find((placement) => placement.provider === 'claude')
    expect(['installed', 'unchanged']).toContain(claude?.status)
  })

  it('trùng tên bị chặn — lỗi rõ, không ghi đè skill có sẵn', async () => {
    const first = await createSkillForAllProviders({
      name: 'dup-skill',
      description: 'First',
      content: 'A'
    })
    expect(first.ok).toBe(true)
    const second = await createSkillForAllProviders({
      name: 'dup-skill',
      description: 'Second',
      content: 'B'
    })
    expect(second).toEqual({ ok: false, error: 'skill-create-duplicate' })
    expect(
      readFileSync(join(canonicalSkillsRoot(osHome.dir), 'dup-skill', 'SKILL.md'), 'utf8')
    ).toContain('description: "First"')
  })

  it('tên sai format (kebab-case) và path traversal bị chặn trước khi chạm disk', async () => {
    for (const bad of ['Bad_Name', 'Has Space', '../escape', 'escape/evil', '.hidden', '-lead']) {
      const result = await createSkillForAllProviders({
        name: bad,
        description: 'x',
        content: 'y'
      })
      expect(result.ok).toBe(false)
    }
    expect(existsSync(canonicalSkillsRoot(osHome.dir))).toBe(false)
    expect(existsSync(join(osHome.dir, 'escape'))).toBe(false)
  })
})

describe('homeSkillProviderStatus + updateHomeSkillPlacements', () => {
  it('status per provider: ready khi placement khớp, missing khi thiếu; update-all đặt lại', async () => {
    await createSkillForAllProviders({
      name: 'synced-skill',
      description: 'Synced',
      content: 'Body'
    })
    // Gỡ placement claude để mô phỏng thiếu.
    rmSync(join(osHome.dir, '.claude', 'skills', 'synced-skill'), { recursive: true, force: true })

    const status = await homeSkillProviderStatus()
    expect(status.ok).toBe(true)
    const entry = status.skills.find((skill) => skill.name === 'synced-skill')
    const claude = entry?.providers.find((provider) => provider.provider === 'claude')
    const cursor = entry?.providers.find((provider) => provider.provider === 'cursor')
    expect(claude?.status).toBe('missing')
    expect(cursor?.status).toBe('ready')

    const update = await updateHomeSkillPlacements()
    expect(update.ok).toBe(true)
    expect(
      update.placed.some((row) => row.name === 'synced-skill' && row.provider === 'claude')
    ).toBe(true)
    const after = await homeSkillProviderStatus()
    const claudeAfter = after.skills
      .find((skill) => skill.name === 'synced-skill')
      ?.providers.find((provider) => provider.provider === 'claude')
    expect(claudeAfter?.status).toBe('ready')
  })

  it('status outdated: placement cũ lệch nội dung canonical', async () => {
    await createSkillForAllProviders({
      name: 'drift-skill',
      description: 'Drift',
      content: 'Body v1'
    })
    // Placement thật là alias trỏ canonical — thay bằng bản copy lệch để mô phỏng drift.
    rmSync(join(osHome.dir, '.cursor', 'skills', 'drift-skill'), { recursive: true, force: true })
    mkdirSync(join(osHome.dir, '.cursor', 'skills', 'drift-skill'), { recursive: true })
    writeFileSync(
      join(osHome.dir, '.cursor', 'skills', 'drift-skill', 'SKILL.md'),
      'stale contents',
      'utf8'
    )
    const status = await homeSkillProviderStatus()
    const cursor = status.skills
      .find((skill) => skill.name === 'drift-skill')
      ?.providers.find((provider) => provider.provider === 'cursor')
    expect(cursor?.status).toBe('outdated')
  })
})

describe('updateHomeSkill + deleteHomeSkill', () => {
  it('sửa: ghi SKILL.md + sidecar .meta.json; skill chưa có bị chặn', async () => {
    await createSkillForAllProviders({ name: 'edit-skill', description: 'Old', content: 'One' })
    const updated = await updateHomeSkill({
      name: 'edit-skill',
      description: 'New description',
      content: 'Two'
    })
    expect(updated.ok).toBe(true)
    const body = readFileSync(
      join(canonicalSkillsRoot(osHome.dir), 'edit-skill', 'SKILL.md'),
      'utf8'
    )
    expect(body).toContain('description: "New description"')
    expect(existsSync(join(canonicalSkillsRoot(osHome.dir), 'edit-skill', '.meta.json'))).toBe(true)
    const missing = await updateHomeSkill({ name: 'ghost-skill', description: 'x', content: 'y' })
    expect(missing.ok).toBe(false)
  })

  it('xoá: gỡ canonical + mọi provider placement; skill chưa có bị chặn', async () => {
    await createSkillForAllProviders({ name: 'gone-skill', description: 'G', content: 'B' })
    expect(existsSync(join(osHome.dir, '.cursor', 'skills', 'gone-skill'))).toBe(true)
    const removed = await deleteHomeSkill({ name: 'gone-skill' })
    expect(removed.ok).toBe(true)
    expect(existsSync(join(canonicalSkillsRoot(osHome.dir), 'gone-skill'))).toBe(false)
    expect(existsSync(join(osHome.dir, '.claude', 'skills', 'gone-skill'))).toBe(false)
    expect(existsSync(join(osHome.dir, '.cursor', 'skills', 'gone-skill'))).toBe(false)
    const missing = await deleteHomeSkill({ name: 'gone-skill' })
    expect(missing.ok).toBe(false)
  })
})

describe('syncHomeSkill — sync per-row phủ mọi provider', () => {
  it('sync đặt đủ provider thiếu + skip bản lệch unowned; idempotent bấm 2 lần', async () => {
    await createSkillForAllProviders({
      name: 'synced-row',
      description: 'Row',
      content: 'v1'
    })
    // Claude mất placement (missing), cursor copy lệch (outdated).
    rmSync(join(osHome.dir, '.claude', 'skills', 'synced-row'), { recursive: true, force: true })
    rmSync(join(osHome.dir, '.cursor', 'skills', 'synced-row'), { recursive: true, force: true })
    mkdirSync(join(osHome.dir, '.cursor', 'skills', 'synced-row'), { recursive: true })
    writeFileSync(join(osHome.dir, '.cursor', 'skills', 'synced-row', 'SKILL.md'), 'stale', 'utf8')

    const first = await syncHomeSkill({ name: 'synced-row' })
    expect(first.ok).toBe(true)
    expect(first.ok && first.placements.every((placement) => placement.status !== 'failed')).toBe(
      true
    )
    // Bản copy lệch KHÔNG có receipt (unowned) — reconcile phải skip, không rm
    // đặt lại (sync chủ động rm bản unowned từng xoá dữ liệu user tự sửa).
    expect(first.ok && first.placements.find((p) => p.provider === 'cursor')?.status).toBe(
      'skipped'
    )
    expect(
      readFileSync(join(osHome.dir, '.cursor', 'skills', 'synced-row', 'SKILL.md'), 'utf8')
    ).toBe('stale')
    const second = await syncHomeSkill({ name: 'synced-row' })
    expect(second.ok).toBe(true)
    if (second.ok) {
      for (const placement of second.placements) {
        expect(['canonical', 'unchanged', 'ready', 'skipped']).toContain(placement.status)
      }
    }
  })

  it('sync skill chưa có → lỗi rõ', async () => {
    const result = await syncHomeSkill({ name: 'ghost-row' })
    expect(result).toEqual({ ok: false, error: 'skill-sync-missing-skill' })
  })

  it('skill ở root provider CHƯA detected (vd ~/.kiro/skills): sync adopt + status hiện badge', async () => {
    // detected = claude + cursor; skill chỉ nằm ở .kiro/skills (không detected).
    mkdirSync(join(osHome.dir, '.kiro', 'skills', 'kiro-only'), { recursive: true })
    writeFileSync(
      join(osHome.dir, '.kiro', 'skills', 'kiro-only', 'SKILL.md'),
      skillFrontmatter('kiro-only', 'Kiro only', 'Body'),
      'utf8'
    )
    const status = await homeSkillProviderStatus()
    const entry = status.skills.find((skill) => skill.name === 'kiro-only')
    expect(entry).toBeTruthy()
    expect(entry?.providers.find((provider) => provider.provider === 'claude')?.status).toBe(
      'missing'
    )

    const result = await syncHomeSkill({ name: 'kiro-only' })
    expect(result.ok).toBe(true)
    // Canonical adopt từ .kiro, rồi placement cho claude + cursor (detected).
    expect(existsSync(join(canonicalSkillsRoot(osHome.dir), 'kiro-only', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(osHome.dir, '.claude', 'skills', 'kiro-only', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(osHome.dir, '.cursor', 'skills', 'kiro-only', 'SKILL.md'))).toBe(true)
    const after = await homeSkillProviderStatus()
    const claude = after.skills
      .find((skill) => skill.name === 'kiro-only')
      ?.providers.find((provider) => provider.provider === 'claude')
    expect(claude?.status).toBe('ready')
  })

  it('skill chỉ nằm ở provider root (canonical thiếu): adopt làm canonical rồi phủ mọi nơi', async () => {
    // Skill "cũ" chỉ tồn tại ở ~/.claude/skills — canonical trống.
    mkdirSync(join(osHome.dir, '.claude', 'skills', 'legacy-skill'), { recursive: true })
    writeFileSync(
      join(osHome.dir, '.claude', 'skills', 'legacy-skill', 'SKILL.md'),
      skillFrontmatter('legacy-skill', 'Legacy', 'Old body'),
      'utf8'
    )
    const result = await syncHomeSkill({ name: 'legacy-skill' })
    expect(result.ok).toBe(true)
    // Canonical được adopt.
    expect(
      readFileSync(join(canonicalSkillsRoot(osHome.dir), 'legacy-skill', 'SKILL.md'), 'utf8')
    ).toBe(skillFrontmatter('legacy-skill', 'Legacy', 'Old body'))
    // Cursor được đặt mới từ canonical.
    expect(
      readFileSync(join(osHome.dir, '.cursor', 'skills', 'legacy-skill', 'SKILL.md'), 'utf8')
    ).toBe(skillFrontmatter('legacy-skill', 'Legacy', 'Old body'))
    // Status giờ thấy skill + cursor ready.
    const status = await homeSkillProviderStatus()
    const entry = status.skills.find((skill) => skill.name === 'legacy-skill')
    expect(entry?.providers.find((provider) => provider.provider === 'cursor')?.status).toBe(
      'ready'
    )
  })
})

describe('readHomeSkill — fallback mọi global root', () => {
  it('skill chỉ ở provider root chưa detected: đọc được, không missing', async () => {
    mkdirSync(join(osHome.dir, '.kiro', 'skills', 'read-only'), { recursive: true })
    const body = skillFrontmatter('read-only', 'Read', 'Body')
    writeFileSync(join(osHome.dir, '.kiro', 'skills', 'read-only', 'SKILL.md'), body, 'utf8')
    const result = await readHomeSkill({ name: 'read-only' })
    expect(result).toEqual({ ok: true, markdown: body })
    const missing = await readHomeSkill({ name: 'nowhere' })
    expect(missing.ok).toBe(false)
  })
})

describe('skillFrontmatter', () => {
  it('description có quote được escape an toàn', () => {
    const body = skillFrontmatter('a-b', 'He said "hi"', 'Content')
    expect(body).toContain('description: "He said \\"hi\\""')
    expect(body.endsWith('Content\n')).toBe(true)
  })
})
