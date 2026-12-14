// `bots.gitlab.*`: the host account's GitLab servers, signed in with personal access tokens, as this
// host's own Orca account. No Orca Cloud: the tokens live on this host only.
import {
  BotGitLabConnect,
  BotGitLabServer
} from '../../../../shared/rpc-contract/bots-connector-setup-params'
import type { GitLabConnectionStatus } from '../../../../shared/gitlab/gitlab-connection-types'
import type { BotSlackResult } from '../../../../shared/connector-bot-slack-contract'
import { connect, disconnect, getStatus } from '../../../gitlab/accounts/gitlab-account-client'
import { defineMethod, notShared } from '../core'

export const BOT_GITLAB_METHODS = [
  defineMethod({
    name: 'bots.gitlab.state',
    ...notShared('accounts-admin'),
    params: null,
    handler: async (_params, _context): Promise<BotSlackResult<GitLabConnectionStatus>> => ({
      ok: true,
      value: getStatus()
    })
  }),
  defineMethod({
    name: 'bots.gitlab.connect',
    ...notShared('accounts-admin'),
    params: BotGitLabConnect,
    handler: async (
      { baseUrl, token },
      _context
    ): Promise<BotSlackResult<GitLabConnectionStatus>> => {
      const result = await connect(baseUrl, token)
      return result.ok ? { ok: true, value: getStatus() } : { ok: false, error: result.error }
    }
  }),
  defineMethod({
    name: 'bots.gitlab.unlink',
    ...notShared('accounts-admin'),
    params: BotGitLabServer,
    handler: async ({ baseUrl }, _context): Promise<BotSlackResult<undefined>> => {
      disconnect(baseUrl)
      return { ok: true, value: undefined }
    }
  })
]
