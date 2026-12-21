// Agent definitions (lane exec-agents-mgmt): list/CRUD trên ~/.claude/agents —
// .md ở root + subfolder group (ba/). Bundled = tên trong kit.json provides
// (type agent) của kit đã install, đọc qua sidecar ~/.claude/bin/.kit-provides.json
// (srcKitRoot). Mô hình mirror skill-create-home; KHÔNG đụng cơ chế bot dùng
// agent (roster role + brief) — chỉ quản lý danh mục definition.
import { homedir } from 'node:os'
import { readdir, readFile, mkdir, writeFile, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import {
  AGENT_NAME_PATTERN,
  type AgentDefinition,
  type AgentListResult,
  type AgentReadResult,
  type AgentCreateResult,
  type AgentUpdateResult,
  type AgentDeleteResult
} from '../../../shared/agents/agent-definition-contract'

export type { AgentCreateResult, AgentUpdateResult }

export type ListAgentsInput = { homeDirectory?: string; kitRoot?: string }

export function agentsRoot(homeDirectory: string = homedir()): string {
  return join(homeDirectory, '.claude', 'agents')
}

function agentFrontmatter(name: string, description: string, content: string): string {
  const quoted = description.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `---\nname: ${name}\ndescription: "${quoted}"\n---\n\n${content.trim()}\n`
}

export function parseAgentFrontmatter(markdown: string): {
  description: string
  content: string
  name: string | null
} {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(markdown)
  const frontmatter = match?.[1] ?? ''
  const name = /^name:\s*(.*?)\s*$/m.exec(frontmatter)?.[1] ?? null
  const description = /^description:\s*"?(.*?)"?\s*$/m.exec(frontmatter)?.[1] ?? ''
  return { name, description, content: markdown.slice(match?.[0].length ?? 0).trim() }
}

/** Bundled agent names: kit.json provides (type agent) của kit đang install,
 *  tìm kit root qua sidecar bin/.kit-provides.json. Trống khi chưa install kit. */
export async function bundledAgentNames(
  homeDirectory: string = homedir(),
  kitRootOverride?: string
): Promise<Set<string>> {
  if (kitRootOverride) {
    return readBundledNames(kitRootOverride)
  }
  try {
    const sidecar = JSON.parse(
      await readFile(join(homeDirectory, '.claude', 'bin', '.kit-provides.json'), 'utf8')
    ) as { srcKitRoot?: unknown }
    if (typeof sidecar.srcKitRoot === 'string') {
      return await readBundledNames(sidecar.srcKitRoot)
    }
  } catch {
    // Chưa install kit hoặc sidecar lỗi → không có bundled nào, vẫn list home.
  }
  return new Set()
}

async function readBundledNames(kitRoot: string): Promise<Set<string>> {
  try {
    const kit = JSON.parse(await readFile(join(kitRoot, 'kit.json'), 'utf8')) as {
      provides?: { type?: unknown; name?: unknown }[]
    }
    return new Set(
      (kit.provides ?? [])
        .filter((entry) => entry?.type === 'agent' && typeof entry.name === 'string')
        .map((entry) => entry.name as string)
    )
  } catch {
    return new Set()
  }
}

async function agentFiles(root: string): Promise<{ group: string | null; file: string }[]> {
  const files: { group: string | null; file: string }[] = []
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push({ group: null, file: entry.name })
      continue
    }
    if (!entry.isDirectory()) {
      continue
    }
    const nested = await readdir(join(root, entry.name), { withFileTypes: true }).catch(() => [])
    for (const sub of nested) {
      if (sub.isFile() && sub.name.endsWith('.md')) {
        files.push({ group: entry.name, file: sub.name })
      }
    }
  }
  return files
}

export async function listAgentDefinitions(input: ListAgentsInput = {}): Promise<AgentListResult> {
  const home = input.homeDirectory ?? homedir()
  const root = agentsRoot(home)
  const bundled = await bundledAgentNames(home, input.kitRoot)
  const files = await agentFiles(root)
  const byName = new Map<string, AgentDefinition>()
  for (const { group, file } of files) {
    const markdown = await readFile(join(root, ...(group ? [group] : []), file), 'utf8').catch(
      () => null
    )
    if (markdown === null) {
      continue
    }
    const parsed = parseAgentFrontmatter(markdown)
    const stem = basename(file, '.md')
    const name = parsed.name?.trim() || stem
    const definition: AgentDefinition = {
      name,
      description: parsed.description,
      group,
      // Bundled thắng home khi trùng name (Skills pane cùng rule).
      source: bundled.has(name) ? 'bundled' : 'home',
      path: join(root, ...(group ? [group] : []), file),
      content: parsed.content
    }
    const existing = byName.get(name)
    byName.set(
      name,
      existing && existing.source === 'bundled' && definition.source !== 'bundled'
        ? existing
        : definition
    )
  }
  return {
    ok: true,
    agents: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
  }
}

