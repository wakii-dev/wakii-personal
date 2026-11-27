// Create Skill ngay trong UI Skills (task_d0904f814472, bổ sung Wakii 23:5x):
// skill mới ghi vào canonical root (~/.agents/skills) rồi ĐẶT CHO TẤT CẢ
// provider detected qua reconcileSkillProviderPlacement — không tự viết logic
// placement mới. Per-provider status + "Update all" dùng cùng dữ liệu.
import { homedir } from 'node:os'
import type { Dirent } from 'node:fs'
import { readdir, readFile, mkdir, writeFile, stat, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, resolve, sep } from 'node:path'
import { SKILL_NAME_PATTERN } from '../../../shared/skills/packages/skill-package-manifest'
import { SKILL_INSTALL_PROVIDERS } from '../../../shared/skills/installation/skill-install-providers'
import type {
  SkillPlacementOutcome,
  SkillCreateResult
} from '../../../shared/skills/create/skill-create-contract'
import { resolveSkillProviderDestinations } from '../../skills/providers/skill-provider-destinations'
import { reconcileSkillProviderPlacement } from '../../skills/provider-placement/skill-placement-reconciliation'
import { clearSkillDiscoveryCaches } from '../../skills/discovery/skill-discovery-target'
import { detectedProviders } from './skill-create-home-detected'
import { homeSkillProviderStatus } from './skill-provider-status'

export { homeSkillProviderStatus }
import {
  allHomeSkillRoots,
  canonicalSkillsRoot,
  parseSkillCreateInput,
  skillFrontmatter,
  type CreateHomeSkillInput
} from './skill-create-home-validation'

export type { CreateHomeSkillInput }
export { allHomeSkillRoots, canonicalSkillsRoot, skillFrontmatter }

export type CreateHomeSkillResult = SkillCreateResult

export type UpdateHomeSkillResult =
  | { ok: true; previous: number; editedAt: boolean }
  | { ok: false; error: string }

export type DeleteHomeSkillResult = { ok: true; removed: string[] } | { ok: false; error: string }

export type SyncHomeSkillResult =
  | { ok: true; placements: SkillPlacementOutcome[] }
  | { ok: false; error: string }

export function providerDisplayName(provider: string): string {
  return SKILL_INSTALL_PROVIDERS.find((entry) => entry.id === provider)?.displayName ?? provider
}

export async function createSkillForAllProviders(
  input: CreateHomeSkillInput
): Promise<CreateHomeSkillResult> {
  const parsed = parseSkillCreateInput(input)
  if (!parsed.ok) {
    return parsed
  }
  const { name, description, content } = parsed
  const root = canonicalSkillsRoot()
  const canonicalDir = join(root, name)
  // Kebab pattern đã chặn '/\'/'..'; resolve check là phòng vệ phòng tên từ renderer khác.
  if (!resolve(canonicalDir).startsWith(resolve(root) + sep)) {
    return { ok: false, error: 'skill-create-bad-name' }
  }
  if (
    await stat(join(canonicalDir, 'SKILL.md')).then(
      () => true,
      () => false
    )
  ) {
    return { ok: false, error: 'skill-create-duplicate' }
  }
  const body = skillFrontmatter(name, description, content)
  await mkdir(canonicalDir, { recursive: true })
  await writeFile(join(canonicalDir, 'SKILL.md'), body, 'utf8')
  const packageDigest = createHash('sha256').update(body).digest('hex')
  const destinations = resolveSkillProviderDestinations({
    scope: 'global',
    homeDirectory: homedir(),
    detectedProviders: await detectedProviders()
  })
  const placements: SkillPlacementOutcome[] = []
  for (const destination of destinations) {
    if (destination.readsCanonicalRoot) {
      placements.push({ provider: destination.provider, status: 'canonical' })
      continue
    }
    const result = await reconcileSkillProviderPlacement({
      canonicalPath: canonicalDir,
      skillName: name,
      destination,
      previousReceipt: null,
      packageDigest
    })
    placements.push({ provider: destination.provider, status: result?.status ?? 'failed' })
  }
  clearSkillDiscoveryCaches()
  return { ok: true, canonicalPath: canonicalDir, placements }
}

export async function readHomeSkill(input: {
  name?: unknown
}): Promise<{ ok: true; markdown: string } | { ok: false; error: string }> {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!SKILL_NAME_PATTERN.test(name)) {
    return { ok: false, error: 'skill-read-bad-name' }
  }
  // Skill cũ có thể chỉ nằm ở provider root (vd ~/.kiro/skills) — fallback quét
  // mọi global root trước khi báo missing, nếu không Edit chết im.
  let markdown = await readFile(join(canonicalSkillsRoot(), name, 'SKILL.md'), 'utf8').catch(
    () => null
  )
  if (markdown === null) {
    for (const root of await allHomeSkillRoots()) {
      if (root === canonicalSkillsRoot()) {
        continue
      }
      markdown = await readFile(join(root, name, 'SKILL.md'), 'utf8').catch(() => null)
      if (markdown !== null) {
        break
      }
    }
  }
  return markdown === null
    ? { ok: false, error: 'skill-read-missing-skill' }
    : { ok: true, markdown }
}

