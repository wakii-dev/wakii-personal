// HOI-21 mục 6 — seam secrets cho task-source adapters. Test mock host.call
// (vault secrets của host — PluginSecretsStore) — KHÔNG đụng vault thật,
// KHÔNG đụng DB/storage thật. Hành vi: vault ưu tiên trước env; env fallback;
// null khi thiếu cả hai; token không bao giờ log hay đi qua storage/settings.
import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSecretResolver } from './secrets.mjs'
import { createTokenSource } from './token-source.mjs'
import { initTeamDb, appendMessageDb } from '../team-db.mjs'

const PLUGIN_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function fakeHost({ value = null, error = null } = {}) {
  const calls = []
  return {
    calls,
    call: async (method, params) => {
      calls.push({ method, params })
      if (error) throw error
      return { value }
    },
  }
}

describe('secret resolver', () => {
  it('ưu tiên token từ vault host trước env', async () => {
    const host = fakeHost({ value: 'vault-tok' })
    const log = []
    const resolver = createSecretResolver({ host, env: { GITHUB_TOKEN: 'env-tok' }, log: (m) => log.push(m) })
    const token = await resolver.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })
    expect(token).toBe('vault-tok')
    expect(host.calls).toEqual([{ method: 'secrets.get', params: { key: 'github.token' } }])
  })

  it('fallback env khi vault trả null', async () => {
    const host = fakeHost({ value: null })
    const resolver = createSecretResolver({ host, env: { GITHUB_TOKEN: 'env-tok' } })
    expect(await resolver.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })).toBe('env-tok')
  })

  it('fallback env khi vault throw', async () => {
    const host = fakeHost({ error: new Error('OS-backed encryption is unavailable') })
    const resolver = createSecretResolver({ host, env: { JIRA_API_TOKEN: 'env-jira' } })
    expect(await resolver.resolveSecret('jira.token', { envVar: 'JIRA_API_TOKEN' })).toBe('env-jira')
  })

  it('trả null khi thiếu cả vault lẫn env', async () => {
    const host = fakeHost({ value: null })
    const resolver = createSecretResolver({ host, env: {} })
    expect(await resolver.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })).toBe(null)
  })

  it('hoạt động khi không có host (chỉ env)', async () => {
    const resolver = createSecretResolver({ env: { GITHUB_TOKEN: 'env-only' } })
    expect(await resolver.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })).toBe('env-only')
  })

  it('KHÔNG bao giờ log giá trị token (vault lẫn env)', async () => {
    const log = []
    const hostOk = fakeHost({ value: 'vault-secret-value' })
    const r1 = createSecretResolver({ host: hostOk, env: {}, log: (m) => log.push(m) })
    await r1.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })
    const hostThrow = fakeHost({ error: new Error('vault lỗi') })
    const r2 = createSecretResolver({ host: hostThrow, env: { GITHUB_TOKEN: 'env-secret-value' }, log: (m) => log.push(m) })
    await r2.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })
    for (const line of log) {
      expect(line.includes('vault-secret-value')).toBe(false)
      expect(line.includes('env-secret-value')).toBe(false)
    }
  })

  it('KHÔNG ghi token qua storage.set/settings.set/secrets.set trên host', async () => {
    const host = fakeHost({ value: 'vault-tok' })
    const resolver = createSecretResolver({ host, env: {} })
    await resolver.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })
    for (const c of host.calls) {
      expect(['storage.set', 'settings.set', 'secrets.set']).not.toContain(c.method)
      expect(JSON.stringify(c.params).includes('vault-tok')).toBe(false)
    }
    expect(host.calls.every((c) => c.method === 'secrets.get')).toBe(true)
  })
})