async function findAgentPath(
  root: string,
  name: string
): Promise<{ group: string | null; file: string } | null> {
  for (const { group, file } of await agentFiles(root)) {
    const markdown = await readFile(join(root, ...(group ? [group] : []), file), 'utf8').catch(
      () => null
    )
    const parsed = markdown === null ? null : parseAgentFrontmatter(markdown)
    const agentName = parsed?.name?.trim() || basename(file, '.md')
    if (agentName === name) {
      return { group, file }
    }
  }
  return null
}

export type CreateAgentInput = {
  name?: unknown
  description?: unknown
  content?: unknown
  homeDirectory?: unknown
}

export async function createHomeAgent(input: CreateAgentInput): Promise<AgentCreateResult> {
  const home = input.homeDirectory === undefined ? homedir() : String(input.homeDirectory)
  return createAgentInRoot(input, agentsRoot(home))
}

async function createAgentInRoot(
  input: CreateAgentInput,
  root: string
): Promise<AgentCreateResult> {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const content = typeof input.content === 'string' ? input.content : ''
  if (!AGENT_NAME_PATTERN.test(name)) {
    return { ok: false, error: 'agent-create-bad-name' }
  }
  if (!description) {
    return { ok: false, error: 'agent-create-missing-description' }
  }
  if (!content.trim()) {
    return { ok: false, error: 'agent-create-missing-content' }
  }
  const target = join(root, `${name}.md`)
  if (
    await readFile(target, 'utf8').then(
      () => true,
      () => false
    )
  ) {
    return { ok: false, error: 'agent-create-duplicate' }
  }
  await mkdir(root, { recursive: true })
  await writeFile(target, agentFrontmatter(name, description, content), 'utf8')
  return { ok: true, path: target }
}

export type UpdateAgentInput = {
  name?: unknown
  description?: unknown
  content?: unknown
  homeDirectory?: unknown
}

export async function updateHomeAgent(input: UpdateAgentInput): Promise<AgentUpdateResult> {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const content = typeof input.content === 'string' ? input.content : ''
  if (!name) {
    return { ok: false, error: 'agent-update-bad-name' }
  }
  if (!description || !content.trim()) {
    return { ok: false, error: 'agent-update-missing-fields' }
  }
  const root = agentsRoot(
    input.homeDirectory === undefined ? homedir() : String(input.homeDirectory)
  )
  const found = await findAgentPath(root, name)
  if (!found) {
    return { ok: false, error: 'agent-update-missing-agent' }
  }
  const target = join(root, ...(found.group ? [found.group] : []), found.file)
  const previous = await readFile(target, 'utf8')
  await writeFile(target, agentFrontmatter(name, description, content), 'utf8')
  return { ok: true, previous: previous.length }
}

export async function readHomeAgent(input: {
  name?: unknown
  homeDirectory?: unknown
}): Promise<AgentReadResult> {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  // Pattern gate chỉ ở create (path do input); read/update/delete tìm file qua
  // scan nên tên tự viết tay (spaces/hoa) vẫn đọc được — không nuốt im dead button.
  if (!name) {
    return { ok: false, error: 'agent-read-bad-name' }
  }
  const root = agentsRoot(
    input.homeDirectory === undefined ? homedir() : String(input.homeDirectory)
  )
  const found = await findAgentPath(root, name)
  if (!found) {
    return { ok: false, error: 'agent-read-missing-agent' }
  }
  const markdown = await readFile(
    join(root, ...(found.group ? [found.group] : []), found.file),
    'utf8'
  )
  return { ok: true, markdown }
}

export async function deleteHomeAgent(input: {
  name?: unknown
  homeDirectory?: unknown
  kitRoot?: string
}): Promise<AgentDeleteResult> {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) {
    return { ok: false, error: 'agent-delete-bad-name' }
  }
  const home = input.homeDirectory === undefined ? homedir() : String(input.homeDirectory)
  const root = agentsRoot(home)
  const found = await findAgentPath(root, name)
  if (!found) {
    return { ok: false, error: 'agent-delete-missing-agent' }
  }
  const bundled = await bundledAgentNames(home, input.kitRoot)
  if (bundled.has(name)) {
    return { ok: false, error: 'agent-delete-bundled' }
  }
  await rm(join(root, ...(found.group ? [found.group] : []), found.file), { force: true })
  return { ok: true }
}
