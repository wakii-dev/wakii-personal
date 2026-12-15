import { toast } from 'sonner'
import type {
  KeybindingActionId,
  KeybindingDefinition,
  KeybindingOverrides
} from '../../../../shared/keybindings/types'
import { KEYBINDING_DEFINITIONS } from '../../../../shared/keybindings/definitions'
import { formatKeybindingList } from '../../../../shared/keybindings/formatting'
import { translate } from '@/i18n/i18n'
import { dispatchAppCommand } from '@/lib/app-commands/app-command-dispatch'
import { pluginCommandKeybindingDefinition } from '@/lib/plugins/commands/plugin-command-keybindings'
import { pluginCommandKeybindingActionId } from '../../../../shared/plugins/contributions/plugin-command-actions'
import { getEffectiveKeybindingsForDefinition } from '../../../../shared/keybindings/effective'
import { executePluginCommand } from '@/lib/plugins/commands/plugin-command-execution'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { formatOptionalPrimaryShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { openNewWorkspaceFromShortcut } from '@/hooks/app-commands/new-workspace-command'
import { runWorktreeDelete } from '@/components/sidebar/workspace-actions/deletion/delete-worktree-flow'
import { openWorkspaceBrowserTab } from '@/lib/browser/workspace/workspace-browser-tab-open'
import { openHtmlFilePreview } from '@/lib/browser/documents/open-html-file-preview'
import type { LocalFileUrl } from '../../../../shared/file-links/html-file-url'
import { findGroupAndWorktree } from '@/store/slices/tabs/tab-group-state'
import {
  buildCmdJQuickActionContext,
  getUnavailableQuickActionMessage
} from '@/components/cmd-j/quick-action-context'
import { getCmdJQuickActions } from '@/components/cmd-j/quick-actions'
import { useAppStore } from '@/store'
import type { ActivePluginCommand } from '@/store/plugins/catalog/plugin-contribution-catalog'

/**
 * QĐ-12 contract — SF-1 owns this shape; SF-2/3/4 register new commands against it.
 * `id` is dot-namespaced, `titleKey` is an i18n key (never a literal), `run` is either a
 * `KeybindingActionId` routed through `dispatchAppCommand` or a self-contained closure.
 * SF-1 adds the optional `descriptionKey` (rendered after the title per design B).
 */
export type PaletteCommandCategory = 'file' | 'edit' | 'view' | 'git' | 'terminal' | 'plugin'
export type PaletteCommandSource = 'core' | 'plugin' | 'cmd-j'
export type PreconditionId = 'hasActiveWorktree'

export type PaletteCommandEntry = {
  id: string
  titleKey: string
  category: PaletteCommandCategory
  when?: PreconditionId
  run: KeybindingActionId | (() => void)
  source: PaletteCommandSource
  descriptionKey?: string
}

export type PreconditionState = { hasActiveWorktree: boolean }

export function entrySatisfiesPreconditions(
  entry: PaletteCommandEntry,
  state: PreconditionState
): boolean {
  if (entry.when === 'hasActiveWorktree') {
    return state.hasActiveWorktree
  }
  return true
}

/** Why: translate() needs an English fallback per key; the registry remembers the source title it built the entry from. */
const TITLE_FALLBACKS = new Map<string, string>()
const DESCRIPTION_FALLBACKS = new Map<string, string>()
const SHORTCUT_LABELS = new Map<
  string,
  (overrides: KeybindingOverrides | undefined) => string | null
>()

/** Primary binding label for the row's right side (platform glyphs), or null when unbound. */
export function resolvePaletteCommandShortcutLabel(
  entry: PaletteCommandEntry,
  overrides: KeybindingOverrides | undefined
): string | null {
  return SHORTCUT_LABELS.get(entry.id)?.(overrides) ?? null
}

export function resolvePaletteCommandTitle(entry: PaletteCommandEntry): string {
  return translate(entry.titleKey, TITLE_FALLBACKS.get(entry.id) ?? entry.titleKey)
}

export function resolvePaletteCommandDescription(entry: PaletteCommandEntry): string {
  if (!entry.descriptionKey) {
    return ''
  }
  return translate(entry.descriptionKey, DESCRIPTION_FALLBACKS.get(entry.id) ?? '')
}

/**
 * Palette-visibility flag on keybinding definitions: absent/true lists the action in the
 * ⌘⇧P palette; an explicit false hides it. Default-visible so new core actions surface
 * in the palette without extra wiring.
 */
export function isPaletteVisibleDefinition(definition: KeybindingDefinition): boolean {
  return definition.paletteVisible !== false
}

const CATEGORY_BY_PREFIX: readonly (readonly [string, PaletteCommandCategory])[] = [
  ['terminal.', 'terminal'],
  ['tab.newTerminal', 'terminal'],
  ['tab.newAgent', 'terminal'],
  ['tab.newMarkdown', 'file'],
  ['tab.openMarkdown', 'file'],
  ['tab.', 'view'],
  ['editor.', 'edit'],
  ['fileExplorer.', 'file'],
  ['sourceControl.', 'git'],
  ['worktree.', 'git'],
  ['workspace.', 'git'],
  ['sidebar.', 'view'],
  ['browser.', 'view'],
  ['zoom.', 'view'],
  ['settings.', 'view'],
  ['view.', 'view'],
  ['dashboard.', 'view'],
  ['voice.', 'view'],
  ['app.', 'view'],
  ['floatingTerminal.', 'terminal'],
  ['floatingWorkspace.', 'view']
]

function categorizeCoreDefinition(definition: KeybindingDefinition): PaletteCommandCategory {
  for (const [prefix, category] of CATEGORY_BY_PREFIX) {
    if (definition.id.startsWith(prefix)) {
      return category
    }
  }
  return 'view'
}

export function buildCorePaletteCommands(): PaletteCommandEntry[] {
  return KEYBINDING_DEFINITIONS.filter(isPaletteVisibleDefinition).map((definition) => {
    TITLE_FALLBACKS.set(definition.id, definition.title)
    SHORTCUT_LABELS.set(definition.id, (overrides) =>
      formatOptionalPrimaryShortcutLabel(definition.id, overrides)
    )
    return {
      id: definition.id,
      titleKey: `commandPalette.core.${definition.id}`,
      category: categorizeCoreDefinition(definition),
      run: definition.id,
      source: 'core'
    } satisfies PaletteCommandEntry
  })
}

export function buildPluginPaletteCommands(
  commands: readonly ActivePluginCommand[]
): PaletteCommandEntry[] {
  return commands.map((command) => {
    const id = pluginCommandKeybindingActionId(command.pluginKey, command.id)
    TITLE_FALLBACKS.set(id, command.title)
    SHORTCUT_LABELS.set(id, (overrides) => {
      const platform = getShortcutPlatform()
      const [binding] = getEffectiveKeybindingsForDefinition(
        pluginCommandKeybindingDefinition(command),
        platform,
        overrides
      )
      return binding ? formatKeybindingList([binding], platform) : null
    })
    return {
      id,
      titleKey: `commandPalette.plugin.${command.pluginKey}.${command.id}`,
      category: 'plugin',
      when: command.context === 'worktree' ? 'hasActiveWorktree' : undefined,
      run: () => {
        void executePluginCommand(command, 'plugin-palette').catch(() => {
          toast.error(
            translate('commandPalette.pluginCommandFailed', 'Could not run the plugin command.')
          )
        })
      },
      source: 'plugin'
    } satisfies PaletteCommandEntry
  })
}

const CMD_J_CATEGORY_BY_ID: Readonly<Record<string, PaletteCommandCategory>> = {
  'new-browser-tab': 'view',
  'new-markdown-file': 'file',
  'new-terminal-tab': 'terminal',
  'split-chat-right': 'view',
  'split-chat-down': 'view',
  'create-workspace': 'git',
  'delete-workspace': 'git',
  'add-quick-command': 'terminal'
}

export function buildCmdJPaletteCommands(): PaletteCommandEntry[] {
  return getCmdJQuickActions().map((action) => {
    const id = `cmd-j.${action.id}`
    TITLE_FALLBACKS.set(id, action.title)
    DESCRIPTION_FALLBACKS.set(id, action.description)
    return {
      id,
      titleKey: `commandPalette.cmdJ.${action.id}`,
      category: CMD_J_CATEGORY_BY_ID[action.id] ?? 'view',
      run: () => {
        void action
          .run(buildCmdJQuickActionContext({ state: useAppStore.getState(), ...cmdJRunners() }))
          .then((result) => {
            if (result.status === 'unavailable') {
              toast.error(getUnavailableQuickActionMessage(action.title, result.reason))
            }
          })
      },
      source: 'cmd-j',
      descriptionKey: `commandPalette.cmdJ.${action.id}.description`
    } satisfies PaletteCommandEntry
  })
}

function cmdJRunners() {
  return {
    activeGroupSnapshot: null,
    openNewBrowserTab: (groupId: string) =>
      useAppStore.getState().openNewBrowserTabInActiveWorkspace(groupId),
    openBrowserUrl: async (groupId: string, target: string | LocalFileUrl) => {
      const state = useAppStore.getState()
      const workspaceId =
        findGroupAndWorktree(state.groupsByWorktree, groupId)?.worktreeId ?? state.activeWorktreeId
      if (!workspaceId) {
        return
      }
      if (typeof target !== 'string') {
        openHtmlFilePreview({
          filePath: target.filePath,
          ...(target.hash ? { hash: target.hash } : {}),
          worktreeId: workspaceId,
          targetGroupId: groupId
        })
        return
      }
      await openWorkspaceBrowserTab({
        workspaceId,
        targetGroupId: groupId,
        url: target,
        intent: { kind: 'url' }
      })
    },
    openNewMarkdownFile: (groupId: string) =>
      useAppStore.getState().openNewMarkdownInActiveWorkspace(groupId),
    openNewTerminalTab: (groupId: string) =>
      useAppStore.getState().openNewTerminalTabInActiveWorkspace(groupId),
    openCreateWorkspace: () => openNewWorkspaceFromShortcut(useAppStore.getState()),
    deleteActiveWorkspace: () => {
      // Why: mirrors the ⌘J palette's delete entry; availability itself is checked by the action's own isAvailable gate.
      const { activeView, activeWorktreeId, activeWorkspaceExecutionHostId } =
        useAppStore.getState()
      if (activeView !== 'terminal' || !activeWorktreeId) {
        return
      }
      void runWorktreeDelete(
        activeWorktreeId,
        activeWorkspaceExecutionHostId ? { expectedHostId: activeWorkspaceExecutionHostId } : {}
      )
    },
    openAddQuickCommand: () => {
      const store = useAppStore.getState()
      store.openSettingsTarget({
        pane: 'quick-commands',
        repoId: null,
        intent: 'add-quick-command'
      })
      store.openSettingsPage()
    }
  }
}

/** Routes a palette entry's run through the unified dispatcher. Returns false when the action has no handler in this context. */
export function executePaletteCommand(entry: PaletteCommandEntry): boolean {
  if (typeof entry.run === 'string') {
    return dispatchAppCommand(entry.run, 'palette')
  }
  entry.run()
  return true
}

/**
 * QĐ-12 consumers (SF-2/3/4) with closure `run`s register their English title
 * fallbacks here so the palette renders text before locale catalogs catch up.
 */
export function registerPaletteCommandTextFallbacks(
  fallbacks: ReadonlyMap<string, { title: string; description?: string }>
): void {
  for (const [id, text] of fallbacks) {
    TITLE_FALLBACKS.set(id, text.title)
    if (text.description) {
      DESCRIPTION_FALLBACKS.set(id, text.description)
    }
  }
}
