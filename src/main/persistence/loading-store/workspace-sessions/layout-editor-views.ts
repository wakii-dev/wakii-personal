// Keep editor views in memory through partition applies and tab moves; never serialize them.

import type { LayoutEditorView } from '../../../../shared/workspace-layout/editor-tabs/layout-editor-view'
import type { WorkspaceLayoutModel } from '../../../../shared/workspace-layout/workspace-layout-model'

export type PartitionEditorViews = Readonly<
  Record<string, Readonly<Record<string, LayoutEditorView>>>
>

export function editorViewsOfModel(model: WorkspaceLayoutModel): PartitionEditorViews {
  const views: Record<string, Record<string, LayoutEditorView>> = {}
  for (const [key, workspace] of Object.entries(model.workspaces)) {
    if (workspace.editorViews && Object.keys(workspace.editorViews).length > 0) {
      views[key] = workspace.editorViews
    }
  }
  return views
}
