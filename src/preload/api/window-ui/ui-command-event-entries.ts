import type { WakiiFileOpenPayload } from '../../../shared/wakii-file-open-payload'
import type { JiraQuickFilterState } from '../../../shared/jira/jira-quick-filters'
import type {
  JiraSavedFilterState,
  JiraSavedFilterMutation
} from '../../../shared/jira/jira-saved-filters'
import type { MarkdownDocument } from '../../../shared/file-listing/file-document'
import type { PersistedUIState } from '../../../shared/orca-profiles/persisted-ui-state-types'
import type { FeatureInteractionId } from '../../../shared/feature-education/interactions/feature-interaction-catalog'

export type UiCommandEventEntries = {
  getJiraQuickFilters?: () => Promise<JiraQuickFilterState>
  setJiraQuickFilters?: (state: JiraQuickFilterState) => Promise<JiraQuickFilterState>
  getJiraSavedFilters?: () => Promise<JiraSavedFilterState>
  mutateJiraSavedFilters?: (mutation: JiraSavedFilterMutation) => Promise<JiraSavedFilterState>
  get: () => Promise<PersistedUIState>
  set: (args: Partial<PersistedUIState>) => Promise<void>
  /** Unlike web set, rejects transport failures so the diff writer retries unacknowledged patches. */
  setWithAck?: (args: Partial<PersistedUIState>) => Promise<void>
  recordFeatureInteraction: (id: FeatureInteractionId) => Promise<PersistedUIState>
  onStateChanged: (callback: (ui: PersistedUIState) => void) => () => void
  onOpenSettings: (callback: () => void) => () => void
  consumePendingOpenSettings: () => Promise<boolean>
  /** Main confirmed Quit Completely; consume the request before acting. */
  onQuitAndStopAllSessions: (callback: () => void) => () => void
  /** Consumes the one-shot Quit Completely request; true at most once per request. */
  consumePendingQuitAndStopAllSessions: () => Promise<boolean>
  /** Tells main every session stopped; false when main still lists one and stays open. The web client never gets a request. */
  quitAfterStoppingAllSessions?: () => Promise<boolean>
  onOpenSkillShare: (callback: (shareId: string) => void) => () => void
  consumePendingSkillShare: () => Promise<string | null>
  /** Raw `orca://plugins/...` link; the renderer validates it. */
  onOpenPluginInstallLink: (callback: (link: string) => void) => () => void
  consumePendingPluginInstallLink: () => Promise<string | null>
  /** OS "Open With" Markdown/CSV/TSV documents; the local IPC name is retained. */
  onOpenMarkdownFiles: (callback: (documents: MarkdownDocument[]) => void) => () => void
  consumePendingMarkdownFileOpens: () => Promise<MarkdownDocument[]>
  /** OS-opened .wakii files pushed while a renderer is already listening; decoded by main. */
  onOpenWakiiFile: (callback: (payload: WakiiFileOpenPayload) => void) => () => void
  /** Drains the .wakii opens queued before this renderer's listener attached. */
  consumePendingWakiiFileOpens: () => Promise<WakiiFileOpenPayload[]>
}
