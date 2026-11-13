// Task-source adapter LINEAR (spec docs/superpowers/specs/2026-11-13-autonomy-
// linear-pr.md mục 11, slice 2). Interface chung: fetchIssues({projectId,
// stateIds, updatedSince}) → [{issueId, identifier, title, updatedAt, stateId}].
// Lệnh: `orca linear list --json` — CLI KHÔNG có flag --project (chênh với
// spec mục 4) → filter client-side theo issue.project.id; whitelist stateIds
// khớp state.id HOẶC state.name (list output không có state UUID riêng ngoài
// state.id nếu API trả). Lỗi spawn/JSON → throw — poll loop (autonomy-poll.mjs)
// bắt và skip tick, KHÔNG crash.
import { execFile } from 'node:child_process'

export const LINEAR_KIND = 'linear'

// Pure — test được với JSON tĩnh. stateIds rỗng/null = không lọc state;
// projectId rỗng/null = không lọc project (poll vẫn chặn trước qua settings).
export function filterLinearIssues(issues, { projectId, stateIds, updatedSince } = {}) {
  const out = []
  if (!Array.isArray(issues)) return out
  const since = updatedSince ? Date.parse(updatedSince) : null
  for (const i of issues) {
    if (!i || typeof i !== 'object' || !i.id || !i.identifier) continue
    if (projectId && (!i.project || i.project.id !== projectId)) continue
    const stateId = i.state && i.state.id != null ? String(i.state.id) : ''
    const stateName = i.state && typeof i.state.name === 'string' ? i.state.name : ''
    if (Array.isArray(stateIds) && stateIds.length && !stateIds.includes(stateId) && !stateIds.includes(stateName)) continue
    if (since != null && !Number.isNaN(since)) {
      const t = i.updatedAt ? Date.parse(i.updatedAt) : NaN
      if (Number.isNaN(t) || t <= since) continue
    }
    out.push({
      issueId: i.id,
      identifier: i.identifier,
      title: typeof i.title === 'string' ? i.title : '',
      updatedAt: i.updatedAt || null,
      stateId,
      stateName,
    })
  }
  return out
}

function defaultRunList() {
  return new Promise((resolve, reject) => {
    execFile(process.env.ORCA_BIN || 'orca', ['linear', 'list', '--filter', 'all', '--limit', '250', '--json'],
      { encoding: 'utf8', timeout: 20_000 },
      (e, stdout, stderr) => {
        if (e) return reject(new Error('orca linear list fail: ' + (String(stderr || '').trim().split('\n').filter(Boolean).pop() || e.message)))
        try {
          const payload = JSON.parse(stdout)
          if (!payload || !payload.ok || !payload.result) return reject(new Error('orca linear list: payload sai shape'))
          resolve(payload)
        } catch (pe) { reject(new Error('orca linear list: JSON hỏng — ' + pe.message)) }
      })
  })
}

export function createLinearSource({ runList = defaultRunList } = {}) {
  return {
    kind: LINEAR_KIND,
    async fetchIssues({ projectId, stateIds, updatedSince }) {
      const payload = await runList()
      return filterLinearIssues(payload.result.issues, { projectId, stateIds, updatedSince })
    },
  }
}
