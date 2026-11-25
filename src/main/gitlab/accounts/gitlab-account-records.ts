import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { getAccountsPath, getGitLabDir } from './gitlab-credential-paths'
import type { GitLabAccountView } from '../../../shared/gitlab/gitlab-connection-types'

let cache: GitLabAccountView[] | null = null

export function loadAccounts(): GitLabAccountView[] {
  if (cache) {
    return cache
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(getAccountsPath(), 'utf-8'))
    cache = Array.isArray(parsed) ? (parsed as GitLabAccountView[]) : []
  } catch {
    cache = []
  }
  return cache
}

export function saveAccounts(accounts: readonly GitLabAccountView[]): void {
  const dir = getGitLabDir()
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  writeFileSync(getAccountsPath(), JSON.stringify(accounts, null, 2), 'utf-8')
  cache = [...accounts]
}

export function forgetAccountCache(): void {
  cache = null
}
