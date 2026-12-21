import { describe, expect, it } from 'vitest'
import { fuzzyMatchQuery, rankPaletteEntries } from './palette-fuzzy-rank'

describe('fuzzyMatchQuery', () => {
  it('returns score 0 with empty indices for an empty query', () => {
    expect(fuzzyMatchQuery('', 'Command Palette')).toEqual({ score: 0, indices: [] })
  })

  it('returns null when the query is not a subsequence', () => {
    expect(fuzzyMatchQuery('xyz', 'Command Palette')).toBeNull()
  })

  it('rewards word boundaries over mid-word matches', () => {
    const boundary = fuzzyMatchQuery('s', 'Open Settings')
    const midWord = fuzzyMatchQuery('s', 'assemble')
    expect(boundary).not.toBeNull()
    expect(midWord).not.toBeNull()
    expect(boundary!.score).toBeGreaterThan(midWord!.score)
  })

  it('rewards consecutive characters over scattered ones', () => {
    const consecutive = fuzzyMatchQuery('ter', 'New terminal tab')
    const scattered = fuzzyMatchQuery('ter', 'poster era')
    expect(consecutive!.score).toBeGreaterThan(scattered!.score)
  })

  it('is case-insensitive', () => {
    expect(fuzzyMatchQuery('TERM', 'New terminal tab')).not.toBeNull()
  })
})

describe('rankPaletteEntries', () => {
  type FixtureEntry = { id: string; title: string }

  const ENTRIES: FixtureEntry[] = [
    { id: 'tab.newTerminal', title: 'New terminal tab' },
    { id: 'terminal.splitRight', title: 'Split terminal right' },
    { id: 'app.settings', title: 'Open Settings' },
    { id: 'add-quick-command', title: 'Add Quick Command' },
    { id: 'tab.openQuickCommandsMenu', title: 'Toggle Quick Commands menu' }
  ]

  it('keeps every entry with score 0 for an empty query', () => {
    const ranked = rankPaletteEntries(
      '',
      ENTRIES,
      (e) => e.title,
      (e) => e.id
    )
    expect(ranked).toHaveLength(ENTRIES.length)
    expect(ranked.every((r) => r.score === 0 && r.highlightIndices.length === 0)).toBe(true)
  })

  it('drops non-matching entries and sorts by score descending', () => {
    const ranked = rankPaletteEntries(
      'ter',
      ENTRIES,
      (e) => e.title,
      (e) => e.id
    )
    expect(ranked.length).toBeGreaterThan(0)
    expect(ranked.every((r) => r.score > 0))
    for (let i = 1; i < ranked.length; i += 1) {
      expect(ranked[i - 1].score).toBeGreaterThanOrEqual(ranked[i].score)
    }
  })

  it('weights the title 3x over the id', () => {
    const titleOnly: FixtureEntry[] = [{ id: 'zzz.unrelated', title: 'terminal' }]
    const idOnly: FixtureEntry[] = [{ id: 'terminal.something', title: 'Unrelated title' }]
    const rankedTitle = rankPaletteEntries(
      'terminal',
      titleOnly,
      (e) => e.title,
      (e) => e.id
    )
    const rankedId = rankPaletteEntries(
      'terminal',
      idOnly,
      (e) => e.title,
      (e) => e.id
    )
    // Same textual match, but the title hit earns 3x the id hit.
    expect(rankedTitle[0].score).toBeGreaterThan(rankedId[0].score)
    expect(rankedTitle[0].score).toBeCloseTo(rankedId[0].score * 3, 5)
  })

  it('highlights the matched title characters as a subsequence', () => {
    const title = 'Toggle Word Wrap'
    const ranked = rankPaletteEntries(
      'wrap',
      [{ id: 'editor.toggleWordWrap', title }],
      (e) => e.title,
      (e) => e.id
    )
    expect(ranked[0].highlightIndices.map((i) => title[i].toLowerCase()).join('')).toBe('wrap')
  })

  it('leaves the title unhighlighted when only the id matches', () => {
    const ranked = rankPaletteEntries(
      'terminal',
      [{ id: 'terminal.something', title: 'Unrelated title' }],
      (e) => e.title,
      (e) => e.id
    )
    expect(ranked[0].score).toBeGreaterThan(0)
    expect(ranked[0].highlightIndices).toEqual([])
  })

  it('breaks score ties by shorter title, then id', () => {
    const ranked = rankPaletteEntries(
      'settings',
      [
        { id: 'settings.search', title: 'Search Settings' },
        { id: 'app.settings', title: 'Open Settings' }
      ],
      (e) => e.title,
      (e) => e.id
    )
    // Same subsequence score ("Settings"), shorter title wins.
    expect(ranked[0].entry.id).toBe('app.settings')
    expect(ranked[1].entry.id).toBe('settings.search')
  })
})