describe('token-source stub adapter', () => {
  it('ensureToken resolve token qua seam khi vault có', async () => {
    const host = fakeHost({ value: 'gh-vault-tok' })
    const src = createTokenSource({ kind: 'github', host, env: {} })
    expect(await src.ensureToken()).toBe('gh-vault-tok')
    expect(src.kind).toBe('github')
  })

  it('throw message rõ khi thiếu token (nêu đường set)', async () => {
    const host = fakeHost({ value: null })
    const src = createTokenSource({ kind: 'github', host, env: {} })
    await expect(src.ensureToken()).rejects.toThrow(/GITHUB_TOKEN/)
    const src2 = createTokenSource({ kind: 'jira', host, env: {} })
    await expect(src2.ensureToken()).rejects.toThrow(/JIRA_API_TOKEN/)
  })

  it('fetchIssues trả [] khi có token (stub chưa gọi API thật)', async () => {
    const host = fakeHost({ value: 'gh-tok' })
    const src = createTokenSource({ kind: 'github', host, env: {} })
    expect(await src.fetchIssues({})).toEqual([])
  })

  it('fetchIssues throw khi thiếu token — poll bắt skip tick như linear', async () => {
    const host = fakeHost({ value: null })
    const src = createTokenSource({ kind: 'github', host, env: {} })
    await expect(src.fetchIssues({})).rejects.toThrow()
  })

  it('jira dùng key vault jira.token + env JIRA_API_TOKEN mặc định', async () => {
    const host = fakeHost({ value: null })
    const src = createTokenSource({ kind: 'jira', host, env: { JIRA_API_TOKEN: 'jira-env' } })
    expect(await src.ensureToken()).toBe('jira-env')
    expect(host.calls[0]).toEqual({ method: 'secrets.get', params: { key: 'jira.token' } })
  })
})

describe('manifest khai capability secrets:own', () => {
  it('orca-plugin.json có capability secrets:own (secrets.get không bị host chặn)', () => {
    const manifest = JSON.parse(readFileSync(join(PLUGIN_DIR, 'orca-plugin.json'), 'utf8'))
    const kinds = (manifest.capabilities || []).map((c) => c.kind)
    expect(kinds).toContain('secrets:own')
  })
})

describe('HOI-24 cụm 4 — log không lộ hint + spy DB trực tiếp', () => {
  it('log vault lỗi CHỈ tên key + loại lỗi (e.name), KHÔNG e.message', async () => {
    const log = []
    const host = fakeHost({ error: new Error('OS-backed encryption is unavailable: /Users/x/Library/secrets.json.enc') })
    const r = createSecretResolver({ host, env: {}, log: (m) => log.push(m) })
    await r.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })
    expect(log).toHaveLength(1)
    expect(log[0].includes('github.token')).toBe(true)
    expect(log[0].includes('OS-backed')).toBe(false)
    expect(log[0].includes('/Users/x')).toBe(false)
  })

  it('spy team-chat.db trực tiếp — messages + kv sạch token qua đường vault/env/log', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'secrets-spy-'))
    try {
      const db = initTeamDb(join(dir, 'team-chat.db'))
      const log = []
      const rEnv = createSecretResolver({
        host: fakeHost({ error: new Error('vault down') }),
        env: { GITHUB_TOKEN: 'env-super-secret' },
        log: (m) => log.push(m),
      })
      await rEnv.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })
      const rVault = createSecretResolver({
        host: fakeHost({ value: 'vault-super-secret' }),
        env: {},
        log: (m) => log.push(m),
      })
      await rVault.resolveSecret('github.token', { envVar: 'GITHUB_TOKEN' })
      // Mô phỏng pipeline thật: mọi dòng log → tin system trong room (DB).
      for (const line of log) appendMessageDb(db, { channel: 'orca', worktree: '/wt/orca', from: 'system', role: 'system', text: line, at: 1 })
      const dump = db.prepare('SELECT payload FROM messages').all().map((r) => r.payload).join('\n')
        + '\n' + db.prepare('SELECT value FROM kv').all().map((r) => r.value).join('\n')
      expect(dump.includes('env-super-secret')).toBe(false)
      expect(dump.includes('vault-super-secret')).toBe(false)
      db.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
