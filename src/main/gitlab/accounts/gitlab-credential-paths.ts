import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

function getOrcaDir(): string {
  return join(homedir(), '.orca')
}

export function getGitLabDir(): string {
  return join(getOrcaDir(), 'gitlab')
}

export function getAccountsPath(): string {
  return join(getGitLabDir(), 'accounts.json')
}

export function getTokenDir(): string {
  return join(getGitLabDir(), 'tokens')
}

export function getTokenPath(baseUrl: string): string {
  return join(getTokenDir(), `${Buffer.from(baseUrl).toString('base64url')}.enc`)
}

export function ensureGitLabTokenDir(): void {
  const dir = getTokenDir()
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}
