import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  bootstrapBundledPlugins,
  bundledDriftedPlugins,
  bundledStableDriftedPlugins,
  resolveBundledPluginRoot
} from './bootstrap/plugin-bundled-bootstrap'
import { hashPluginTree } from './artifacts/plugin-content-hash'
import { writePluginCurrentPointer } from './installation/plugin-current-pointer'
import { serializePluginLockfile, type PluginLockfile } from '../../shared/plugins/installation/plugin-install-lockfile'
import { PLUGIN_SCHEMA_NEWEST_SINCE } from '../../shared/plugins/installation/plugin-host-version'

const launchRoot = join(process.cwd(), 'resources', 'plugins', 'launch')
const temporaryRoots: string[] = []

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  )
})

async function makeFixture(): Promise<{ root: string; userDataPath: string; pluginKey: string }> {
  const resourcesPath = await mkdtemp(join(tmpdir(), 'orca-drift-resources-'))
  const userDataPath = await mkdtemp(join(tmpdir(), 'orca-drift-user-data-'))
  temporaryRoots.push(resourcesPath, userDataPath)
  const packagedRoot = join(resourcesPath, 'plugins', 'launch')
  await cp(launchRoot, packagedRoot, { recursive: true })
  const index = z
    .object({
      plugins: z.array(z.object({ pluginKey: z.string(), path: z.string(), contentHash: z.string() }))
    })
    .parse(JSON.parse(await readFile(join(packagedRoot, 'bundled-plugins.json'), 'utf8')))
  // Why skip wakii.team-chat: a dirty worktree kit (uncommitted edits) hashes differently from
  // the committed bundled-plugins.json, so only a clean tree bootstraps it without errors.
  const first = index.plugins.find((plugin) => plugin.pluginKey !== 'wakii.team-chat')!
  return { root: packagedRoot, userDataPath, pluginKey: first.pluginKey }
}

async function writeLock(pluginsDir: string, pluginKey: string, contentHash: string): Promise<void> {
  const lock: PluginLockfile = {
    version: 1,
    plugins: {
      [pluginKey]: {
        pluginKey,
        version: '1.0.0',
        source: { kind: 'bundled', bundleId: pluginKey },
        resolvedCommit: null,
        contentHash,
        consentFingerprint: 'fp',
        installedAt: 0
      }
    }
  }
  await mkdir(pluginsDir, { recursive: true })
  await writeFile(join(pluginsDir, 'plugins.lock.json'), JSON.stringify(serializePluginLockfile(lock)))
}

describe('bundledDriftedPlugins', () => {
  it('reports fingerprint drift with the old and new hashes so the host can log the swap', async () => {
    const { root, userDataPath, pluginKey } = await makeFixture()
    const index = z
      .object({ plugins: z.array(z.object({ pluginKey: z.string(), contentHash: z.string() })) })
      .parse(JSON.parse(await readFile(join(root, 'bundled-plugins.json'), 'utf8')))
    const shipped = index.plugins.find((plugin) => plugin.pluginKey === pluginKey)!
    await writeLock(join(userDataPath, 'plugins'), pluginKey, shipped.contentHash)
    await mkdir(join(userDataPath, 'plugins', pluginKey), { recursive: true })
    // Simulate an app update leaving the old snapshot current.
    await writePluginCurrentPointer(join(userDataPath, 'plugins', pluginKey), 'c'.repeat(64))

    const drifted = await bundledDriftedPlugins({ root, userDataPath })

    expect(drifted).toEqual([
      { pluginKey, fromHash: 'c'.repeat(64), toHash: shipped.contentHash }
    ])
  })

  it('reports no drift when the pointer matches the bundle', async () => {
    const { root, userDataPath, pluginKey } = await makeFixture()
    const index = z
      .object({ plugins: z.array(z.object({ pluginKey: z.string(), contentHash: z.string() })) })
      .parse(JSON.parse(await readFile(join(root, 'bundled-plugins.json'), 'utf8')))
    const shipped = index.plugins.find((plugin) => plugin.pluginKey === pluginKey)!
    await writeLock(join(userDataPath, 'plugins'), pluginKey, shipped.contentHash)
    await mkdir(join(userDataPath, 'plugins', pluginKey), { recursive: true })
    await writePluginCurrentPointer(join(userDataPath, 'plugins', pluginKey), shipped.contentHash)

    expect(await bundledDriftedPlugins({ root, userDataPath })).toEqual([])
  })

  it('skips plugins the user installed from the catalog, not the bundle', async () => {
    const { root, userDataPath, pluginKey } = await makeFixture()
    const pluginsDir = join(userDataPath, 'plugins')
    const lock: PluginLockfile = {
      version: 1,
      plugins: {
        [pluginKey]: {
          pluginKey,
          version: '1.0.0',
          source: { kind: 'local-path', path: '/tmp/some-plugin' },
          resolvedCommit: null,
          contentHash: 'd'.repeat(64),
          consentFingerprint: 'fp',
          installedAt: 0
        }
      }
    }
    await mkdir(pluginsDir, { recursive: true })
    await writeFile(join(pluginsDir, 'plugins.lock.json'), JSON.stringify(serializePluginLockfile(lock)))

    expect(await bundledDriftedPlugins({ root, userDataPath })).toEqual([])
  })
})

