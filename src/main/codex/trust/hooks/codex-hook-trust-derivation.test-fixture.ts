import { vi } from 'vitest'
import { computeOrcaCodexHookHashes } from '../../hooks/definitions/codex-hook-definition'
import type * as TrustDerivation from './codex-hook-trust-derivation'

export const CODEX_VERSION_FOR_TESTS = 'codex-cli 0.150.1'

// Return local hashes without spawning Codex; preserve unmocked derivation exports.
export function answeringCodexForTests(actual: typeof TrustDerivation): typeof TrustDerivation {
  return {
    ...actual,
    // Fork port: upstream's fingerprint is async per-path; stub the same shape.
    fingerprintCodex: vi.fn(async (_codexPath: string) => 'codex-for-tests'),
    probeCodexVersion: vi.fn(async () => CODEX_VERSION_FOR_TESTS),
    deriveCodexHookHashes: vi.fn(
      async (_codexPath: string, command: string, codexVersion: string) => ({
        kind: 'hashes' as const,
        codexVersion,
        hashes: computeOrcaCodexHookHashes(command)
      })
    )
  }
}
