// The GitLab accounts this computer signs in to with a personal access token, one per server.
import type {
  GitLabAccountView,
  GitLabConnectionStatus
} from '../../../shared/gitlab/gitlab-connection-types'
import { clearGitLabToken, loadGitLabToken, saveGitLabToken } from './gitlab-token-store'
import { forgetAccountCache, loadAccounts, saveAccounts } from './gitlab-account-records'

const REQUEST_TIMEOUT_MS = 10_000

/** The server's root URL as stored: trimmed, no trailing slash. */
export function normalizeGitLabBaseUrl(baseUrl: string): string | null {
  let url: URL
  try {
    url = new URL(baseUrl.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null
  }
  url.pathname = url.pathname.replace(/\/+$/, '')
  url.search = ''
  url.hash = ''
  return url.toString().replace(/\/$/, '')
}

/** `GET /api/v4/user` with a personal access token. */
async function fetchGitLabUser(
  baseUrl: string,
  token: string
): Promise<{ ok: true; user: GitLabAccountView } | { ok: false; error: string }> {
  let response: Response
  try {
    response = await fetch(`${baseUrl}/api/v4/user`, {
      headers: { 'PRIVATE-TOKEN': token },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? `Could not reach ${baseUrl}: ${error.message}`
          : `Could not reach ${baseUrl}`
    }
  }
  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      error: 'GitLab refused that token. Check it, and its scopes (api, read_user).'
    }
  }
  if (!response.ok) {
    return { ok: false, error: `GitLab answered ${response.status} for /api/v4/user.` }
  }
  let user: unknown
  try {
    user = await response.json()
  } catch {
    return { ok: false, error: 'GitLab answered something that is not a user.' }
  }
  const shaped = user as {
    id?: unknown
    username?: unknown
    name?: unknown
    avatar_url?: unknown
  }
  if (typeof shaped.id !== 'number' || typeof shaped.username !== 'string' || !shaped.username) {
    return { ok: false, error: 'GitLab answered without an identity.' }
  }
  return {
    ok: true,
    user: {
      baseUrl,
      userId: shaped.id,
      username: shaped.username,
      ...(typeof shaped.name === 'string' && shaped.name ? { name: shaped.name } : {}),
      ...(typeof shaped.avatar_url === 'string' && shaped.avatar_url
        ? { avatarUrl: shaped.avatar_url }
        : {})
    }
  }
}

export async function connect(
  baseUrl: string,
  token: string
): Promise<{ ok: true; account: GitLabAccountView } | { ok: false; error: string }> {
  const normalized = normalizeGitLabBaseUrl(baseUrl)
  if (!normalized) {
    return { ok: false, error: 'Enter the server’s root URL, starting with https://' }
  }
  const user = await fetchGitLabUser(normalized, token)
  if (!user.ok) {
    return user
  }
  await saveGitLabToken(normalized, token)
  const accounts = loadAccounts().filter((account) => account.baseUrl !== normalized)
  saveAccounts([...accounts, user.user])
  return { ok: true, account: user.user }
}

export function disconnect(baseUrl?: string): void {
  const accounts = loadAccounts()
  const dropped = baseUrl ? accounts.filter((account) => account.baseUrl === baseUrl) : accounts
  for (const account of dropped) {
    clearGitLabToken(account.baseUrl)
  }
  const kept = baseUrl ? accounts.filter((account) => account.baseUrl !== baseUrl) : []
  if (kept.length === accounts.length && baseUrl) {
    return
  }
  saveAccounts(kept)
}

export function getStatus(): GitLabConnectionStatus {
  try {
    const accounts = loadAccounts()
    return { connected: accounts.length > 0, accounts }
  } catch {
    forgetAccountCache()
    return { connected: false, accounts: [] }
  }
}

/** The token one server's git/REST work uses; null when this computer holds none for it. */
export function tokenFor(baseUrl: string): string | null {
  const normalized = normalizeGitLabBaseUrl(baseUrl)
  return normalized ? loadGitLabToken(normalized) : null
}
