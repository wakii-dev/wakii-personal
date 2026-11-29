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
      >
        <ChevronRight
          className={cn('size-3 shrink-0 transition-transform', !collapsed && 'rotate-90')}
        />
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
  )
}
