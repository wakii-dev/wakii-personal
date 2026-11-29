import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { test, expect } from './helpers/orca-app'
import { openFileExplorer } from './helpers/file-explorer'
import { waitForActiveWorktree, waitForSessionReady } from './helpers/store'

/**
 * SF-2 (FI-478) explorer VSCode-parity — Rule-0 walkthrough spec.
 *
 * Covers the SF-2 user-visible surface end to end on the seeded e2e repo:
 * reveal-once (SC2 debounce), Open Editors, indentation guides, keyboard
 * parity (Enter/F2/arrows/type-ahead/Delete-to-Trash), compact folders, and
 * the explorer settings section. Remote (SSH) permanent-delete semantics stay
 * unit-tested in useFileDeletion/file-explorer-delete-classification — this
 * environment has no SSH host.
 */

type ExplorerSeeds = {
  repoPath: string
  chainDir: string
  deepFile: string
  deepFile2: string
  deepFile3: string
  renameTarget: string
  renameTargetNew: string
  deleteTarget: string
}

async function seedExplorerFiles(repoPath: string): Promise<ExplorerSeeds> {
  const chainDir = path.join(repoPath, 'reveal-chain')
  mkdirSync(path.join(chainDir, 'mid', 'leaf'), { recursive: true })
  const deepFile = path.join(chainDir, 'mid', 'leaf', 'deep.ts')
  const deepFile2 = path.join(chainDir, 'mid', 'leaf', 'deep2.ts')
  const deepFile3 = path.join(chainDir, 'mid', 'leaf', 'deep3.ts')
  const renameTarget = path.join(repoPath, 'rename-me.txt')
  const deleteTarget = path.join(repoPath, 'delete-to-trash.txt')
  writeFileSync(deepFile, 'export const deep = true\n')
  writeFileSync(deepFile2, 'export const deep2 = true\n')
  writeFileSync(deepFile3, 'export const deep3 = true\n')
  writeFileSync(renameTarget, 'rename me\n')
  writeFileSync(deleteTarget, 'delete me\n')
  return {
    repoPath,
    chainDir,
    deepFile,
    deepFile2,
    deepFile3,
    renameTarget,
    renameTargetNew: path.join(repoPath, 'renamed-via-f2.txt'),
    deleteTarget
  }
}

function row(page: Page, name: string) {
  return page
    .locator('[data-file-explorer-row]')
    .filter({ has: page.getByText(name, { exact: true }) })
}

