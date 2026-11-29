import React from 'react'
import { ChevronRight, CircleAlert, CircleSlash, Link, Loader2 } from 'lucide-react'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { cn } from '@/lib/class-names'
import { FileTypeIcon, FolderIcon } from '@/components/icons/FileTypeIcon'
import {
  encodeWorkspaceFilePaths,
  WORKSPACE_FILE_PATH_MIME,
  WORKSPACE_FILE_PATHS_MIME,
<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx
  writeWorkspaceFileDragSourceIfResolved,
  type WorkspaceFileDragSource
} from '@/lib/files/drop/workspace-file-drag'
import type { GitFileStatus } from '../../../../../../shared/git/status/git-status-types'
import { STATUS_LABELS } from '../../../../../../shared/git/status/git-status-labels'
import type { TreeNode } from '../tree/file-explorer-types'
import { useFileExplorerRowDrag } from '../mutations/useFileExplorerRowDrag'
import { useTranslate } from '@/i18n/use-translate'
import { CLOSE_ALL_CONTEXT_MENUS_EVENT } from '@/lib/overlay-interaction/close-all-context-menus'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import { createMultiSelectDragGhost } from '../mutations/file-explorer-multi-drag-image'
=======
  writeWorkspaceFileDragSourceIfResolved
} from '@/lib/workspace-file-drag'
import type { ExecutionHostId } from '../../../../shared/execution-host'
import type { GitFileStatus } from '../../../../shared/git-status-types'
import { STATUS_LABELS } from './status-display'
import { RENAME_HOTSPOT_ATTR } from './file-explorer-dir-toggle-timing'
import type { TreeNode } from './file-explorer-types'
import { getFileExplorerIconColor } from './file-explorer-icon-color'
import { useFileExplorerRowDrag } from './useFileExplorerRowDrag'
import { translate } from '@/i18n/i18n'
import { CLOSE_ALL_CONTEXT_MENUS_EVENT } from '@/components/tab-bar/SortableTab'
import type { RuntimeFileOperationArgs } from '@/runtime/runtime-file-client'
import { createMultiSelectDragGhost } from './file-explorer-multi-drag-image'
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/FileExplorerRow.tsx
import { FileExplorerRowContextMenu } from './file-explorer-row-context-menu'

export type FileExplorerRowProps = {
  node: TreeNode
  displayDepthOffset?: number
  isExpanded: boolean
  isLoading: boolean
  /** Distinguish failed reads from empty folders. */
  loadError?: string | null
  isSelected: boolean
  isFlashing: boolean
  selectedPaths: Set<string>
  nodeStatus: GitFileStatus | null
  statusColor: string | null
  isIgnored: boolean
  deleteShortcutLabel: string
  connectionId?: string | null
  sourceWorkspaceId?: string | null
  /** Resolved at dragstart so the virtualized list pays nothing per render. */
  resolveDragSourceOwner?: (
    paths: readonly string[]
  ) => Omit<WorkspaceFileDragSource, 'workspaceId'> | null
  runtimeDownloadContext?: RuntimeFileOperationArgs | null
  supportsFolderDownload?: boolean
  canOpenInWakiiBrowser: boolean
  canCollapseFolderSubtree: boolean
  targetDir: string
  targetDepth: number
  selectionSize: number
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void
  onDoubleClick: () => void
  onViewFile: () => void
  onContextMenuSelect: () => void
  onCopyPaths: (pathKind: 'absolute' | 'relative') => void
  onStartNew: (type: 'file' | 'folder', dir: string, depth: number) => void
  onStartRename: (node: TreeNode) => void
  onDuplicate: (node: TreeNode) => void
  onAddFolderAsProject: () => void
  canAddAsProject: boolean
  onOpenInTerminal: () => void
  onRequestDelete: () => void
  onCollapseFolderSubtree: () => void
  onFindInFolder: () => void
  onMoveDrop: (sourcePath: string, destDir: string) => void
  onDragTargetChange: (dir: string | null) => void
  onDragSourceChange: (path: string | null) => void
  onDragExpandDir: (dirPath: string) => void
  onNativeDragTargetChange: (dir: string | null) => void
  onNativeDragExpandDir: (dirPath: string) => void
}

