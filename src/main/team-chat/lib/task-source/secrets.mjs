// HOI-21 mục 6 — seam secrets cho task-source adapters (Jira/GitHub).
// Nguồn token, theo thứ tự: (1) vault secrets của host (PluginSecretsStore —
// secrets.json.enc mã hoá OS-keyring, capability secrets:own, KHÔNG lộ
// plaintext trong team-chat.db/storage); (2) fallback env (GITHUB_TOKEN /
// JIRA_API_TOKEN) — chỉ sống trong process memory. Thiếu cả hai → null —
// adapter tự throw unavailable, poll bắt skip tick (như linear adapter).
// Log KHÔNG bao giờ chứa giá trị token — chỉ tên key và lỗi.
export function createSecretResolver({ host, env = process.env, log } = {}) {
  async function resolveSecret(name, { envVar } = {}) {
    if (host && typeof host.call === 'function') {
      try {
        const r = await host.call('secrets.get', { key: name })
        if (r && typeof r.value === 'string' && r.value) {
          return r.value
        }
      } catch {
        // HOI-24: log CHỈ tên key + loại lỗi (e.name) — e.message vault có thể
        // chứa hint (path/keychain chi tiết). Giá trị token không bao giờ log.
        if (log) {
          log(`[secrets] vault đọc lỗi key=${name}: ${(e && e.name) || 'Error'}`)
        }
      }
    }
    const v = envVar ? env[envVar] : undefined
    if (typeof v === 'string' && v) {
      return v
    }
    return null
  }
  return { resolveSecret }
}
