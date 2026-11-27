// Each host's GitLab token sign-ins, read on demand and shared by every GitLab surface for that host
// (createConnectorHostState).
import type { GitLabConnectionStatus } from '../../../shared/gitlab/gitlab-connection-types'
import { BOT_SLACK_DESKTOP_ERRORS } from '../../../shared/connector-bot-slack-contract'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import { botGitLabCalls } from './bot-connector-host-calls'
import { createConnectorHostState } from './connector-host-state'

export type BotGitLabView =
  | { status: 'loading' }
  | { status: 'ready'; gitlab: GitLabConnectionStatus }
  | { status: 'failed'; error: string }

async function askGitLab(hostId: ExecutionHostId): Promise<BotGitLabView> {
  try {
    const result = await botGitLabCalls(hostId).state()
    return result.ok
      ? { status: 'ready', gitlab: result.value }
      : { status: 'failed', error: result.error }
  } catch {
    return { status: 'failed', error: BOT_SLACK_DESKTOP_ERRORS.failed }
  }
}

/** Which servers hold a token, as whom: what a connect or unlink changes. */
function shape(current: BotGitLabView): string | null {
  return current.status === 'ready'
    ? JSON.stringify(current.gitlab.accounts.map(({ baseUrl, userId }) => [baseUrl, userId]))
    : null
}

const gitlab = createConnectorHostState<BotGitLabView>({
  loading: { status: 'loading' },
  ask: askGitLab,
  shape,
  returnUrl: () => null
})

export const readBotGitLab = gitlab.read
export const refreshBotGitLab = gitlab.refresh
export const useBotGitLabRead = gitlab.useRead
export const useBotGitLab = gitlab.useView
