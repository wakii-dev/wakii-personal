<<<<<<< HEAD
import React from 'react'
import { ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'
import type { OpenEditorsEntry } from './file-explorer-open-editors'

type FileExplorerOpenEditorsProps = {
  entries: OpenEditorsEntry[]
  collapsed: boolean
  onToggleCollapsed: () => void
  onActivate: (fileId: string) => void
  onClose: (fileId: string) => void
}

/** Sticky "Open Editors" section pinned above the explorer tree; the tree scrolls underneath. */
export function FileExplorerOpenEditors({
  entries,
  collapsed,
  onToggleCollapsed,
  onActivate,
  onClose
}: FileExplorerOpenEditorsProps): React.JSX.Element | null {
  if (entries.length === 0) {
    return null
  }

  return (
    <div className="shrink-0 border-b border-border">
      <button
        type="button"
        data-testid="open-editors-header"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        className="flex w-full items-center gap-1 px-2 py-1 text-left text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
=======
import React, { useMemo, useState } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { useAppStore } from '@/store'
import { cn } from '@/lib/utils'
import { basename, dirname } from '@/lib/path'
import { translate } from '@/i18n/i18n'
import type { OpenFile } from '@/store/slices/editor'

type FileExplorerOpenEditorsProps = {
  /** Tabs of the visible worktree, in tab order. */
  openFiles: OpenFile[]
  activeFileId: string | null
  hidden: boolean
}

/**
 * VSCode-parity "Open Editors" section: collapsible list above the tree of the
 * current worktree's open tabs. Click focuses the tab, the dirty dot turns into
 * a close button on hover, and middle-click closes.
 */
export function FileExplorerOpenEditors({
  openFiles,
  activeFileId,
  hidden
}: FileExplorerOpenEditorsProps): React.JSX.Element {
  const setActiveFile = useAppStore((s) => s.setActiveFile)
  const closeFile = useAppStore((s) => s.closeFile)
  const [collapsed, setCollapsed] = useState(false)

  const rows = useMemo(
    () =>
      openFiles.map((file) => ({
        file,
        name: basename(file.relativePath || file.filePath),
        directory: dirname(file.relativePath || file.filePath)
      })),
    [openFiles]
  )

  return (
    <section
      data-orca-open-editors
      className={cn(
        'shrink-0 border-b border-border bg-editor-surface',
        hidden && 'pointer-events-none invisible'
      )}
      aria-label={translate('fileExplorerPanel.openEditors.label', 'Open Editors')}
    >
      <button
        type="button"
        className="flex h-[22px] w-full items-center gap-1 px-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((current) => !current)}
>>>>>>> sf-2-explorer-vscode
      >
        <ChevronRight
          className={cn('size-3 shrink-0 transition-transform', !collapsed && 'rotate-90')}
        />
<<<<<<< HEAD
        <span className="truncate">
          {translate(
            'auto.components.right.sidebar.FileExplorerOpenEditors.7b21c3f4a9',
            'Open Editors'
          )}
        </span>
        <span className="ml-auto text-[10px] tabular-nums">{entries.length}</span>
      </button>
      {!collapsed ? (
        <div className="pb-1">
          {entries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-testid="open-editors-row"
              data-active={entry.isActive ? 'true' : undefined}
              onClick={() => onActivate(entry.id)}
              className={cn(
                'group flex h-6 w-full items-center gap-1.5 px-2 text-left text-xs',
                entry.isActive
                  ? 'bg-accent/60 text-accent-foreground'
                  : 'text-foreground hover:bg-accent'
              )}
              title={entry.relativeDir ? `${entry.relativeDir}/${entry.fileName}` : entry.fileName}
            >
              {/* Why span: nested <button> inside the row button is invalid HTML and browsers
                  will reparse it, breaking the row layout. */}
              <span
                role="button"
                tabIndex={0}
                data-testid="open-editors-close"
                aria-label={translate(
                  'auto.components.right.sidebar.FileExplorerOpenEditors.5e8b4c2d17',
                  'Close editor'
                )}
                onClick={(event) => {
                  event.stopPropagation()
                  onClose(entry.id)
                }}
                className="flex size-3 shrink-0 items-center justify-center"
              >
                {entry.isDirty ? (
                  <>
                    <span
                      aria-label={translate(
                        'auto.components.right.sidebar.FileExplorerOpenEditors.d3f9a2c1e8',
                        'Unsaved changes'
                      )}
                      className="size-2 rounded-full bg-foreground/70 group-hover:hidden"
                    />
                    <X className="hidden size-3 text-muted-foreground hover:text-foreground group-hover:block" />
                  </>
                ) : (
                  <X className="size-3 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100" />
                )}
              </span>
              <span
                className={cn(
                  'min-w-0 truncate',
                  entry.isPreview && 'italic',
                  entry.externalMutation === 'deleted' && 'line-through opacity-70'
                )}
              >
                {entry.fileName}
              </span>
              {entry.relativeDir ? (
                <span className="min-w-0 truncate text-[10px] text-muted-foreground">
                  {entry.relativeDir}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
=======
        {translate('fileExplorerPanel.openEditors.label', 'Open Editors')}
      </button>
      {!collapsed && (
        <div role="list">
          {rows.map(({ file, name, directory }) => {
            const isActive = file.id === activeFileId
            return (
              <button
                key={file.id}
                type="button"
                role="listitem"
                data-orca-open-editor-row=""
                data-active={isActive ? 'true' : undefined}
                className={cn(
                  'group/open-editor flex h-[22px] w-full items-center gap-1.5 px-2 text-left text-xs',
                  !isActive && 'hover:bg-accent hover:text-foreground',
                  isActive && 'text-accent-foreground'
                )}
                onClick={() => setActiveFile(file.id)}
                onAuxClick={(event) => {
                  if (event.button === 1) {
                    event.preventDefault()
                    closeFile(file.id)
                  }
                }}
              >
                <span className="relative flex size-3 shrink-0 items-center justify-center">
                  {file.isDirty ? (
                    <>
                      <span className="size-2 rounded-full bg-foreground group-hover/open-editor:hidden" />
                      <X className="hidden size-3 group-hover/open-editor:block" />
                    </>
                  ) : (
                    <X className="hidden size-3 group-hover/open-editor:block" />
                  )}
                </span>
                <span className="min-w-0 truncate">{name}</span>
                {directory ? (
                  <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                    {directory}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      )}
    </section>
>>>>>>> sf-2-explorer-vscode
  )
}
