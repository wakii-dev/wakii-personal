import { readFileSync, unlinkSync } from 'node:fs'
import {
  readStoredCredentialToken,
  writeEncryptedCredential
} from '../../credentials/integration-credential-file'
import { ensureGitLabTokenDir, getTokenPath } from './gitlab-credential-paths'

export async function saveGitLabToken(baseUrl: string, token: string): Promise<void> {
  ensureGitLabTokenDir()
  await writeEncryptedCredential('GitLab', getTokenPath(baseUrl), token)
}

export function loadGitLabToken(baseUrl: string): string | null {
  let raw: Buffer
  try {
    raw = readFileSync(getTokenPath(baseUrl))
  } catch {
    return null
  }
  return readStoredCredentialToken('GitLab', raw)
}

export function clearGitLabToken(baseUrl: string): void {
  try {
    unlinkSync(getTokenPath(baseUrl))
  } catch {
    // Token cleanup is best-effort when storage is absent or unavailable.
  }
}
