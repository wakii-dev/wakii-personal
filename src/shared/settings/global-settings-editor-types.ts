/** File-editor and Markdown reading group of GlobalSettings: split out of global-settings-types.ts
 *  to keep that file under its line budget; the shape is unchanged and the parent still spreads it. */
export type GlobalSettingsEditorSettings = {
  editorAutoSave: boolean
  editorAutoSaveDelayMs: number
  editorMinimapEnabled: boolean
  /** Inline git blame after the cursor line; the status-bar item is separate. */
  editorInlineBlame: boolean
  editorMinimapEnabledDefaultedOnForAllUsers?: boolean
  /** Opt-in sticky scroll (scope header) in the file editor; diff views stay pinned off. */
  editorStickyScroll?: boolean
  /** GitLens-lite inline blame on the cursor line of the file editor; defaults on. */
  editorInlineBlameEnabled?: boolean
  /** GitLens-parity blame gutter for every line of the file editor; opt-in, defaults off. */
  editorFileBlameEnabled?: boolean
  /** VS Code editor.cursorSmoothCaretAnimation parity for the file editor; defaults 'on'. */
  editorCursorSmoothCaretAnimation?: 'on' | 'explicit' | 'off'
  /** VS Code editor.renderWhitespace parity for the file editor; defaults 'none' | 'boundary' | 'selection' | 'trailing' | 'all'. */
  editorRenderWhitespace?: 'none' | 'boundary' | 'selection' | 'trailing' | 'all'
  /** Breadcrumb path bar above the file editor; defaults on. */
  editorBreadcrumbsEnabled?: boolean
  /** Defaults on for profiles saved before file-editor wrapping became configurable. */
  editorWordWrap?: boolean
  /** Persisted opt-out for browser spellcheck noise in rich Markdown editing surfaces. */
  richMarkdownSpellcheckEnabled?: boolean
  /** View newly opened Markdown files start in (see markdown-default-view-mode.ts); absent = Rich. */
  markdownDefaultViewMode?: 'source' | 'rich'
  /** Whether local markdown review note controls and the review panel are shown. */
  markdownReviewToolsEnabled: boolean
}
