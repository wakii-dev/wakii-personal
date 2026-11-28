import type { OrchestrationPartyIdentity as OrchestrationCallerIdentity } from '../../../../../../shared/orchestration/mailbox/orchestration-party-identity'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
import { botAddressReach } from './bot-recipient'

/** Whether an address could reach a bot; decided without waiting, so other mail is stored as before. */
export function mayReachBot(
  runtime: OrcaRuntimeService,
  to: string,
  sender: OrchestrationCallerIdentity
): boolean {
  return botAddressReach(runtime, runtime.getOrchestrationDb(), to, sender).kind !== 'none'
}
