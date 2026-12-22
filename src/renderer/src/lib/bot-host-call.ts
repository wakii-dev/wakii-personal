// The one call helper every bot connector module shares: it reaches a host's runtime and reads an
// unreachable host, or one too old to have the method, as the cloud's plain failure.
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import {
  BOT_SLACK_DESKTOP_ERRORS,
  type BotSlackResult
} from '../../../shared/connector-bot-slack-contract'
import { botHostTarget } from './bot-hosts'

export { hostCall, hostCall as connectorHostCall }

function hostCall<T>(
  hostId: ExecutionHostId,
  method: string,
  params?: unknown,
  timeoutMs?: number,
  scope?: { requiredCapability?: string; expectedEnvironmentPairingRevision?: number }
): Promise<BotSlackResult<T>> {
  const target = botHostTarget(hostId)
  const requiredCapability = scope?.requiredCapability
  return callRuntimeRpc<BotSlackResult<T>>(target, method, params, {
    timeoutMs,
    ...(scope?.expectedEnvironmentPairingRevision === undefined
      ? {}
      : { expectedEnvironmentPairingRevision: scope.expectedEnvironmentPairingRevision }),
    ...(requiredCapability
      ? {
          paramsForStatus: (status) => {
            if (
              target.kind === 'environment' &&
              !status?.capabilities?.includes(requiredCapability)
            ) {
              throw new Error('host_lacks_scoped_slack_remove')
            }
            return params
          }
        }
      : {})
  }).catch(() => ({
    ok: false,
    error: BOT_SLACK_DESKTOP_ERRORS.failed
  }))
}
