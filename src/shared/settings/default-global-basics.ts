import { DEFAULT_APP_ICON_ID } from '../app-lifecycle/identity/app-icon'
import { UI_LANGUAGE_SYSTEM } from '../i18n/ui-language'
import {
  DEFAULT_LEFT_SIDEBAR_TINT_COLOR,
  DEFAULT_LEFT_SIDEBAR_TINT_OPACITY
} from '../sidebar-list/appearance/left-sidebar-appearance'
import { getDefaultWorkspaceCleanupRules } from '../workspace-cleanup/workspace-cleanup-policy'

/** Workspace, theme and appearance defaults every fresh profile starts with. */
export const defaultGlobalBasics = {
  worktreeVisibilityDefaults: { external: 'hide' as const },
  workspaceCleanupPolicy: getDefaultWorkspaceCleanupRules(),
  nestWorkspaces: true,
  workspaceDirHistory: [] as never[],
  refreshLocalBaseRefOnWorktreeCreate: false,
  localBaseRefSuggestionDismissed: false,
  autoRenameBranchFromWork: true,
  autoRenameBranchFromWorkDefaultedOn: true,
  branchPrefix: 'git-username',
  branchPrefixCustom: '',
  jiraIssueKeyCasing: 'lowercase',
  theme: 'system' as const,
  pluginAppTheme: null,
  pluginAppThemeLight: null,
  pluginAppThemeDark: null,
  editorThemeLight: null,
  editorThemeDark: null,
  pluginIconTheme: null,
  leftSidebarAppearanceMode: 'default',
  leftSidebarTintColor: DEFAULT_LEFT_SIDEBAR_TINT_COLOR,
  leftSidebarTintOpacity: DEFAULT_LEFT_SIDEBAR_TINT_OPACITY,
  uiLanguage: UI_LANGUAGE_SYSTEM,
  uiLanguagePortugueseMigrationApplied: true,
  appIcon: DEFAULT_APP_ICON_ID
} as const
