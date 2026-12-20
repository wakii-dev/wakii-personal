import { isBotGroupMemberSession } from '../../shared/bots/bot-group'
import type { RpcCallerIdentity } from '../runtime/rpc/callers/rpc-caller-identity'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { InvalidArgumentError } from '../runtime/rpc/core'
import { loadedBotGroups } from './bot-group-runtime-registry'
import { runtimeBotGroups } from './bot-group-runtime'

/** A group room is the group's shared surface: an offer card posted there would read as one bot's
 *  ask for every member. Offers go from the owner's own chat. */
export function refuseBotGroupRoomCard(sessionId: string | undefined): void {
  if (sessionId && isBotGroupMemberSession(sessionId)) {
    throw new Error('Start this from your own chat in Orca, not a group room.')
  }
}

export function assertBotGroupSessionAccess(
  runtime: OrcaRuntimeService,
  sessionId: string,
  caller?: RpcCallerIdentity,
  readOnly = false
): void {
  if (!isBotGroupMemberSession(sessionId)) {
    return
  }
  // Fork: callers that predate the human gate pass no caller identity; the human check is theirs
  // to make, so only identified non-human callers are refused here.
  if (
    caller !== undefined &&
    caller?.kind !== 'desktop' &&
    caller?.kind !== 'paired-device'
  ) {
    throw new Error(
      'Only a human can operate a group bot session. Use explicit bot questions and handoffs for peer work.'
    )
  }
  if (readOnly) {
    return
  }
  if (!runtimeBotGroups(runtime).store.memberOf(sessionId)) {
    throw new Error('This bot is no longer a member of the group.')
  }
}

// Fork union: upstream's membership-current read (used by orca-runtime-bot-session-host).
export function botGroupSessionMembershipCurrent(
  runtime: OrcaRuntimeService,
  sessionId: string
): boolean {
  return !isBotGroupMemberSession(sessionId) || loadedBotGroups(runtime, sessionId) !== null
}

/** Any caller, a person or an agent, may operate a group member session while it is still a member. */
