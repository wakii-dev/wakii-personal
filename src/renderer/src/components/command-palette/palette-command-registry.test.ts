import { describe, expect, it } from 'vitest'
import { KEYBINDING_DEFINITION_CORE_1 } from '../../../../shared/keybindings/definitions-core-1'
import { KEYBINDING_DEFINITION_CORE_2 } from '../../../../shared/keybindings/definitions-core-2'
import { KEYBINDING_DEFINITION_CORE_3 } from '../../../../shared/keybindings/definitions-core-3'
import { KEYBINDING_DEFINITION_CORE_4 } from '../../../../shared/keybindings/definitions-core-4'
import {
  buildCorePaletteCommands,
  buildCmdJPaletteCommands,
  buildPluginPaletteCommands,
  entrySatisfiesPreconditions,
  isPaletteVisibleDefinition,
  resolvePaletteCommandTitle
} from './palette-command-registry'

// The registry's plugin builder consumes the renderer's ActivePluginCommand shape; the
// fixture below is structural so the suite does not need the plugin host running.
type PluginCommandFixture = Parameters<typeof buildPluginPaletteCommands>[0][number]

const pluginCommand = (overrides: Partial<PluginCommandFixture> = {}): PluginCommandFixture => ({
  id: 'toggle-source-control',
  title: 'Toggle Source Control',
  context: 'global',
  handler: { type: 'built-in', action: 'sidebar.sourceControl.toggle' },
  keybindings: [],
  pluginKey: 'stablyai.orca-navigation-shortcuts',
  pluginName: 'Orca Navigation Shortcuts',
  ...overrides
})

const CORE_DEFINITIONS = [
  ...KEYBINDING_DEFINITION_CORE_1,
  ...KEYBINDING_DEFINITION_CORE_2,
  ...KEYBINDING_DEFINITION_CORE_3,
  ...KEYBINDING_DEFINITION_CORE_4
]

describe('buildCorePaletteCommands', () => {
  it('lists 100% of the actions defined in definitions-core-1..4', () => {
    const entries = buildCorePaletteCommands()
    const entryIds = new Set(entries.map((entry) => entry.id))
    for (const definition of CORE_DEFINITIONS) {
      expect(entryIds.has(definition.id), `missing palette entry for ${definition.id}`).toBe(true)
    }
  })

  it('uses the i18n key namespace, never the literal title (QĐ-12)', () => {
    for (const entry of buildCorePaletteCommands()) {
      expect(entry.titleKey).toBe(`commandPalette.core.${entry.id}`)
      expect(entry.titleKey).not.toBe(resolvePaletteCommandTitle(entry))
    }
  })

  it('carries the action id as the run payload for core entries', () => {
    const entries = buildCorePaletteCommands()
    for (const entry of entries) {
      expect(typeof entry.run).toBe('string')
    }
  })

  it('maps scopes to sensible categories', () => {
    const byId = new Map(buildCorePaletteCommands().map((entry) => [entry.id, entry]))
    expect(byId.get('terminal.clear')?.category).toBe('terminal')
    expect(byId.get('tab.newTerminal')?.category).toBe('terminal')
    expect(byId.get('tab.newBrowser')?.category).toBe('view')
    expect(byId.get('tab.newMarkdown')?.category).toBe('file')
    expect(byId.get('editor.save')?.category).toBe('edit')
    expect(byId.get('fileExplorer.copyPath')?.category).toBe('file')
    expect(byId.get('worktree.palette')?.category).toBe('git')
    expect(byId.get('workspace.create')?.category).toBe('git')
    expect(byId.get('sourceControl.sendReviewNotes')?.category).toBe('git')
    expect(byId.get('sidebar.left.toggle')?.category).toBe('view')
    expect(byId.get('browser.find')?.category).toBe('view')
    expect(byId.get('zoom.in')?.category).toBe('view')
  })
})

describe('isPaletteVisibleDefinition', () => {
  it('defaults to visible and hides only an explicit false', () => {
    const base = CORE_DEFINITIONS[0]
    expect(isPaletteVisibleDefinition(base)).toBe(true)
    expect(isPaletteVisibleDefinition({ ...base, paletteVisible: true })).toBe(true)
    expect(isPaletteVisibleDefinition({ ...base, paletteVisible: false })).toBe(false)
  })
})

describe('buildPluginPaletteCommands', () => {
  it('maps plugin commands to plugin-category entries with valid ids', () => {
    const [entry] = buildPluginPaletteCommands([pluginCommand()])
    expect(entry.id).toBe('plugin:stablyai.orca-navigation-shortcuts/toggle-source-control')
    expect(entry.category).toBe('plugin')
    expect(entry.source).toBe('plugin')
    expect(typeof entry.run).toBe('function')
  })

  it('gates worktree-scoped plugin commands behind hasActiveWorktree', () => {
    const [entry] = buildPluginPaletteCommands([pluginCommand({ context: 'worktree' })])
    expect(entry.when).toBe('hasActiveWorktree')
    expect(entrySatisfiesPreconditions(entry, { hasActiveWorktree: false })).toBe(false)
    expect(entrySatisfiesPreconditions(entry, { hasActiveWorktree: true })).toBe(true)
  })
})

describe('buildCmdJPaletteCommands', () => {
  it('surfaces every cmd-j quick action as a cmd-j source entry', () => {
    const entries = buildCmdJPaletteCommands()
    expect(entries.length).toBeGreaterThan(0)
    for (const entry of entries) {
      expect(entry.source).toBe('cmd-j')
      expect(entry.id.startsWith('cmd-j.')).toBe(true)
      expect(entry.titleKey.startsWith('commandPalette.cmdJ.')).toBe(true)
      expect(typeof entry.run).toBe('function')
      expect(['file', 'edit', 'view', 'git', 'terminal', 'plugin']).toContain(entry.category)
    }
  })

  it('maps the known actions to their categories', () => {
    const byId = new Map(buildCmdJPaletteCommands().map((entry) => [entry.id, entry]))
    expect(byId.get('cmd-j.new-terminal-tab')?.category).toBe('terminal')
    expect(byId.get('cmd-j.new-markdown-file')?.category).toBe('file')
    expect(byId.get('cmd-j.new-browser-tab')?.category).toBe('view')
    expect(byId.get('cmd-j.create-workspace')?.category).toBe('git')
    expect(byId.get('cmd-j.delete-workspace')?.category).toBe('git')
    expect(byId.get('cmd-j.add-quick-command')?.category).toBe('terminal')
  })
})

describe('registry shape invariants (QĐ-12 contract)', () => {
  it('entry ids are unique across the core and cmd-j sources', () => {
    const core = buildCorePaletteCommands()
    const cmdJ = buildCmdJPaletteCommands()
    const all = [...core, ...cmdJ]
    expect(new Set(all.map((entry) => entry.id)).size).toBe(all.length)
  })

  it('plugin entry ids stay unique within a plugin command list', () => {
    const entries = buildPluginPaletteCommands([pluginCommand()])
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length)
  })
})