export async function updateHomeSkill(input: {
  name?: unknown
  description?: unknown
  content?: unknown
}): Promise<UpdateHomeSkillResult> {
  const parsed = parseSkillCreateInput(input)
  if (!parsed.ok) {
    // Map error code create → update để caller thấy đúng ngữ cảnh sửa.
    const error =
      parsed.error === 'skill-create-missing-description' ||
      parsed.error === 'skill-create-missing-content'
        ? 'skill-update-missing-fields'
        : 'skill-update-bad-name'
    return { ok: false, error }
  }
  const { name, description, content } = parsed
  const canonicalDir = join(canonicalSkillsRoot(), name)
  const previous = await readFile(join(canonicalDir, 'SKILL.md'), 'utf8').catch(() => null)
  if (previous === null) {
    return { ok: false, error: 'skill-update-missing-skill' }
  }
  const body = skillFrontmatter(name, description, content)
  await writeFile(join(canonicalDir, 'SKILL.md'), body, 'utf8')
  // Sidecar metadata giữ SKILL.md đúng format skill — ai sửa/lúc nào nằm cạnh nó.
  await writeFile(
    join(canonicalDir, '.meta.json'),
    JSON.stringify({ editedAt: new Date().toISOString() }, null, 2),
    'utf8'
  )
  clearSkillDiscoveryCaches()
  return { ok: true, previous: previous.length, editedAt: true }
}

export async function deleteHomeSkill(input: { name?: unknown }): Promise<DeleteHomeSkillResult> {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!SKILL_NAME_PATTERN.test(name)) {
    return { ok: false, error: 'skill-delete-bad-name' }
  }
  const home = homedir()
  const canonicalDir = join(canonicalSkillsRoot(home), name)
  if (
    !(await stat(join(canonicalDir, 'SKILL.md')).then(
      () => true,
      () => false
    ))
  ) {
    return { ok: false, error: 'skill-delete-missing-skill' }
  }
  await rm(canonicalDir, { recursive: true, force: true })
  const destinations = resolveSkillProviderDestinations({
    scope: 'global',
    homeDirectory: home,
    detectedProviders: await detectedProviders()
  })
  const removed: string[] = [canonicalDir]
  for (const destination of destinations) {
    if (destination.readsCanonicalRoot) {
      continue
    }
    const placed = join(destination.rootPath, name)
    if (
      await stat(placed).then(
        () => true,
        () => false
      )
    ) {
      await rm(placed, { recursive: true, force: true })
      removed.push(placed)
    }
  }
  clearSkillDiscoveryCaches()
  return { ok: true, removed }
}

export async function syncHomeSkill(input: { name?: unknown }): Promise<SyncHomeSkillResult> {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!SKILL_NAME_PATTERN.test(name)) {
    return { ok: false, error: 'skill-sync-bad-name' }
  }
  const home = homedir()
  const canonicalDir = join(canonicalSkillsRoot(home), name)
  let body = await readFile(join(canonicalDir, 'SKILL.md'), 'utf8').catch(() => null)
  const destinations = resolveSkillProviderDestinations({
    scope: 'global',
    homeDirectory: home,
    detectedProviders: await detectedProviders()
  })
  if (body === null) {
    // Skill cũ chỉ nằm ở một provider root (vd ~/.kiro/skills của provider
    // chưa detected) — quét MỌI global root: ADOPT bản đầu tìm thấy làm
    // canonical rồi sync đi mọi nơi (placement vẫn chỉ vào provider detected).
    for (const root of await allHomeSkillRoots(home)) {
      const adopted = await readFile(join(root, name, 'SKILL.md'), 'utf8').catch(() => null)
      if (adopted !== null) {
        body = adopted
        await mkdir(canonicalDir, { recursive: true })
        await writeFile(join(canonicalDir, 'SKILL.md'), adopted, 'utf8')
        break
      }
    }
  }
  if (body === null) {
    return { ok: false, error: 'skill-sync-missing-skill' }
  }
  const packageDigest = createHash('sha256').update(body).digest('hex')
  const placements: SkillPlacementOutcome[] = []
  for (const destination of destinations) {
    if (destination.readsCanonicalRoot) {
      placements.push({ provider: destination.provider, status: 'canonical' })
      continue
    }
    // Placement là independent-copy lệch canonical → xoá rồi đặt lại từ
    // canonical (reconcile với receipt null không đụng bản không own).
    const placedDir = join(destination.rootPath, name)
    if (
      await stat(join(placedDir, 'SKILL.md')).then(
        () => true,
        () => false
      )
    ) {
      const placedBody = await readFile(join(placedDir, 'SKILL.md'), 'utf8').catch(() => '')
      if (placedBody !== body) {
        await rm(placedDir, { recursive: true, force: true })
      }
    }
    const result = await reconcileSkillProviderPlacement({
      canonicalPath: canonicalDir,
      skillName: name,
      destination,
      previousReceipt: null,
      packageDigest
    })
    placements.push({ provider: destination.provider, status: result?.status ?? 'failed' })
  }
  clearSkillDiscoveryCaches()
  return { ok: true, placements }
}

export async function updateHomeSkillPlacements(): Promise<{
  ok: true
  placed: { name: string; provider: string; status: string }[]
}> {
  const home = homedir()
  const root = canonicalSkillsRoot(home)
  const names = (await readdir(root, { withFileTypes: true }).catch(() => [] as Dirent[])).map(
    (entry) => entry.name
  )
  const destinations = resolveSkillProviderDestinations({
    scope: 'global',
    homeDirectory: home,
    detectedProviders: await detectedProviders()
  })
  const placed: { name: string; provider: string; status: string }[] = []
  for (const name of names) {
    const canonicalPath = join(root, name)
    const body = await readFile(join(canonicalPath, 'SKILL.md'), 'utf8').catch(() => null)
    if (body === null) {
      continue
    }
    const packageDigest = createHash('sha256').update(body).digest('hex')
    for (const destination of destinations) {
      const result = await reconcileSkillProviderPlacement({
        canonicalPath,
        skillName: name,
        destination,
        previousReceipt: null,
        packageDigest
      })
      if (result && result.status !== 'unchanged') {
        placed.push({ name, provider: destination.provider, status: result.status })
      }
    }
  }
  clearSkillDiscoveryCaches()
  return { ok: true, placed }
}
