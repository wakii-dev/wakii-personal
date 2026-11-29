import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Startup budget (SF-1 acceptance): the ⌘⇧P palette must not slow app startup, so its
 * modules may only be reachable from the renderer entries behind the lazy modal mount
 * (`import('../components/command-palette/CommandPalette')` in AppRootSurfaces). This
 * walks the STATIC import graph from every renderer entry and refuses any
 * command-palette module; dynamic `import()` specifiers are treated as boundaries and
 * not traversed — that is the whole point, unlike renderer-node-builtin-boundary which
 * walks lazy routes too.
 */
const RENDERER_SRC = path.resolve(import.meta.dirname, '../..')
const REPO_SRC = path.resolve(RENDERER_SRC, '../..')
const PALETTE_DIR = path.join(RENDERER_SRC, 'components', 'command-palette')
const ENTRIES = ['main.tsx', 'popout.tsx', 'web/main.tsx']
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx']

/** Static `import`/`export ... from` specifiers only — dynamic `import(...)` is a lazy boundary here. */
function collectStaticImportSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const pattern =
    /(?:^|[\s;}])(?:import|export)(\s+type\s|\s*\{[^}]*\}|[^'"]*?)?\s*from\s*['"]([^'"]+)['"]|(?:^|[\s;}])import\s*['"]([^'"]+)['"]/g
  for (const match of source.matchAll(pattern)) {
    const clause = match[1] ?? ''
    const specifier = match[2] ?? match[3]
    if (!specifier || /^\s*type\s/.test(clause)) {
      continue
    }
    const bindings = clause.trim().startsWith('{') ? clause.trim().slice(1, -1).split(',') : null
    if (bindings && bindings.some((b) => b.trim()) && bindings.every((b) => /^\s*type\s/.test(b))) {
      continue
    }
    specifiers.push(specifier)
  }
  return specifiers
}

function resolveModule(specifier: string, fromFile: string): string | null {
  let base: string
  if (specifier.startsWith('@/')) {
    base = path.join(RENDERER_SRC, specifier.slice(2))
  } else if (specifier.startsWith('.')) {
    base = path.resolve(path.dirname(fromFile), specifier)
  } else {
    return null
  }
  for (const candidate of [
    ...EXTENSIONS.map((ext) => `${base}${ext}`),
    ...EXTENSIONS.map((ext) => path.join(base, `index${ext}`))
  ]) {
    if (existsSync(candidate)) {
      return candidate
    }
  }
  return null
}

function walkStaticImportGraph(): Map<string, string[]> {
  const pathToFile = new Map<string, string[]>()
  const queue: string[] = []
  for (const entry of ENTRIES) {
    const file = path.join(RENDERER_SRC, entry)
    pathToFile.set(file, [file])
    queue.push(file)
  }
  while (queue.length > 0) {
    const file = queue.shift()
    if (file === undefined) {
      continue
    }
    const chain = pathToFile.get(file)
    if (chain === undefined) {
      continue
    }
    for (const specifier of collectStaticImportSpecifiers(readFileSync(file, 'utf8'))) {
      const resolved = resolveModule(specifier, file)
      if (!resolved || pathToFile.has(resolved)) {
        continue
      }
      pathToFile.set(resolved, [...chain, resolved])
      queue.push(resolved)
    }
  }
  return pathToFile
}

describe('command palette startup boundary', () => {
  it('is not reachable from any renderer entry through static imports', () => {
    const graph = walkStaticImportGraph()
    const offenders: string[] = []
    for (const [file, chain] of graph) {
      if (!file.startsWith(`${PALETTE_DIR}${path.sep}`)) {
        continue
      }
      const relativeChain = chain.map((step) => path.relative(REPO_SRC, step)).join('\n    -> ')
      offenders.push(`${path.relative(REPO_SRC, file)} via\n    ${relativeChain}`)
    }
    expect(offenders.join('\n\n')).toBe('')
  })

  it('walks a real graph and really mounts the palette, so the guard is live', () => {
    const graph = walkStaticImportGraph()
    expect(graph.size).toBeGreaterThan(1_000)
    const appRootSurfaces = path.join(RENDERER_SRC, 'app-shell/AppRootSurfaces.tsx')
    expect(graph.has(appRootSurfaces)).toBe(true)
    const source = readFileSync(appRootSurfaces, 'utf8')
    expect(source).toMatch(/import\(['"].*command-palette\/CommandPalette['"]\)/)
  })
})