/**
 * Pinned ranking queries — these five pairs are the SF-1 acceptance fixture and are
 * appended to docs/superpowers/contexts/sf-1.md ("Pinned verify queries"). They run
 * against the production title sources, so the fixture entries mirror the exact
 * definition titles from src/shared/keybindings/definitions-core-*.ts.
 */
describe('pinned SF-1 verify queries', () => {
  type FixtureEntry = { id: string; title: string }

  const PRODUCTION_TITLES: FixtureEntry[] = [
    { id: 'worktree.quickOpen', title: 'Go to File' },
    { id: 'app.commandPalette', title: 'Command Palette' },
    { id: 'app.settings', title: 'Open Settings' },
    { id: 'app.forceReload', title: 'Force Reload' },
    { id: 'worktree.palette', title: 'Switch worktree' },
    { id: 'workspace.create', title: 'Create worktree' },
    { id: 'workspace.rename', title: 'Rename worktree' },
    { id: 'workspace.delete', title: 'Delete Workspace' },
    { id: 'voice.dictation', title: 'Dictation' },
    { id: 'view.tasks', title: 'Open Tasks' },
    { id: 'sidebar.left.toggle', title: 'Toggle Sidebar' },
    { id: 'sidebar.right.toggle', title: 'Toggle Right Sidebar' },
    { id: 'sidebar.explorer.toggle', title: 'Show Explorer' },
    { id: 'sidebar.search.toggle', title: 'Show Search' },
    { id: 'sidebar.sourceControl.toggle', title: 'Show Source Control' },
    { id: 'sidebar.checks.toggle', title: 'Show Checks' },
    { id: 'sidebar.ports.toggle', title: 'Show Ports' },
    { id: 'tab.newTerminal', title: 'New terminal tab' },
    { id: 'tab.newBrowser', title: 'New browser tab' },
    { id: 'tab.newMarkdown', title: 'New markdown tab' },
    { id: 'tab.close', title: 'Close active tab' },
    { id: 'tab.closeAll', title: 'Close all editor tabs' },
    { id: 'tab.reopenClosed', title: 'Reopen closed tab' },
    { id: 'tab.openQuickCommandsMenu', title: 'Toggle Quick Commands menu' },
    { id: 'editor.toggleWordWrap', title: 'Toggle Word Wrap' },
    { id: 'settings.search', title: 'Search Settings' },
    { id: 'terminal.clear', title: 'Clear active pane' },
    { id: 'terminal.splitRight', title: 'Split terminal right' },
    { id: 'cmd-j.add-quick-command', title: 'Add Quick Command' },
    { id: 'cmd-j.new-terminal-tab', title: 'New Terminal Tab' },
    { id: 'plugin:stablyai.orca-navigation-shortcuts/open-tasks', title: 'Open Tasks' },
    { id: 'plugin:stablyai.orca-navigation-shortcuts/toggle-search', title: 'Toggle Search' },
    {
      id: 'plugin:stablyai.orca-navigation-shortcuts/toggle-source-control',
      title: 'Toggle Source Control'
    }
  ]

  const runPin = (query: string, expectedId: string): void => {
    const ranked = rankPaletteEntries(
      query,
      PRODUCTION_TITLES,
      (e) => e.title,
      (e) => e.id
    )
    expect(ranked.length, `«${query}» should match at least one command`).toBeGreaterThan(0)
    expect(
      ranked[0].entry.id,
      `«${query}» top match — full ranking: ${ranked.map((r) => `${r.entry.id}:${r.score}`).join(', ')}`
    ).toBe(expectedId)
  }

  it('pin 1: "palette" → Command Palette', () => {
    runPin('palette', 'app.commandPalette')
  })

  it('pin 2: "reopen" → Reopen closed tab', () => {
    runPin('reopen', 'tab.reopenClosed')
  })

  it('pin 3: "add quick" → Add Quick Command (cmd-j)', () => {
    runPin('add quick', 'cmd-j.add-quick-command')
  })

  it('pin 4: "settings" → Open Settings', () => {
    runPin('settings', 'app.settings')
  })

  it('pin 5: "toggle source" → plugin navigation-shortcuts Toggle Source Control', () => {
    runPin('toggle source', 'plugin:stablyai.orca-navigation-shortcuts/toggle-source-control')
  })
})
