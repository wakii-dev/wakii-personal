// The bot's cloud sign-in trip (`bots.connect.*`), split out of bot-connector-host-calls for its line budget.
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import type { BotSlackResult } from '../../../shared/connector-bot-slack-contract'
import type { ConnectorConnectSource } from '../../../shared/connectors/connector-cloud-contract'
import { botHostTarget } from './bot-hosts'
import { hostCall } from './bot-host-call'
import type { ConnectorConnectRedeem } from '../../../../cloud/packages/connector-contract/src/connect-messages'

/** A trip's end: the linked account, or null when it ends at "Open Orca" and its deep link redeems. */
export type ConnectorTripResult = BotSlackResult<ConnectorConnectRedeem | null>
export type ConnectorTripWait =
  | { state: 'waiting' }
  | { state: 'done'; result: ConnectorTripResult }

// A wait slice is 45 s on the host; the call allows for the trip there and back.
const TRIP_WAIT_TIMEOUT_MS = 60_000
export const CONNECTOR_TRIP_EXPIRED = 'expired'
export const CONNECTOR_TRIP_CANCELLED = 'cancelled'

export function connectorTripCalls(
  hostId: ExecutionHostId,
  source: ConnectorConnectSource,
  expectedEnvironmentPairingRevision?: number
) {
  const scope =
    expectedEnvironmentPairingRevision === undefined
      ? undefined
      : { expectedEnvironmentPairingRevision }
  return {
    /** The page to open once the host listens for its return; `addAccess` / `clientLoopback` come
     *  back from a host that has them. */
    start: (
      switchAccount: boolean,
      addAccess?: { workspace?: string },
      returnTo?: 'client',
      clientLoopback?: { port: number; nonce: string }
    ) =>
      hostCall<{ tripId: string; authorizeUrl: string; addAccess?: true; clientLoopback?: true }>(
        hostId,
        'bots.connect.start',
        {
          source,
          switchAccount,
          ...(addAccess ? { addAccess } : {}),
          ...(returnTo ? { returnTo } : {}),
          ...(returnTo === 'client' && clientLoopback ? { clientLoopback } : {})
        },
        undefined,
        scope
      ),
    /** One slice of waiting for the trip's end. */
    wait: (tripId: string): Promise<ConnectorTripWait> =>
      callRuntimeRpc<ConnectorTripWait>(
        botHostTarget(hostId),
        'bots.connect.wait',
        { tripId },
        { timeoutMs: TRIP_WAIT_TIMEOUT_MS, ...scope }
      ),
    cancel: () =>
      (scope
        ? callRuntimeRpc(botHostTarget(hostId), 'bots.connect.cancel', { source }, scope)
        : callRuntimeRpc(botHostTarget(hostId), 'bots.connect.cancel', { source })
      ).catch(() => {}),
    redeem: (result: string) =>
      hostCall<ConnectorConnectRedeem>(
        hostId,
        'bots.connect.redeem',
        { source, result },
        undefined,
        scope
      )
  }
}

/** Follows the host's wait slices while this window still owns the trip. */
export async function waitForConnectorTrip(
  calls: ReturnType<typeof connectorTripCalls>,
  tripId: string,
  isCurrent: () => boolean,
  until: number
): Promise<ConnectorTripResult> {
  while (isCurrent()) {
    const waited = await calls.wait(tripId).catch(() => null)
    if (waited?.state === 'done') {
      return waited.result
    }
    if (Date.now() > until) {
      return { ok: false, error: CONNECTOR_TRIP_EXPIRED }
    }
    if (!waited) {
      // The host keeps the trip during a dropped connection.
      await new Promise((resolve) => setTimeout(resolve, 2_000))
    }
  }
  return { ok: false, error: CONNECTOR_TRIP_CANCELLED }
}
