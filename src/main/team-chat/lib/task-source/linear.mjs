// Task-source adapter LINEAR (spec docs/superpowers/specs/2026-11-13-autonomy-
// linear-pr.md mục 11, slice 2). Interface chung: fetchIssues({projectId,
// stateIds, updatedSince}) → [{issueId, identifier, title, updatedAt, stateId}].
// Lệnh: `orca linear list --json` — CLI KHÔNG có flag --project (chênh với
// spec mục 4) → filter client-side theo issue.project.id; whitelist stateIds
// khớp state.id HOẶC state.name (list output không có state UUID riêng ngoài
// state.id nếu API trả). Lỗi spawn/JSON → throw — poll loop (autonomy-poll.mjs)
// bắt và skip tick, KHÔNG crash.
import { execFile } from 'node:child_process'
import { orcaCliEnv } from '../orca-cli-bin.mjs'

export const LINEAR_KIND = 'linear'

// Pure — test được với JSON tĩnh. stateIds rỗng/null = không lọc state;
// projectId rỗng/null = không lọc project (poll vẫn chặn trước qua settings).
export function filterLinearIssues(issues, { projectId, stateIds, updatedSince } = {}) {
  const out = []
  if (!Array.isArray(issues)) {
    return out
  }
  const since = updatedSince ? Date.parse(updatedSince) : null
  for (const i of issues) {
    if (!i || typeof i !== 'object' || !i.id || !i.identifier) {
      continue
    }
    if (projectId && (!i.project || i.project.id !== projectId)) {
      continue
    }
    const stateId = i.state && i.state.id != null ? String(i.state.id) : ''
    const stateName = i.state && typeof i.state.name === 'string' ? i.state.name : ''
    if (
      Array.isArray(stateIds) &&
      stateIds.length &&
      !stateIds.includes(stateId) &&
      !stateIds.includes(stateName)
    ) {
      continue
    }
    if (since != null && !Number.isNaN(since)) {
      const t = i.updatedAt ? Date.parse(i.updatedAt) : Number.NaN
      if (Number.isNaN(t) || t <= since) {
        continue
      }
    }
    out.push({
      issueId: i.id,
      identifier: i.identifier,
      title: typeof i.title === 'string' ? i.title : '',
      url: typeof i.url === 'string' ? i.url : null,
      updatedAt: i.updatedAt || null,
      stateId,
      stateName,
      // HOI-53 mục 2 — priority số Linear (0 none..4 low); thiếu → null.
      priority: typeof i.priority === 'number' ? i.priority : null
    })
  }
  return out
}

function defaultRunList() {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'list', '--filter', 'all', '--limit', '250', '--json'],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear list fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        try {
          const payload = JSON.parse(stdout)
          if (!payload || !payload.ok || !payload.result) {
            return reject(new Error('orca linear list: payload sai shape'))
          }
          resolve(payload)
        } catch (pe) {
          reject(new Error(`orca linear list: JSON hỏng — ${pe.message}`))
        }
      }
    )
  })
}

// comment issue nguồn (mục 11: orca linear comment add) — dùng lúc pr_open và
// blocked (slice 4). Fire-and-forget phía caller; lỗi reject để caller log.
function defaultRunComment(id, text) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'comment', 'add', id, text],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear comment add fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        resolve(stdout)
      }
    )
  })
}

function defaultRunProjectList() {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'project', 'list', '--json'],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear project list fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        try {
          const payload = JSON.parse(stdout)
          if (!payload || !payload.ok || !payload.result) {
            return reject(new Error('orca linear project list: payload sai shape'))
          }
          resolve(payload)
        } catch (pe) {
          reject(new Error(`orca linear project list: JSON hỏng — ${pe.message}`))
        }
      }
    )
  })
}

function defaultRunTeamStates(teamKey) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'team', 'states', '--json', '--team', String(teamKey)],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear team states fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        try {
          const payload = JSON.parse(stdout)
          if (!payload || !payload.ok || !payload.result) {
            return reject(new Error('orca linear team states: payload sai shape'))
          }
          resolve(payload)
        } catch (pe) {
          reject(new Error(`orca linear team states: JSON hỏng — ${pe.message}`))
        }
      }
    )
  })
}

// Pure — CLI output → shape catalog slot (team.chat.roomStatus field catalog).
// Chỉ giữ {id,name}; item thiếu id/name bị bỏ. fetchedAt thiếu → 0.
export function normalizeCatalog(rawProjects, rawStates, fetchedAt) {
  const cap = (arr) => {
    const out = []
    for (const x of Array.isArray(arr) ? arr : []) {
      if (!x || typeof x !== 'object' || !x.id || typeof x.name !== 'string') {
        continue
      }
      out.push({ id: String(x.id), name: x.name })
    }
    return out
  }
  return {
    projects: cap(rawProjects),
    states: cap(rawStates),
    fetchedAt: typeof fetchedAt === 'number' ? fetchedAt : 0
  }
}

// Fix poll hút 0 issue: `orca linear team states` có UUID nhưng list output chỉ
// có state.name → catalog publish states {id:<name>, name:<name>} — dropdown
// value = name, settings stateIds lưu NAME khớp filterLinearIssues (match
// state.name có sẵn). stateIds UUID cũ (settings trước fix) → không match,
// không crash — user chọn lại trong dropdown.
export function catalogStatesAsNames(states) {
  const out = []
  for (const s of Array.isArray(states) ? states : []) {
    if (!s || typeof s.name !== 'string' || !s.name) {
      continue
    }
    out.push({ id: s.name, name: s.name })
  }
  return out
}

export function createLinearSource({
  runList = defaultRunList,
  runComment = defaultRunComment,
  runProjectList = defaultRunProjectList,
  runTeamStates = defaultRunTeamStates
} = {}) {
  return {
    kind: LINEAR_KIND,
    async fetchIssues({ projectId, stateIds, updatedSince }) {
      const payload = await runList()
      return filterLinearIssues(payload.result.issues, { projectId, stateIds, updatedSince })
    },
    // Interface mục 11: comment(id, text) — resolve stdout, reject lỗi spawn/CLI.
    async comment(id, text) {
      if (!id || typeof text !== 'string' || !text.trim()) {
        throw new Error('linear comment: thiếu issueId hoặc text rỗng')
      }
      return runComment(id, text)
    },
    // HOI-20 dropdown catalog: đọc thuần catalog nguồn (panel sandbox không gọi
    // Linear được — main.mjs fetch rồi publish slot team.chat.roomStatus field
    // catalog, throttle 30' tránh đập rate-limit).
    async listProjects() {
      const payload = await runProjectList()
      const rs = payload.result || {}
      const out = []
      for (const p of Array.isArray(rs.projects) ? rs.projects : []) {
        if (!p || !p.id) {
          continue
        }
        out.push({
          id: String(p.id),
          name: String(p.name || p.id),
          teamKeys: (Array.isArray(p.teams) ? p.teams : [])
            .map((x) => (x && x.key ? String(x.key) : ''))
            .filter(Boolean)
        })
      }
      return out
    },
    async listStates(teamKey) {
      if (!teamKey) {
        return []
      }
      const payload = await runTeamStates(teamKey)
      const rs = payload.result || {}
      const out = []
      for (const s of Array.isArray(rs.states) ? rs.states : []) {
        if (!s || !s.id) {
          continue
        }
        out.push({ id: String(s.id), name: String(s.name || s.id) })
      }
      return out
    }
  }
}
