import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Command as CommandPrimitive } from 'cmdk'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { Compass, FileText, GitBranch, PanelLeft, Pencil, SquareTerminal } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { usePluginCommands } from '@/store/plugins/catalog/plugin-contribution-catalog'
import {
  buildCmdJPaletteCommands,
  buildCorePaletteCommands,
  buildPluginPaletteCommands,
  entrySatisfiesPreconditions,
  executePaletteCommand,
  resolvePaletteCommandDescription,
  resolvePaletteCommandShortcutLabel,
  resolvePaletteCommandTitle,
  type PaletteCommandCategory,
  type PaletteCommandEntry
} from './palette-command-registry'
import { buildExplorerPaletteCommands } from '@/components/right-sidebar/explorer-palette-commands'
import { rankPaletteEntries, type RankedPaletteEntry } from './palette-fuzzy-rank'
import { useModalReturnFocus } from '@/lib/pane-manager/pane-focus/useModalReturnFocus'
import { translate } from '@/i18n/i18n'
import { formatOptionalPrimaryShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import type { KeybindingOverrides } from '../../../../shared/keybindings/types'

const COMMAND_PALETTE_CLOSE_LINGER_MS = 300

const CATEGORY_ICONS: Readonly<Record<PaletteCommandCategory, LucideIcon>> = {
  file: FileText,
  edit: Pencil,
  view: PanelLeft,
  git: GitBranch,
  terminal: SquareTerminal,
  plugin: Compass
}

export default function CommandPalette(): React.JSX.Element | null {
  const visible = useAppStore((s) => s.activeModal === 'command-palette')
  const [lingering, setLingering] = useState(visible)
  useEffect(() => {
    if (visible) {
      setLingering(true)
      return
    }
    // Why: keep the exit animation mounted before releasing, mirroring QuickOpen.
    const timer = window.setTimeout(() => setLingering(false), COMMAND_PALETTE_CLOSE_LINGER_MS)
    return () => window.clearTimeout(timer)
  }, [visible])

  if (!visible && !lingering) {
    return null
  }
  return <CommandPaletteContent visible={visible} />
}

function CommandPaletteContent({ visible }: { visible: boolean }): React.JSX.Element {
  const closeModal = useAppStore((s) => s.closeModal)
  const recordCommandPaletteRun = useAppStore((s) => s.recordCommandPaletteRun)
  const recentIds = useAppStore((s) => s.commandPaletteRecentIds)
  const keybindingOverrides = useAppStore((s) => s.keybindings)
  const pluginCommands = usePluginCommands()
  const hasActiveWorktree = useAppStore((s) => s.activeWorktreeId !== null)

  const [query, setQuery] = useState('')

  // Why: Radix suppresses the dialog's focus restore, so dismissing via Esc would leave the app unfocused.
  const { captureReturnFocus, skipReturnFocus } = useModalReturnFocus(visible)

  // Why: reset input only on open — unrelated store updates must not wipe a query mid-typing.
  const [previousVisible, setPreviousVisible] = useState(visible)
  if (visible !== previousVisible) {
    setPreviousVisible(visible)
    if (visible && query !== '') {
      setQuery('')
    }
  }

  const entries = useMemo<PaletteCommandEntry[]>(
    () => [
      ...buildCorePaletteCommands(),
      ...buildPluginPaletteCommands(pluginCommands),
      ...buildCmdJPaletteCommands(),
      ...buildExplorerPaletteCommands()
    ],
    [pluginCommands]
  )

  const availableEntries = useMemo(
    () => entries.filter((entry) => entrySatisfiesPreconditions(entry, { hasActiveWorktree })),
    [entries, hasActiveWorktree]
  )

  const { rows, recentCount } = useMemo<{
    rows: RankedPaletteEntry<PaletteCommandEntry>[]
    recentCount: number
  }>(() => {
    const trimmed = query.trim()
    if (trimmed !== '') {
      return {
        rows: rankPaletteEntries(
          trimmed,
          availableEntries,
          (entry) => resolvePaletteCommandTitle(entry),
          (entry) => entry.id
        ),
        recentCount: 0
      }
    }
    const byId = new Map(availableEntries.map((entry) => [entry.id, entry]))
    const recentRows: RankedPaletteEntry<PaletteCommandEntry>[] = []
    for (const id of recentIds) {
      const entry = byId.get(id)
      if (entry) {
        recentRows.push({ entry, score: 0, highlightIndices: [] })
      }
    }
    const recentIdSet = new Set(recentIds)
    const restRows = availableEntries
      .filter((entry) => !recentIdSet.has(entry.id))
      .map((entry) => ({ entry, score: 0, highlightIndices: [] }))
    return { rows: [...recentRows, ...restRows], recentCount: recentRows.length }
  }, [availableEntries, query, recentIds])

  const handleRun = useCallback(
    (entry: PaletteCommandEntry) => {
      if (!executePaletteCommand(entry)) {
        toast.error(translate('commandPalette.unavailable', 'That command is not available here.'))
        return
      }
      recordCommandPaletteRun(entry.id)
      // Why: the command owns whatever focus it needs next; don't restore to the pre-palette surface.
      skipReturnFocus()
      // Why: a modal-opening entry (⌘J palette, composer, …) claims the slot synchronously — close only while the palette still owns it.
      if (useAppStore.getState().activeModal === 'command-palette') {
        closeModal()
      }
    },
    [closeModal, recordCommandPaletteRun, skipReturnFocus]
  )

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        closeModal()
      }
    },
    [closeModal]
  )

  const handleCloseAutoFocus = useCallback((e: Event) => {
    e.preventDefault()
  }, [])

  const handleOpenAutoFocus = useCallback(() => {
    captureReturnFocus()
  }, [captureReturnFocus])

  const quickOpenHint = formatOptionalPrimaryShortcutLabel(
    'worktree.quickOpen',
    keybindingOverrides
  )
  const jumpPaletteHint = formatOptionalPrimaryShortcutLabel(
    'worktree.palette',
    keybindingOverrides
  )
  const showRecentHeader = query.trim() === '' && recentCount > 0

  return (
    <DialogPrimitive.Root open={visible} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed top-[15%] left-[50%] z-50 w-[600px] max-w-[90vw] translate-x-[-50%] rounded-sm border border-border bg-card text-foreground shadow-floating outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          onOpenAutoFocus={handleOpenAutoFocus}
          onCloseAutoFocus={handleCloseAutoFocus}
        >
          <DialogPrimitive.Title className="sr-only">
            {translate('commandPalette.ariaLabel', 'Command Palette')}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {translate('commandPalette.ariaDescription', 'Search for a command to run')}
          </DialogPrimitive.Description>
          <CommandPrimitive
            shouldFilter={false}
            className="flex w-full flex-col overflow-hidden rounded-sm bg-card text-card-foreground"
          >
            <div
              className="flex items-center border-b border-border px-[14px] py-[7px]"
              data-slot="command-palette-input-row"
            >
              <span
                className="mr-1.5 select-none text-[13px] text-muted-foreground"
                aria-hidden="true"
              >
                &gt;
              </span>
              <CommandPrimitive.Input
                value={query}
                onValueChange={setQuery}
                placeholder={translate('commandPalette.placeholder', 'Type a command to run…')}
                className="h-auto flex-1 bg-transparent py-0 text-[13px] outline-none placeholder:text-muted-foreground"
              />
            </div>
            <PaletteList>
              {showRecentHeader ? (
                <div className="px-[14px] pb-[3px] pt-2 text-xs italic text-muted-foreground">
                  {translate('commandPalette.recentHeader', 'Recent')}
                </div>
              ) : null}
              {rows.map((row, index) => (
                <PaletteRow
                  key={row.entry.id}
                  row={row}
                  onRun={handleRun}
                  overrides={keybindingOverrides}
                  isLastRecent={showRecentHeader && index === recentCount - 1}
                />
              ))}
              <CommandPrimitive.Empty className="px-4 py-7 text-center text-[13px] text-muted-foreground">
                {translate('commandPalette.empty', 'No commands match "{{value0}}"', {
                  value0: query.trim()
                })}
                <div className="mt-2 flex items-center justify-center gap-2 text-xs opacity-80">
                  {quickOpenHint ? (
                    <>
                      <span className="font-mono">{quickOpenHint}</span>
                      <span>{translate('commandPalette.emptyHintFile', 'go to file')}</span>
                    </>
                  ) : null}
                  <span className="opacity-50">·</span>
                  {jumpPaletteHint ? (
                    <>
                      <span className="font-mono">{jumpPaletteHint}</span>
                      <span>
                        {translate('commandPalette.emptyHintPalette', 'worktree palette')}
                      </span>
                    </>
                  ) : null}
                </div>
              </CommandPrimitive.Empty>
            </PaletteList>
            <div className="flex items-center gap-1.5 border-t border-border px-[14px] py-2 text-[11px] text-muted-foreground">
              <span className="font-mono">↑↓</span>
              <span>{translate('commandPalette.footerNavigate', 'navigate')}</span>
              <span className="opacity-50">·</span>
              <span className="font-mono">↵</span>
              <span>{translate('commandPalette.footerRun', 'run')}</span>
              <span className="opacity-50">·</span>
              <span className="font-mono">esc</span>
              <span>{translate('commandPalette.footerClose', 'close')}</span>
              <span className="sr-only" aria-live="polite">
                {translate('commandPalette.resultCount', '{{value0}} commands', {
                  value0: rows.length
                })}
              </span>
            </div>
          </CommandPrimitive>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/**
 * Why: Radix Dialog's react-remove scroll cancels wheel events for portaled content, so
 * the list needs a non-passive wheel listener of its own to scroll while the modal is up.
 */
function PaletteList({ children }: { children: React.ReactNode }): React.JSX.Element {
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = listRef.current
    if (!el) {
      return
    }
    const onWheel = (e: WheelEvent): void => {
      if (el.scrollHeight <= el.clientHeight) {
        return
      }
      e.preventDefault()
      el.scrollTop += e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  return (
    <CommandPrimitive.List
      ref={listRef}
      className="max-h-[420px] overflow-x-hidden overflow-y-auto py-1 scrollbar-sleek"
    >
      {children}
    </CommandPrimitive.List>
  )
}

function PaletteRow({
  row,
  onRun,
  overrides,
  isLastRecent
}: {
  row: RankedPaletteEntry<PaletteCommandEntry>
  onRun: (entry: PaletteCommandEntry) => void
  overrides: KeybindingOverrides | undefined
  isLastRecent: boolean
}): React.JSX.Element {
  const { entry } = row
  const Icon = CATEGORY_ICONS[entry.category]
  const title = resolvePaletteCommandTitle(entry)
  const description = resolvePaletteCommandDescription(entry)
  const shortcut = resolvePaletteCommandShortcutLabel(entry, overrides)
  return (
    <CommandPrimitive.Item
      value={entry.id}
      onSelect={() => onRun(entry)}
      className={`flex cursor-default select-none items-center gap-2 px-[14px] py-[5px] text-[13px] outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&[data-selected=true]_svg]:text-accent-foreground ${
        isLastRecent ? 'mb-1 border-b border-border pb-2' : ''
      }`}
    >
      <Icon className="size-[15px] shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 truncate">
        <HighlightedTitle title={title} highlightIndices={row.highlightIndices} />
      </span>
      {description ? (
        <span className="min-w-0 truncate text-xs text-muted-foreground">— {description}</span>
      ) : null}
      {shortcut ? (
        <span className="ml-auto shrink-0 pl-3 font-mono text-[11px] text-muted-foreground">
          {shortcut}
        </span>
      ) : null}
    </CommandPrimitive.Item>
  )
}

function HighlightedTitle({
  title,
  highlightIndices
}: {
  title: string
  highlightIndices: number[]
}): React.JSX.Element {
  if (highlightIndices.length === 0) {
    return <>{title}</>
  }
  const matchSet = new Set(highlightIndices)
  const segments: React.JSX.Element[] = []
  let current: string[] = []
  let currentIsMatch: boolean | null = null
  const flush = (): void => {
    if (current.length === 0) {
      return
    }
    segments.push(
      currentIsMatch ? (
        <span key={`m-${segments.length}`} className="text-[var(--markdown-search-match)]">
          {current.join('')}
        </span>
      ) : (
        <span key={`p-${segments.length}`}>{current.join('')}</span>
      )
    )
    current = []
  }
  for (let i = 0; i < title.length; i += 1) {
    const isMatch = matchSet.has(i)
    if (isMatch !== currentIsMatch) {
      flush()
      currentIsMatch = isMatch
    }
    current.push(title[i])
  }
  flush()
  return <>{segments}</>
}
