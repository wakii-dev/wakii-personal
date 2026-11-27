// Per-provider placement status tách từ skill-create-home.ts (max-lines):
// union mọi global root (kể cả provider chưa detected), so SKILL.md bytes.
import { homedir } from 'node:os'
import type { Dirent } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { HomeSkillProviderStatus } from '../../../shared/skills/create/skill-create-contract'
import {
  resolveSkillProviderDestinations,
  type SkillProviderDestination
} from '../../skills/providers/skill-provider-destinations'
import { allHomeSkillRoots, canonicalSkillsRoot } from './skill-create-home-validation'
import { detectedProviders } from './skill-create-home-detected'

export async function destinationSkillStatus(
  destination: SkillProviderDestination,
  name: string,
  canonicalBody: string
): Promise<HomeSkillProviderStatus['providers'][number]> {
  if (destination.readsCanonicalRoot) {
    return { provider: destination.provider, status: 'ready' }
  }
  const placed = join(destination.rootPath, name, 'SKILL.md')
  const body = await readFile(placed, 'utf8').catch(() => null)
  if (body === null) {
    return { provider: destination.provider, status: 'missing' }
  }
  return { provider: destination.provider, status: body === canonicalBody ? 'ready' : 'outdated' }
}

export async function homeSkillProviderStatus(): Promise<{
  ok: true
  skills: HomeSkillProviderStatus[]
}> {
  const home = homedir()
  const root = canonicalSkillsRoot(home)
  const names = new Set(
    (await readdir(root, { withFileTypes: true }).catch(() => [] as Dirent[]))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  )
  const destinations = resolveSkillProviderDestinations({
    scope: 'global',
    homeDirectory: home,
    detectedProviders: await detectedProviders()
  })
  // Union mọi global root (kể cả provider chưa detected, vd ~/.kiro/skills).
  for (const scanRoot of await allHomeSkillRoots(home)) {
    for (const entry of await readdir(scanRoot, { withFileTypes: true }).catch(
      () => [] as Dirent[]
    )) {
      if (entry.isDirectory()) {
        names.add(entry.name)
      }
    }
  }
  const skills: HomeSkillProviderStatus[] = []
  for (const name of [...names].sort()) {
    // Body chuẩn: canonical nếu có, không thì bản đầu trong mọi global root.
    let canonicalBody = await readFile(join(root, name, 'SKILL.md'), 'utf8').catch(() => null)
    if (canonicalBody === null) {
      for (const scanRoot of await allHomeSkillRoots(home)) {
        if (scanRoot === root) {
          continue
        }
        canonicalBody = await readFile(join(scanRoot, name, 'SKILL.md'), 'utf8').catch(() => null)
        if (canonicalBody !== null) {
          break
        }
      }
    }
    if (canonicalBody === null) {
      continue
    }
    skills.push({
      name,
      providers: await Promise.all(
        destinations.map((destination) => destinationSkillStatus(destination, name, canonicalBody))
      )
    })
  }
  return { ok: true, skills }
}