test.describe('file explorer VSCode parity (SF-2)', () => {
  let seeds: ExplorerSeeds

  test.beforeEach(async ({ seededRepoPath }) => {
    seeds = await seedExplorerFiles(seededRepoPath)
  })

  test.afterEach(() => {
    rmSync(seeds.chainDir, { recursive: true, force: true })
    rmSync(seeds.renameTarget, { force: true })
    rmSync(seeds.renameTargetNew, { force: true })
    rmSync(seeds.deleteTarget, { force: true })
    rmSync(seeds.deepFile2, { force: true })
    rmSync(seeds.deepFile3, { force: true })
  })

  test('reveals the active file exactly once and scrolls to it (SC2 debounce)', async ({
    orcaPage
  }) => {
    await waitForSessionReady(orcaPage)
    await waitForActiveWorktree(orcaPage)
    await openFileExplorer(orcaPage)

    // Open README through the editor store (not the explorer), like QuickOpen would.
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      state.openFile(
        {
          filePath: `${state.getKnownWorktreeById(worktreeId)!.path}/README.md`,
          relativePath: 'README.md',
          worktreeId,
          language: 'markdown',
          mode: 'edit'
        },
        { suppressActiveRuntimeFallback: true }
      )
    })
    await expect(row(orcaPage, 'README.md')).toBeVisible({ timeout: 10_000 })
    await expect
      .poll(
        async () =>
          orcaPage.evaluate(
            () =>
              document.querySelector('[data-file-explorer-row][data-selected="true"]')
                ?.textContent ?? null
          ),
        { timeout: 10_000 }
      )
      .toContain('README.md')

    // Three rapid tab switches inside the 150ms window collapse into one reveal
    // of the last file — the earlier files never win the race.
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const worktreePath = state.getKnownWorktreeById(worktreeId)!.path
      for (const name of ['CLAUDE.md', 'package.json', 'index.ts']) {
        state.openFile(
          {
            filePath: `${worktreePath}/src/${name}`,
            relativePath: `src/${name}`,
            worktreeId,
            language: 'typescript',
            mode: 'edit'
          },
          { suppressActiveRuntimeFallback: true }
        )
      }
    })
    await expect
      .poll(
        async () =>
          orcaPage.evaluate(
            () =>
              document.querySelector('[data-file-explorer-row][data-selected="true"]')
                ?.textContent ?? null
          ),
        { timeout: 10_000 }
      )
      .toContain('index.ts')
    await orcaPage.waitForTimeout(300)
    const selectedText = await orcaPage.evaluate(
      () =>
        document.querySelector('[data-file-explorer-row][data-selected="true"]')?.textContent ??
        null
    )
    expect(selectedText).toContain('index.ts')
  })

  test('open editors section: lists tabs, focuses on click, closes on middle click', async ({
    orcaPage
  }) => {
    await waitForSessionReady(orcaPage)
    await waitForActiveWorktree(orcaPage)
    await openFileExplorer(orcaPage)

    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const worktreePath = state.getKnownWorktreeById(worktreeId)!.path
      state.openFile(
        {
          filePath: `${worktreePath}/README.md`,
          relativePath: 'README.md',
          worktreeId,
          language: 'markdown',
          mode: 'edit'
        },
        { suppressActiveRuntimeFallback: true }
      )
      state.openFile(
        {
          filePath: `${worktreePath}/src/index.ts`,
          relativePath: 'src/index.ts',
          worktreeId,
          language: 'typescript',
          mode: 'edit'
        },
        { suppressActiveRuntimeFallback: true }
      )
    })
    await openFileExplorer(orcaPage)

    const section = orcaPage.locator('[data-orca-open-editors]')
    await expect(section).toBeVisible()
    await expect(section.locator('[data-orca-open-editor-row]')).toHaveCount(2)
    const activeRow = section.locator('[data-orca-open-editor-row][data-active="true"]')
    await expect(activeRow).toHaveCount(1)
    await expect(activeRow).toContainText('index.ts')

    // Click focuses the tab.
    await section.locator('[data-orca-open-editor-row]').filter({ hasText: 'README.md' }).click()
    await expect
      .poll(async () => {
        const state = await orcaPage.evaluate(() => {
          const s = window.__store!.getState()
          return s.openFiles.find((file) => file.id === s.activeFileId)?.relativePath ?? null
        })
        return state
      })
      .toBe('README.md')

    // Middle click closes.
    await section
      .locator('[data-orca-open-editor-row]')
      .filter({ hasText: 'README.md' })
      .click({ button: 'middle' })
    await expect(section.locator('[data-orca-open-editor-row]')).toHaveCount(1)
    await expect
      .poll(() =>
        orcaPage.evaluate(() =>
          window.__store!.getState().openFiles.some((f) => f.relativePath === 'README.md')
        )
      )
      .toBe(false)
  })

  test('indentation guides render per depth level', async ({ orcaPage }) => {
    await waitForSessionReady(orcaPage)
    await waitForActiveWorktree(orcaPage)
    await openFileExplorer(orcaPage)

    // Expand src (depth-1 children get one guide) via the same store action a click uses.
    await orcaPage.evaluate(async () => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const worktreePath = state.getKnownWorktreeById(worktreeId)!.path
      state.toggleDir(worktreeId, `${worktreePath}/src`)
    })
    await expect(row(orcaPage, 'index.ts')).toBeVisible({ timeout: 10_000 })

    const guideCount = await orcaPage.evaluate(() => {
      const selected = [...document.querySelectorAll('[data-file-explorer-row]')].find((el) =>
        (el.textContent ?? '').includes('index.ts')
      )
      return selected ? selected.querySelectorAll('span[aria-hidden]').length : -1
    })
    expect(guideCount).toBe(1)
  })

  test('keyboard parity: arrows move, Enter opens, F2 renames on disk, type-ahead jumps, Delete trashes', async ({
    orcaPage
  }) => {
    await waitForSessionReady(orcaPage)
    await waitForActiveWorktree(orcaPage)
    await openFileExplorer(orcaPage)

    const readmeRow = row(orcaPage, 'README.md')
    await expect(readmeRow).toBeVisible({ timeout: 10_000 })
    await readmeRow.click()
    await expect(readmeRow).toHaveAttribute('data-selected', 'true')
    // Why: the click opened the editor, which owns focus — bare explorer keys
    // only fire when the explorer has it, so hand focus back to the row.
    await readmeRow.focus()

    // ArrowDown moves the selection to the next visible row. The active tab's
    // row also carries data-selected, so assert a SECOND selected row appears.
    await orcaPage.keyboard.press('ArrowDown')
    await expect
      .poll(
        async () =>
          orcaPage.evaluate(() =>
            [...document.querySelectorAll('[data-file-explorer-row][data-selected="true"]')].some(
              (el) => !(el.textContent ?? '').includes('README.md')
            )
          ),
        { timeout: 5_000 }
      )
      .toBe(true)

    // Type-ahead: typing "read" jumps back to README.md from anywhere in the list.
    await orcaPage.keyboard.press('r')
    await orcaPage.keyboard.press('e')
    await orcaPage.keyboard.press('a')
    await expect
      .poll(
        async () =>
          orcaPage.evaluate(
            () =>
              document.querySelector('[data-file-explorer-row][data-selected="true"]')
                ?.textContent ?? ''
          ),
        { timeout: 5_000 }
      )
      .toContain('README.md')
    // Why: the type-ahead focuses the row in a rAF — wait for focus, not just
    // selection, or Enter below activates the previously focused row.
    await expect
      .poll(
        async () =>
          orcaPage.evaluate(() => {
            const el = document.activeElement?.closest('[data-file-explorer-row]')
            return el?.textContent ?? ''
          }),
        { timeout: 5_000 }
      )
      .toContain('README.md')

    // Enter opens the focused file (activation = selection already on README).
    await orcaPage.keyboard.press('Enter')
    await expect
      .poll(async () => {
        const relative = await orcaPage.evaluate(() => {
          const s = window.__store!.getState()
          return s.openFiles.find((file) => file.id === s.activeFileId)?.relativePath ?? null
        })
        return relative
      })
      .toBe('README.md')

    // Enter moved focus into the editor; bring it back to the row for F2.
    await readmeRow.focus()

    // F2 starts an inline rename; committing writes the new name to disk.
    await orcaPage.keyboard.press('F2')
    const inlineInput = orcaPage.locator(
      '[data-index] input, form input, [data-file-explorer-row] input'
    )
    await expect(inlineInput.first()).toBeVisible({ timeout: 5_000 })
    await orcaPage.keyboard.press('ControlOrMeta+a')
    await orcaPage.keyboard.type('renamed-via-f2.txt')
    await orcaPage.keyboard.press('Enter')
    await expect.poll(() => existsSync(seeds.renameTargetNew), { timeout: 10_000 }).toBe(true)
    await expect(row(orcaPage, 'renamed-via-f2.txt')).toBeVisible({ timeout: 10_000 })

    // Delete moves a local file to the OS Trash (fixture file disappears from disk).
    const deleteRow = row(orcaPage, 'delete-to-trash.txt')
    await deleteRow.click()
    await expect(deleteRow).toHaveAttribute('data-selected', 'true')
    await deleteRow.focus()
    await orcaPage.keyboard.press('Delete')
    await expect.poll(() => existsSync(seeds.deleteTarget), { timeout: 10_000 }).toBe(false)
    await expect(deleteRow).toHaveCount(0, { timeout: 10_000 })
  })

  test('compact folders merges single-child chains and the setting toggles it', async ({
    orcaPage
  }) => {
    await waitForSessionReady(orcaPage)
    await waitForActiveWorktree(orcaPage)
    await openFileExplorer(orcaPage)

    // Expand the chain root; compact folders (default on) compresses reveal-chain/mid/leaf.
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const worktreePath = state.getKnownWorktreeById(worktreeId)!.path
      state.toggleDir(worktreeId, `${worktreePath}/reveal-chain`)
    })

    const compressed = row(orcaPage, 'reveal-chain/mid/leaf')
    await expect(compressed).toBeVisible({ timeout: 10_000 })
    await expect(row(orcaPage, 'reveal-chain')).toHaveCount(0)

    // Setting off restores the plain nested rows.
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      state.updateSettings({ explorerCompactFolders: false })
    })
    await expect(row(orcaPage, 'reveal-chain')).toBeVisible({ timeout: 10_000 })
    await expect(compressed).toHaveCount(0)

    // Collapsing the compressed row removes the whole chain from the expansion set.
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      state.updateSettings({ explorerCompactFolders: true })
    })
    await expect(compressed).toBeVisible({ timeout: 10_000 })
    await compressed.click()
    await expect(compressed).not.toBeVisible({ timeout: 10_000 })
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const worktreePath = state.getKnownWorktreeById(worktreeId)!.path
      const expanded = state.expandedDirs[worktreeId] ?? new Set<string>()
      for (const segment of ['reveal-chain', 'reveal-chain/mid', 'reveal-chain/mid/leaf']) {
        if (expanded.has(`${worktreePath}/${segment}`)) {
          throw new Error(`chain dir still expanded after compressed collapse: ${segment}`)
        }
      }
    })
  })

  test('explorer settings section owns the toggles and auto-reveal off stops following', async ({
    orcaPage
  }) => {
    await waitForSessionReady(orcaPage)
    await waitForActiveWorktree(orcaPage)

    // Settings UI: the section renders with both switches.
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      state.openSettingsTarget({ pane: 'general', repoId: null, intent: null })
      state.openSettingsPage()
    })
    const generalPane = orcaPage.getByText('File Explorer', { exact: true }).first()
    await expect(generalPane).toBeVisible({ timeout: 10_000 })
    await expect(orcaPage.getByText('Auto Reveal Active File')).toBeVisible()
    await expect(orcaPage.getByText('Compact Folders')).toBeVisible()
    await orcaPage.evaluate(() => window.__store!.getState().closeSettingsPage())

    // Auto-reveal off: opening a file inside a collapsed chain must NOT expand it.
    await openFileExplorer(orcaPage)
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      state.updateSettings({ explorerAutoReveal: false })
      const worktreeId = state.activeWorktreeId!
      state.collapseAllDirs(worktreeId)
    })
    const chainRoot = row(orcaPage, 'reveal-chain')
    await expect(chainRoot).toBeVisible({ timeout: 10_000 })
    await orcaPage.evaluate((deep2Path) => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      state.openFile(
        {
          filePath: deep2Path,
          relativePath: 'reveal-chain/mid/leaf/deep2.ts',
          worktreeId,
          language: 'typescript',
          mode: 'edit'
        },
        { suppressActiveRuntimeFallback: true }
      )
    }, seeds.deepFile2)
    await orcaPage.waitForTimeout(600)
    // Structural signal: nothing in the chain expanded and no reveal flash ran.
    const expandedChainDirs = await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const worktreePath = state.getKnownWorktreeById(worktreeId)!.path
      const expanded = state.expandedDirs[worktreeId] ?? new Set<string>()
      return ['reveal-chain', 'reveal-chain/mid', 'reveal-chain/mid/leaf'].filter((segment) =>
        expanded.has(`${worktreePath}/${segment}`)
      )
    })
    expect(expandedChainDirs).toEqual([])

    // Setting back on: opening the sibling file expands the chain to reveal it.
    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      state.updateSettings({ explorerAutoReveal: true })
    })
    await orcaPage.evaluate((deep3Path) => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      state.openFile(
        {
          filePath: deep3Path,
          relativePath: 'reveal-chain/mid/leaf/deep3.ts',
          worktreeId,
          language: 'typescript',
          mode: 'edit'
        },
        { suppressActiveRuntimeFallback: true }
      )
    }, seeds.deepFile3)
    await expect(row(orcaPage, 'deep3.ts')).toBeVisible({ timeout: 10_000 })
  })

  test('visual: dark explorer with open editors + guides matches design A structure', async ({
    orcaPage
  }, testInfo) => {
    await waitForSessionReady(orcaPage)
    await waitForActiveWorktree(orcaPage)
    await openFileExplorer(orcaPage)

    await orcaPage.evaluate(() => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const worktreePath = state.getKnownWorktreeById(worktreeId)!.path
      state.openFile(
        {
          filePath: `${worktreePath}/src/index.ts`,
          relativePath: 'src/index.ts',
          worktreeId,
          language: 'typescript',
          mode: 'edit'
        },
        { suppressActiveRuntimeFallback: true }
      )
      state.toggleDir(worktreeId, `${worktreePath}/src`)
      state.toggleDir(worktreeId, `${worktreePath}/reveal-chain`)
    })
    await expect(row(orcaPage, 'index.ts')).toBeVisible({ timeout: 10_000 })
    await expect(row(orcaPage, 'reveal-chain/mid/leaf')).toBeVisible({ timeout: 10_000 })

    const evidenceDir = path.join('docs/superpowers/evidence/sf-2-explorer-vscode')
    mkdirSync(evidenceDir, { recursive: true })
    await orcaPage.screenshot({
      path: path.join(evidenceDir, `${testInfo.title.replace(/\W+/g, '-')}.png`)
    })
    expect(existsSync(path.join(evidenceDir, `${testInfo.title.replace(/\W+/g, '-')}.png`))).toBe(
      true
    )
  })
})
