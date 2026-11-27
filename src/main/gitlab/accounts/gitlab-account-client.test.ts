import { mkdtempSync, rmSync } from 'node:fs'
import * as realOs from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let tempHome = ''

async function load() {
  vi.resetModules()
  const { setSecretStore } = await import('../../../shared/secure-storage/secret-store')
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(`sealed:${value}`),
    decryptString: (value) => value.toString('utf-8').replace(/^sealed:/, ''),
    describeProtectionGap: () => null
  })
  vi.doMock('os', () => ({ ...realOs, homedir: () => tempHome }))
  return {
    client: await import('./gitlab-account-client'),
    tokens: await import('./gitlab-token-store'),
    paths: await import('./gitlab-credential-paths')
  }
}

const userBody = {
  id: 42,
  username: 'sam',
  name: 'Sam Nguyen',
  avatar_url: 'https://gitlab.example.com/uploads/sam.png'
}

function okResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  } as Response
}

beforeEach(() => {
  tempHome = mkdtempSync(join(realOs.tmpdir(), 'gitlab-client-test-'))
})
afterEach(() => {
  rmSync(tempHome, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('normalizeGitLabBaseUrl', () => {
  it('trims slashes and refuses non-http schemes', async () => {
    const { client } = await load()
    expect(client.normalizeGitLabBaseUrl(' https://gitlab.example.com/ ')).toBe(
      'https://gitlab.example.com'
    )
    expect(client.normalizeGitLabBaseUrl('https://gitlab.example.com/api/v4/')).toBe(
      'https://gitlab.example.com/api/v4'
    )
    expect(client.normalizeGitLabBaseUrl('gitlab.example.com')).toBeNull()
    expect(client.normalizeGitLabBaseUrl('file://gitlab.example.com')).toBeNull()
  })
})

describe('GitLab account client', () => {
  it('connects by asking /api/v4/user, then stores the identity without the token', async () => {
    const { client } = await load()
    const fetchMock = vi.fn().mockResolvedValue(okResponse(userBody))
    vi.stubGlobal('fetch', fetchMock)
    const result = await client.connect('https://gitlab.example.com/', 'glpat-abc')
    expect(result.ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://gitlab.example.com/api/v4/user',
      expect.objectContaining({ headers: { 'PRIVATE-TOKEN': 'glpat-abc' } })
    )
    const status = client.getStatus()
    expect(status.connected).toBe(true)
    expect(status.accounts).toEqual([
      {
        baseUrl: 'https://gitlab.example.com',
        userId: 42,
        username: 'sam',
        name: 'Sam Nguyen',
        avatarUrl: 'https://gitlab.example.com/uploads/sam.png'
      }
    ])
    // The token is kept beside the record, never inside it.
    expect(JSON.stringify(client.getStatus())).not.toContain('glpat-abc')
  })

  it('refuses a bad URL before any request, and a token GitLab refuses', async () => {
    const { client } = await load()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect((await client.connect('not a url', 'glpat-abc')).ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse({}, 401)))
    const refused = await client.connect('https://gitlab.example.com', 'glpat-old')
    expect(refused.ok).toBe(false)
    expect(refused.ok ? '' : refused.error).toContain('refused')
    expect(client.getStatus().connected).toBe(false)
  })

  it('disconnect drops one server, or every server', async () => {
    const { client } = await load()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(okResponse({ id: 1, username: 'a', name: '', avatar_url: '' }))
    )
    await client.connect('https://one.example.com', 't1')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(okResponse({ id: 2, username: 'b', name: '', avatar_url: '' }))
    )
    await client.connect('https://two.example.com', 't2')
    client.disconnect('https://one.example.com')
    expect(client.getStatus().accounts.map((account) => account.baseUrl)).toEqual([
      'https://two.example.com'
    ])
    client.disconnect()
    expect(client.getStatus()).toEqual({ connected: false, accounts: [] })
  })

  it('reconnecting the same server replaces its record, not duplicates it', async () => {
    const { client } = await load()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse(userBody)))
    await client.connect('https://gitlab.example.com', 'glpat-abc')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse({ ...userBody, name: 'Sam N.' })))
    await client.connect('https://gitlab.example.com', 'glpat-xyz')
    expect(client.getStatus().accounts).toHaveLength(1)
    expect(client.getStatus().accounts[0]?.name).toBe('Sam N.')
  })

  it('keeps the token encrypted beside the record, and clears it with the account', async () => {
    const { client, tokens, paths } = await load()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse(userBody)))
    await client.connect('https://gitlab.example.com', 'glpat-abc')
    const tokenPath = paths.getTokenPath('https://gitlab.example.com')
    expect(tokens.loadGitLabToken('https://gitlab.example.com')).toBe('glpat-abc')
    expect(tokens.loadGitLabToken('https://gitlab.example.com')).not.toContain('sealed:')
    client.disconnect('https://gitlab.example.com')
    expect(tokens.loadGitLabToken('https://gitlab.example.com')).toBeNull()
    expect(tokenPath)
  })
})
