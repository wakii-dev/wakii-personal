// Cảnh báo trùng khi tạo skill (góp ý Wakii 23:5x) — so sánh đơn giản token
// overlap, không AI. Trùng tên là chặn; mô tả tương tự là cảnh báo.

export type SkillNameDescription = { name: string; description?: string | null }

export type SkillDuplicateWarning =
  | { kind: 'name'; existing: string }
  | { kind: 'description'; existing: string }

// 'skill' xuất hiện trong mọi mô tả — bỏ khỏi overlap để "A bundled skill" không
// khớp mọi mô tả mới.
const TOKEN_STOPWORDS = new Set(['skill', 'skills'])

export function skillTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 3 && !TOKEN_STOPWORDS.has(token))
  )
}

function descriptionOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0
  }
  let shared = 0
  for (const token of a) {
    if (b.has(token)) {
      shared++
    }
  }
  return shared / Math.min(a.size, b.size)
}

export function findDuplicateSkill(
  input: { name: string; description: string },
  skills: readonly SkillNameDescription[]
): SkillDuplicateWarning | null {
  const name = input.name.trim().toLowerCase()
  if (!name) {
    return null
  }
  const byName = skills.find((skill) => skill.name.toLowerCase() === name)
  if (byName) {
    return { kind: 'name', existing: byName.name }
  }
  const tokens = skillTokens(input.description)
  if (tokens.size === 0) {
    return null
  }
  for (const skill of skills) {
    if (!skill.description) {
      continue
    }
    if (descriptionOverlap(tokens, skillTokens(skill.description)) >= 0.5) {
      return { kind: 'description', existing: skill.name }
    }
  }
  return null
}
