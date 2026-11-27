// Validation/helpers tách từ skill-create-home.ts (max-lines): root chuẩn,
// frontmatter, kiểm tra input create/update. Behavior giữ nguyên.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { SKILL_NAME_PATTERN } from '../../../shared/skills/packages/skill-package-manifest'
import { SKILL_INSTALL_PROVIDERS } from '../../../shared/skills/installation/skill-install-providers'

export type CreateHomeSkillInput = { name?: unknown; description?: unknown; content?: unknown }

export function canonicalSkillsRoot(homeDirectory: string = homedir()): string {
  return join(homeDirectory, '.agents', 'skills')
}

export function skillFrontmatter(name: string, description: string, content: string): string {
  const quoted = description.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `---\nname: ${name}\ndescription: "${quoted}"\n---\n\n${content.trim()}\n`
}

export type ParsedSkillCreateInput =
  | { ok: true; name: string; description: string; content: string }
  | { ok: false; error: string }

/** Validate input create/update skill: tên kebab-case (chặn cả path traversal),
 *  description + content không rỗng. */
export function parseSkillCreateInput(input: CreateHomeSkillInput): ParsedSkillCreateInput {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const content = typeof input.content === 'string' ? input.content : ''
  if (!SKILL_NAME_PATTERN.test(name)) {
    return { ok: false, error: 'skill-create-bad-name' }
  }
  if (!description) {
    return { ok: false, error: 'skill-create-missing-description' }
  }
  if (!content.trim()) {
    return { ok: false, error: 'skill-create-missing-content' }
  }
  return { ok: true, name, description, content }
}

/** Mọi global root có thể chứa skill: canonical + globalSegments của từng
 *  provider (kể cả CHƯA detected — discovery vẫn quét các root đó nên catalog
 *  hiện dòng mà sync/status trước đây bỏ sót, vd ~/.kiro/skills). */
export async function allHomeSkillRoots(homeDirectory: string = homedir()): Promise<string[]> {
  const roots = new Set<string>([canonicalSkillsRoot(homeDirectory)])
  for (const provider of SKILL_INSTALL_PROVIDERS) {
    if (!provider.globalSegments) {
      continue
    }
    roots.add(join(homeDirectory, ...provider.globalSegments))
  }
  return [...roots]
}