/** Offsets visual indentation for a scoped tree without changing the node paths passed to file actions. */
export function FileExplorerRow({
  node,
  displayDepthOffset = 0,
  isExpanded,
  isLoading,
  loadError = null,
  isSelected,
  isFlashing,
  selectedPaths,
  nodeStatus,
  statusColor,
  isIgnored,
  deleteShortcutLabel,
  connectionId,
  sourceWorkspaceId,
  resolveDragSourceOwner,
  runtimeDownloadContext,
  supportsFolderDownload = false,
  canOpenInWakiiBrowser,
  canCollapseFolderSubtree,
  targetDir,
  targetDepth,
  selectionSize,
  onClick,
  onDoubleClick,
  onViewFile,
  onContextMenuSelect,
  onCopyPaths,
  onStartNew,
  onStartRename,
  onDuplicate,
  onAddFolderAsProject,
  canAddAsProject,
  onOpenInTerminal,
  onRequestDelete,
  onCollapseFolderSubtree,
  onFindInFolder,
  onMoveDrop,
  onDragTargetChange,
  onDragSourceChange,
  onDragExpandDir,
  onNativeDragTargetChange,
  onNativeDragExpandDir
}: FileExplorerRowProps): React.JSX.Element {
<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx
  const t = useTranslate()
  const showLoadError = node.isDirectory && isExpanded && !isLoading && loadError !== null
=======
  const FileIcon = getFileTypeIcon(node.relativePath || node.name)
  const iconColor = getFileExplorerIconColor(node.relativePath || node.name, node.isDirectory)
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/FileExplorerRow.tsx
  const rowDropDir = node.isDirectory ? node.path : targetDir
  const { setRowDragNode, handleDragOver, handleDragEnter, handleDragLeave, handleDrop } =
    useFileExplorerRowDrag({
      rowDropDir,
      isDirectory: node.isDirectory,
      nodePath: node.path,
      isExpanded,
      onDragTargetChange,
      onDragExpandDir,
      onNativeDragTargetChange,
      onNativeDragExpandDir,
      onMoveDrop
    })

  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (!open) {
          return
        }
        window.dispatchEvent(new Event(CLOSE_ALL_CONTEXT_MENUS_EVENT))
        onContextMenuSelect()
      }}
    >
      <ContextMenuTrigger asChild>
        <button
          data-file-explorer-row=""
          data-selected={isSelected ? 'true' : undefined}
          data-flashing={isFlashing ? 'true' : undefined}
          className={cn(
            'relative flex h-[22px] w-full items-center gap-1 rounded-sm px-2 text-left text-xs transition-colors',
            !isSelected && !isFlashing && 'hover:bg-accent hover:text-foreground',
            isSelected && 'text-accent-foreground'
          )}
          style={{ paddingLeft: `${(node.depth - displayDepthOffset) * 16 + 8}px` }}
          ref={setRowDragNode}
          // The OS-drop owner reads the target folder here at drop time.
          data-file-explorer-drop-dir={rowDropDir}
          // Let wheel capture rescue scrolling Chromium swallows over draggable rows (file-explorer-drag-scroll-marker).
          data-explorer-draggable="true"
          draggable
          onDragStart={(event) => {
            const paths =
              selectedPaths.has(node.path) && selectedPaths.size > 1
                ? [...selectedPaths]
                : [node.path]
            event.dataTransfer.setData(WORKSPACE_FILE_PATH_MIME, node.path)
            if (paths.length > 1) {
              event.dataTransfer.setData(WORKSPACE_FILE_PATHS_MIME, encodeWorkspaceFilePaths(paths))
            }
            const sourceOwner = resolveDragSourceOwner?.(paths)
            writeWorkspaceFileDragSourceIfResolved(
              event.dataTransfer,
              sourceWorkspaceId,
              sourceOwner?.executionHostId,
              sourceOwner?.runtimeEnvironmentId
            )
            event.dataTransfer.effectAllowed = 'copyMove'
            onDragSourceChange(node.path)

            if (paths.length > 1) {
              const btn = event.currentTarget
              const rowW = btn.getBoundingClientRect().width
              const ghost = createMultiSelectDragGhost(paths, rowW)

              document.body.appendChild(ghost)
              event.dataTransfer.setDragImage(ghost, 12, 12)
              setTimeout(() => document.body.removeChild(ghost), 0)
            }
          }}
          onDragEnd={() => onDragSourceChange(null)}
          onDragOver={handleDragOver}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={(e) => onClick(e)}
          onDoubleClick={onDoubleClick}
        >
          {Array.from({ length: node.depth }, (_, level) => (
            <span
              key={level}
              aria-hidden
              className="pointer-events-none absolute bottom-0 top-0 w-px"
              style={{
                left: `${level * 16 + 13.5}px`,
                background: 'color-mix(in srgb, var(--foreground) 12%, transparent)'
              }}
            />
          ))}
          {node.isDirectory ? (
            <>
              <ChevronRight
                className={cn(
                  'size-3 shrink-0 text-muted-foreground transition-transform',
                  isExpanded && 'rotate-90'
                )}
              />
              {isLoading ? (
<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx
                <Loader2 className="size-3 shrink-0 animate-spin text-muted-foreground" />
              ) : showLoadError ? (
                <CircleAlert className="size-3 shrink-0 text-destructive" />
              ) : (
                <FolderIcon
                  folderPath={node.name}
                  open={isExpanded}
                  className="size-3 shrink-0 text-muted-foreground"
=======
                <Loader2
                  className="size-3 shrink-0 animate-spin text-muted-foreground"
                  style={iconColor ? { color: iconColor } : undefined}
                />
              ) : isExpanded ? (
                <FolderOpen
                  className="size-3 shrink-0"
                  style={iconColor ? { color: iconColor } : undefined}
                />
              ) : (
                <Folder
                  className="size-3 shrink-0"
                  style={iconColor ? { color: iconColor } : undefined}
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/FileExplorerRow.tsx
                />
              )}
            </>
          ) : (
            <>
              <span className="size-3 shrink-0" />
              {node.isSymlink ? (
                <Link className="size-3 shrink-0 text-muted-foreground" />
              ) : (
<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx
                React.createElement(FileTypeIcon, {
                  filePath: node.relativePath || node.name,
                  className: 'size-3 shrink-0 text-muted-foreground'
=======
                React.createElement(FileIcon, {
                  className: 'size-3 shrink-0',
                  style: iconColor ? { color: iconColor } : undefined
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/FileExplorerRow.tsx
                })
              )}
            </>
          )}
          <span
            className={cn(
              'truncate',
              isSelected && !nodeStatus && !isIgnored && 'text-accent-foreground',
              // Reserve space for italic overhang so truncation does not clip the final letter.
              isIgnored && 'italic pr-0.5'
            )}
            style={
              nodeStatus
                ? { color: statusColor ?? undefined }
                : isIgnored
                  ? { color: 'var(--git-decoration-ignored)' }
                  : undefined
            }
          >
            {node.name}
          </span>
          {showLoadError ? (
            <span className="w-0 flex-1 truncate text-destructive" title={loadError}>
              {loadError}
            </span>
          ) : null}
          {nodeStatus ? (
            <span
              className="ml-auto shrink-0 text-[10px] font-semibold tracking-wide mr-2"
              style={{ color: statusColor ?? undefined }}
            >
              {STATUS_LABELS[nodeStatus]}
            </span>
          ) : isIgnored ? (
            <CircleSlash
              aria-label={t(
                'auto.components.right.sidebar.FileExplorerRow.e26010014a',
                'Ignored by .gitignore'
              )}
              className="ml-auto size-3 shrink-0 mr-2"
              style={{ color: 'var(--git-decoration-ignored)' }}
            />
          ) : null}
        </button>
      </ContextMenuTrigger>
      <FileExplorerRowContextMenu
        node={node}
        isExpanded={isExpanded}
        deleteShortcutLabel={deleteShortcutLabel}
        connectionId={connectionId}
        runtimeDownloadContext={runtimeDownloadContext}
        supportsFolderDownload={supportsFolderDownload}
        canOpenInWakiiBrowser={canOpenInWakiiBrowser}
        canCollapseFolderSubtree={canCollapseFolderSubtree}
        targetDir={targetDir}
        targetDepth={targetDepth}
        selectionSize={selectionSize}
        onViewFile={onViewFile}
        onCopyPaths={onCopyPaths}
        onStartNew={onStartNew}
        onStartRename={onStartRename}
        onDuplicate={onDuplicate}
        onAddFolderAsProject={onAddFolderAsProject}
        canAddAsProject={canAddAsProject}
        onOpenInTerminal={onOpenInTerminal}
        onRequestDelete={onRequestDelete}
        onCollapseFolderSubtree={onCollapseFolderSubtree}
        onFindInFolder={onFindInFolder}
      />
    </ContextMenu>
  )
}
