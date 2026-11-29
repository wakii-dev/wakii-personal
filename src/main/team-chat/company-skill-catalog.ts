// Company skill catalog phase đầu (task_33da03e5dc3f slice 2) — Manage Skill:
// lớp duyệt/bật-tắt ĐỒNG Ý trên skill discovered sẵn có (bundled + installed
// ~/.claude/skills), kv team-chat DB `company.skill.<name>`. KHÔNG copy nội
// dung skill — nguồn liệt kê vẫn là skill discovery (skill-discovery-sources).
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { SKILL_INSTALL_PROVIDERS } from '../../shared/skills/installation/skill-install-providers'
import { resolveSkillProviderDestinations } from '../skills/providers/skill-provider-destinations'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

export type CompanySkillCatalogEntry = {
  enabled: boolean
  source: 'bundled' | 'installed'
}

export type CompanySkillCatalogView = CompanySkillCatalogEntry & { name: string }

const SKILL_PREFIX = 'company.skill.'

export function skillCatalogKvKey(name: string): string {
  return `${SKILL_PREFIX}${name}`
}

// Same name-safe rule as seed-worker-bots SKILL_NAME — kv key là tên skill.
export const SKILL_NAME = /^[a-zA-Z0-9][a-zA-Z0-9-]*$/

/** Ghi/toggle entry catalog (INSERT OR REPLACE — idempotent). */
export function setSkillCatalogEntry(name: string, entry: CompanySkillCatalogEntry): void {
  withTeamDbVal((db: TeamDb) => {
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
      skillCatalogKvKey(name),
      JSON.stringify(entry),
      Date.now()
    )
    return true
  }, false)
}

function parseEntry(raw: unknown): CompanySkillCatalogEntry | null {
  try {
    const parsed = JSON.parse(String(raw)) as Partial<CompanySkillCatalogEntry>
    if (
      typeof parsed.enabled === 'boolean' &&
      (parsed.source === 'bundled' || parsed.source === 'installed')
    ) {
      return { enabled: parsed.enabled, source: parsed.source }
    }
    return null
  } catch {
    return null
  }
}

/** Entry theo tên, hoặc null khi chưa có trong catalog. */
export function getSkillCatalogEntry(name: string): CompanySkillCatalogEntry | null {
  const row = withTeamDbVal(
    (db: TeamDb) =>
      db.prepare('SELECT value FROM kv WHERE key = ?').get(skillCatalogKvKey(name)) as
        | { value?: unknown }
        | undefined,
    undefined
  )
  if (row === undefined || row.value === null) {
    return null
  }
  return parseEntry(row.value)
}

/** Mọi entry catalog, sắp theo tên. */
export function listSkillCatalog(): CompanySkillCatalogView[] {
  const rows = withTeamDbVal(
    (db: TeamDb) =>
      db
        .prepare('SELECT key, value FROM kv WHERE key LIKE ? ORDER BY key')
        .all(`${SKILL_PREFIX}%`) as {
        key: string
        value: unknown
      }[],
    []
  )
  const entries: CompanySkillCatalogView[] = []
  for (const row of rows) {
    const entry = parseEntry(row.value)
    if (entry) {
      entries.push({ name: row.key.slice(SKILL_PREFIX.length), ...entry })
    }
  }
  return entries.sort((a, b) => a.name.localeCompare(b.name))
}

/** Skill có nằm ở canonical root hay một provider root nào không (discovery
 *  liệt kê skill từ mọi provider root — ~/.claude/skills, ~/.cursor/skills… —
 *  nên lớp chặn phải nhìn cùng các roots đó, không chỉ canonical). */
function skillExistsInAnyProviderRoot(name: string): boolean {
  const destinations = resolveSkillProviderDestinations({
    scope: 'global',
    homeDirectory: homedir(),
    detectedProviders: SKILL_INSTALL_PROVIDERS.map((provider) => provider.id)
  })
  return destinations.some((destination) =>
    existsSync(join(destination.rootPath, name, 'SKILL.md'))
  )
}

/** Skill có được bot dùng không. Chưa có entry = ALLOWED — catalog là lớp
 *  TẮT khi Wakii duyệt tắt, không phải whitelist chặn skill cũ (không vỡ
 *  behavior seed hiện hành). */
export function skillCatalogAllows(name: string): boolean {
  const entry = getSkillCatalogEntry(name)
  if (entry && !entry.enabled) {
    return false
  }
  // Skill đã xoá khỏi máy (mọi roots mất) không cho bot dùng nữa — kv còn
  // trỏ tên cũ là trạng thái missing (task CRUD skill, Wakii 23:5x). Máy chưa
  // có canonical root (cài mới/test) thì bỏ kiểm tồn tại.
  try {
    const root = join(homedir(), '.agents', 'skills')
    return existsSync(root) ? skillExistsInAnyProviderRoot(name) : true
  } catch {
    return true
  }
}

/** Lọc danh sách skill của 1 bot qua catalog: allowed đi qua (giữ thứ tự,
 *  bỏ tên không hợp lệ pattern), blocked trả kèm để caller log. */
export function filterCatalogSkills(skills: readonly string[]): {
  allowed: string[]
  blocked: string[]
} {
  const allowed: string[] = []
  const blocked: string[] = []
  for (const name of skills) {
    if (!SKILL_NAME.test(name)) {
      continue
    }
    if (skillCatalogAllows(name)) {
      if (!allowed.includes(name)) {
        allowed.push(name)
      }
    } else if (!blocked.includes(name)) {
      blocked.push(name)
    }
  }
  return { allowed, blocked }
}
