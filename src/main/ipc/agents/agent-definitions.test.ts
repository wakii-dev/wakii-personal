import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  agentsRoot,
  bundledAgentNames,
  createHomeAgent,
  deleteHomeAgent,
  listAgentDefinitions,
  readHomeAgent,
  updateHomeAgent
} from './agent-definitions'

describe('agent definitions CRUD', () => {
  let home = ''

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), 'orca-agents-'))
    await mkdir(join(home, '.claude', 'agents', 'ba'), { recursive: true })
  })
  afterEach(async () => {
    await rm(home, { recursive: true, force: true })
  })

  const kitRoot = async (names: string[]): Promise<string> => {
    const kit = await mkdtemp(join(tmpdir(), 'orca-agents-kit-'))
    await writeFile(
      join(kit, 'kit.json'),
      JSON.stringify({ provides: names.map((name) => ({ type: 'agent', name })) })
    )
    return kit
  }

  it('creates an agent file with frontmatter at the home root', async () => {
    const result = await createHomeAgent({
      name: 'worker-x',
      description: 'Does the work',
      content: '# worker\nDo things.',
      homeDirectory: home
    })
    expect(result.ok).toBe(true)
    const markdown = await readFile(join(agentsRoot(home), 'worker-x.md'), 'utf8')
    expect(markdown).toContain('name: worker-x')
    expect(markdown).toContain('description: "Does the work"')
    expect(markdown).toContain('Do things.')
  })

  it('rejects a duplicate name and a bad name', async () => {
    await createHomeAgent({ name: 'dupe', description: 'a', content: 'b', homeDirectory: home })
    const dup = await createHomeAgent({
      name: 'dupe',
      description: 'c',
      content: 'd',
      homeDirectory: home
    })
    expect(dup).toEqual({ ok: false, error: 'agent-create-duplicate' })
    const bad = await createHomeAgent({
      name: '../evil',
      description: 'a',
      content: 'b',
      homeDirectory: home
    })
    expect(bad).toEqual({ ok: false, error: 'agent-create-bad-name' })
    const noDesc = await createHomeAgent({
      name: 'ok-name',
      description: '',
      content: 'b',
      homeDirectory: home
    })
    expect(noDesc).toEqual({ ok: false, error: 'agent-create-missing-description' })
  })

  it('lists root and grouped agents with bundled source winning over home', async () => {
    await writeFile(
      join(agentsRoot(home), 'be-dev.md'),
      '---\nname: be-dev\ndescription: "Backend dev"\n---\nBody be-dev.'
    )
    await writeFile(
      join(agentsRoot(home), 'ba', 'ba-analyst.md'),
      '---\nname: ba-analyst\ndescription: "Analyst"\n---\nBody ba.'
    )
    await writeFile(join(agentsRoot(home), 'plain.md'), 'No frontmatter at all.')
    const kit = await kitRoot(['be-dev'])
    const result = await listAgentDefinitions({ homeDirectory: home, kitRoot: kit })
    expect(result.ok).toBe(true)
    if (!result.ok) {
      return
    }
    const names = result.agents.map((agent) => agent.name).sort()
    expect(names).toEqual(['ba-analyst', 'be-dev', 'plain'])
    const beDev = result.agents.find((agent) => agent.name === 'be-dev')
    expect(beDev?.source).toBe('bundled')
    const ba = result.agents.find((agent) => agent.name === 'ba-analyst')
    expect(ba?.group).toBe('ba')
    expect(ba?.content).toContain('Body ba.')
    // full-text body payload powers search — plain.md fără frontmatter vẫn vào list theo stem
    expect(result.agents.find((agent) => agent.name === 'plain')?.content).toContain('frontmatter')
  })

  it('reads, updates and keeps the edited body', async () => {
    await createHomeAgent({
      name: 'worker-y',
      description: 'old',
      content: 'old body',
      homeDirectory: home
    })
    const read = await readHomeAgent({ name: 'worker-y', homeDirectory: home })
    expect(read.ok).toBe(true)
    const updated = await updateHomeAgent({
      name: 'worker-y',
      description: 'new desc',
      content: 'new body',
      homeDirectory: home
    })
    expect(updated.ok).toBe(true)
    const markdown = await readFile(join(agentsRoot(home), 'worker-y.md'), 'utf8')
    expect(markdown).toContain('new desc')
    expect(markdown).toContain('new body')
    const missing = await updateHomeAgent({
      name: 'no-such',
      description: 'a',
      content: 'b',
      homeDirectory: home
    })
    expect(missing).toEqual({ ok: false, error: 'agent-update-missing-agent' })
  })

  it('deletes a home agent but blocks a bundled one', async () => {
    await createHomeAgent({
      name: 'home-only',
      description: 'a',
      content: 'b',
      homeDirectory: home
    })
    await writeFile(
      join(agentsRoot(home), 'captain.md'),
      '---\nname: captain\ndescription: "c"\n---\n.'
    )
    const kit = await kitRoot(['captain'])
    const blocked = await deleteHomeAgent({ name: 'captain', homeDirectory: home, kitRoot: kit })
    expect(blocked).toEqual({ ok: false, error: 'agent-delete-bundled' })
    // file bundled vẫn còn
    await readFile(join(agentsRoot(home), 'captain.md'), 'utf8')
    const removed = await deleteHomeAgent({ name: 'home-only', homeDirectory: home, kitRoot: kit })
    expect(removed).toEqual({ ok: true })
    await expect(readFile(join(agentsRoot(home), 'home-only.md'), 'utf8')).rejects.toThrow()
  })

  it('reads bundled names from a kit.json through the sidecar root', async () => {
    const kit = await kitRoot(['verifier', 'designer'])
    const names = await bundledAgentNames(home, kit)
    expect([...names].sort()).toEqual(['designer', 'verifier'])
  })
})
