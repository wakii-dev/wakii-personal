// BUG REPRO (bug-hunter, không commit): syncHomeSkill xoá bản independent-copy
// người dùng tự sửa ở provider root (unowned, previousReceipt=null) thay vì skip.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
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

import { syncHomeSkill } from './skill-create-home'

beforeEach(() => {
  osHome.dir = mkdtempSync(join(tmpdir(), 'orca-skill-sync-bugrepro-'))
  detected.providers = ['cursor']
})

afterEach(() => {
  rmSync(osHome.dir, { recursive: true, force: true })
})

describe('bug repro: syncHomeSkill xoá bản user đã sửa ở provider root', () => {
  it('bản cursor đã sửa bởi user bị rm -rf + đặt lại từ canonical', async () => {
    // Canonical + bản cursor tồn tại từ trước, KHÔNG có install receipt nào
    // (không phải bản app đặt) — user tự sửa nội dung bản cursor.
    const canonical = join(osHome.dir, '.agents', 'skills', 'my-skill')
    mkdirSync(canonical, { recursive: true })
    writeFileSync(
      join(canonical, 'SKILL.md'),
      '---\nname: my-skill\ndescription: canonical\n---\ncanonical body'
    )
    const placed = join(osHome.dir, '.cursor', 'skills', 'my-skill')
    mkdirSync(placed, { recursive: true })
    writeFileSync(
      join(placed, 'SKILL.md'),
      '---\nname: my-skill\ndescription: user edited\n---\nUSER EDITS — must survive sync'
    )
    writeFileSync(join(placed, 'USER-NOTES.md'), 'ghi chú riêng của user')

    const result = await syncHomeSkill({ name: 'my-skill' })
    expect(result.ok).toBe(true)

    const after = readFileSync(join(placed, 'SKILL.md'), 'utf8')
    // Bản user sửa phải còn nguyên (reconcile receipt=null phải skip bản unowned)
    expect(after).toContain('USER EDITS')
    expect(readFileSync(join(placed, 'USER-NOTES.md'), 'utf8')).toContain('ghi chú riêng')
  })
})
