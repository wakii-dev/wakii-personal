// The bot's GitLab calls (`bots.gitlab.*`), split out of bot-connector-host-calls for its line budget.
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import type { GitLabConnectionStatus } from '../../../shared/gitlab/gitlab-connection-types'
import { hostCall } from './bot-host-call'

export function botGitLabCalls(hostId: ExecutionHostId) {
  return {
    state: () => hostCall<GitLabConnectionStatus>(hostId, 'bots.gitlab.state'),
    connect: (args: { baseUrl: string; token: string }) =>
      hostCall<GitLabConnectionStatus>(hostId, 'bots.gitlab.connect', args),
    unlink: (args: { baseUrl: string }) => hostCall<undefined>(hostId, 'bots.gitlab.unlink', args)
  }
}
