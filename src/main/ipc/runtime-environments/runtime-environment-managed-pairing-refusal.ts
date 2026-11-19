import { errorMessage } from '../../../shared/errors/error-message'
import { resolveEnvironment } from '../../../shared/remote-runtime/host-store/runtime-environment-store'
import { getOrcadSshDeployment } from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import { managedOrcadRefusalNeedingUserCode } from '../../managed-server/lifecycle/orcad-managed-tunnel-identity'
import {
  managedOrcadPairingFailureStands,
  recoverRefusedManagedOrcadPairing
} from '../../managed-server/lifecycle/orcad-managed-tunnel'
import { getRuntimeEnvironmentStatusOwner } from './connections/runtime-environment-request-connections'

/** Null leaves user-managed pairing recovery to the caller. */
export async function recoverRefusedManagedPairing(
  userDataPath: string,
  environmentId: string,
  recover: typeof recoverRefusedManagedOrcadPairing = recoverRefusedManagedOrcadPairing
): Promise<'built' | 'repaired' | null> {
  try {
    if (!getOrcadSshDeployment(await resolveEnvironment(userDataPath, environmentId))) {
      return null
    }
  } catch {
    return null
  }
  return recover(userDataPath, environmentId)
}

/** Null preserves ordinary reconnect; a promise owns the refused socket recovery. */
export async function handleManagedSharedControlRefusal(
  userDataPath: string,
  environmentId: string,
  recover: typeof recoverRefusedManagedOrcadPairing = recoverRefusedManagedOrcadPairing,
  failureStands: typeof managedOrcadPairingFailureStands = managedOrcadPairingFailureStands
): Promise<'retry' | 'stop' | null> {
  const recovery = recoverRefusedManagedPairing(userDataPath, environmentId, recover)
  if (!(await recovery)) {
    return null
  }
  return (recovery as Promise<'built' | 'repaired'>).then(
    // A re-pair retired this socket for one on the new pairing; otherwise retry with backoff.
    (outcome) => (outcome === 'repaired' ? 'stop' : 'retry'),
    async (error: unknown) => {
      // A concurrent pairing has a successor owner this failure never judged.
      const code = managedOrcadRefusalNeedingUserCode(error)
      if (code && error instanceof Error && (await failureStands(userDataPath, environmentId))) {
        // Authentication refusal blocks retries until an explicit user connect.
        try {
          (
            await getRuntimeEnvironmentStatusOwner(userDataPath, environmentId)
          ).authenticationRejected(error.message, code)
        } catch {
          // Removed while it re-paired: nothing is left to report on.
        }
        return 'stop'
      }
      // Lost contact or a foreign answer is not a verdict on the pairing.
      console.warn(
        '[runtime-environments] Could not re-pair the managed Wakii server:',
        errorMessage(error)
      )
      return 'retry'
    }
  )
}
