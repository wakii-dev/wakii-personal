// HOI-21 mục 6 — stub adapter đọc token qua seam secrets (secrets.mjs).
// KHÔNG gọi API Jira/GitHub thật — slice adapters cắm sau (mục 6 chỉ seam).
// Hợp đồng lỗi giống linear adapter: throw → poll loop bắt và skip tick,
// KHÔNG crash. envVar mặc định theo kind: github→GITHUB_TOKEN,
// jira→JIRA_API_TOKEN (captain duyệt plan 14/11).
import { createSecretResolver } from './secrets.mjs'

const DEFAULT_ENV_BY_KIND = { github: 'GITHUB_TOKEN', jira: 'JIRA_API_TOKEN' }

export function createTokenSource({ kind, host, env, log, secretKey, envVar } = {}) {
  const key = secretKey || `${kind}.token`
  const fallbackEnv = envVar || DEFAULT_ENV_BY_KIND[kind]
  const { resolveSecret } = createSecretResolver({ host, env, log })
  async function ensureToken() {
    const token = await resolveSecret(key, { envVar: fallbackEnv })
    if (!token) {
      throw new Error(
        `[${kind}] token chưa cấu hình — secrets.set("${key}") hoặc env ${fallbackEnv}`
      )
    }
    return token
  }
  return {
    kind,
    ensureToken,
    async fetchIssues() {
      await ensureToken()
      return []
    }
  }
}