// Simulate a rehash: rewrite the tree, then re-derive that plugin's contentHash in the
// bundled index the way rehash-kit does, so pointer (old hash) != index hash.
async function reindexPluginHash(
  root: string,
  pluginKey: string
): Promise<string> {
  const indexPath = join(root, 'bundled-plugins.json')
  const index = z
    .object({
      version: z.literal(1),
      plugins: z.array(
        z.object({ pluginKey: z.string(), path: z.string(), contentHash: z.string() })
      )
    })
    .parse(JSON.parse(await readFile(indexPath, 'utf8')))
  const entry = index.plugins.find((plugin) => plugin.pluginKey === pluginKey)!
  const hashed = await hashPluginTree(join(root, entry.path))
  if (!hashed.ok) {
    throw new Error(hashed.error)
  }
  entry.contentHash = hashed.hash
  await writeFile(indexPath, JSON.stringify({ version: 1, plugins: index.plugins }))
  return hashed.hash
}

describe('bundledStableDriftedPlugins (volatile files excluded)', () => {
  it('ignores a rehash that only regenerated kit.json — no extract, no worker restart', async () => {
    const { root, userDataPath, pluginKey } = await makeFixture()
    const first = await bootstrapBundledPlugins({
      root,
      userDataPath,
      hostVersion: PLUGIN_SCHEMA_NEWEST_SINCE
    })
    expect(first.installed).toContain(pluginKey)
    const pointerPath = join(userDataPath, 'plugins', pluginKey, 'current')
    const oldHash = (await readFile(pointerPath, 'utf8')).trim()

    // Volatile-only change: kit.json (rehash-synthesized) appears; stable content untouched.
    const bundleDir = join(root, pluginKey)
    await mkdir(join(bundleDir, 'kit'), { recursive: true })
    await writeFile(join(bundleDir, 'kit', 'kit.json'), '{"kitHash":"deadbeef"}')
    const newHash = await reindexPluginHash(root, pluginKey)
    expect(newHash).not.toBe(oldHash)

    // Full-tree check flags it (this is the loop driver); the stable check must not.
    expect(await bundledDriftedPlugins({ root, userDataPath })).not.toEqual([])
    expect(await bundledStableDriftedPlugins({ root, userDataPath })).toEqual([])
  })

  it('reports drift when real content changes, not just volatile files', async () => {
    const { root, userDataPath, pluginKey } = await makeFixture()
    const first = await bootstrapBundledPlugins({
      root,
      userDataPath,
      hostVersion: PLUGIN_SCHEMA_NEWEST_SINCE
    })
    expect(first.installed).toContain(pluginKey)
    const pointer = (await readFile(join(userDataPath, 'plugins', pluginKey, 'current'), 'utf8')).trim()

    // Real content change: a lib file gains bytes.
    const bundleDir = join(root, pluginKey)
    await mkdir(join(bundleDir, 'lib'), { recursive: true })
    await writeFile(join(bundleDir, 'lib', 'drift-probe.mjs'), 'export const probe = 1\n')
    await reindexPluginHash(root, pluginKey)

    expect(await bundledStableDriftedPlugins({ root, userDataPath })).toEqual([
      { pluginKey, fromHash: pointer, toHash: expect.any(String) }
    ])
  })
})

describe('bootstrapBundledPlugins hash mismatch guard', () => {
  it('keeps the old snapshot when the bundle content does not match its release index', async () => {
    const { root, userDataPath, pluginKey } = await makeFixture()
    // First bootstrap lands the shipped snapshot so there is an old one to keep.
    // Why not errors == []: a dirty worktree kit hashes differently from the committed
    // bundled-plugins.json and may error here; the fixture plugin must install cleanly.
    const first = await bootstrapBundledPlugins({
      root,
      userDataPath,
      hostVersion: PLUGIN_SCHEMA_NEWEST_SINCE
    })
    expect(first.errors.map((error) => error.pluginKey)).not.toContain(pluginKey)
    expect(first.installed).toContain(pluginKey)
    const pointerPath = join(userDataPath, 'plugins', pluginKey, 'current')
    const oldHash = (await readFile(pointerPath, 'utf8')).trim()

    // Corrupt the release index hash: extraction must refuse and keep the old snapshot.
    const indexPath = join(root, 'bundled-plugins.json')
    const index = z
      .object({
        version: z.literal(1),
        plugins: z.array(
          z.object({ pluginKey: z.string(), path: z.string(), contentHash: z.string() })
        )
      })
      .parse(JSON.parse(await readFile(indexPath, 'utf8')))
    const corrupted = index.plugins.map((plugin) =>
      plugin.pluginKey === pluginKey ? { ...plugin, contentHash: '0'.repeat(64) } : plugin
    )
    await writeFile(
      indexPath,
      JSON.stringify({ version: 1, plugins: corrupted })
    )

    const second = await bootstrapBundledPlugins({
      root,
      userDataPath,
      hostVersion: PLUGIN_SCHEMA_NEWEST_SINCE
    })

    expect(second.errors.map((error) => error.pluginKey)).toContain(pluginKey)
    expect((await readFile(pointerPath, 'utf8')).trim()).toBe(oldHash)
    await stat(join(userDataPath, 'plugins', pluginKey, oldHash))
  })
})

describe('resolveBundledPluginRoot sanity', () => {
  it('resolves the packaged layout used by the drift fixtures', () => {
    expect(
      resolveBundledPluginRoot({ isPackaged: true, resourcesPath: '/r', appPath: '/r/app.asar' })
    ).toBe(join('/r', 'plugins', 'launch'))
  })
})
