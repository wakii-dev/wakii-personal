// Which bot changes an agent's CLI may not make; the owner's Orca and phone make them all.
import { InvalidArgumentError, type RpcContext } from '../core'
import { isAgentRpcCaller } from '../callers/rpc-caller-identity'
import { teamSharingOn } from '../../../bots/team-share/team-sharing-switch'

const SHARING_OFF = 'Sharing with teammates is not on for this Orca account.'

/** Buttons in the owner's Orca; an agent's CLI never presses them. */
export function ownerOnly(context: RpcContext, refusal: string): void {
  if (isAgentRpcCaller(context.caller)) {
    throw new InvalidArgumentError(refusal)
  }
}

/** Refuses team-sharing RPCs while the account's team-sharing switch is off. */
export function requireTeamSharing(): void {
  if (!teamSharingOn()) {
    throw new InvalidArgumentError(SHARING_OFF)
  }
}

/** Toggle P1-1 (item 21): bật/tắt selfApprove là quyết định của owner — bot tự bật cho mình bị chặn
 *  (security CAO: bot không tự cấp quyền tự quyết + dispatch). */
export function selfApproveSetterGate(context: RpcContext): void {
  ownerOnly(context, 'Only your owner can turn selfApprove on or off')
}
