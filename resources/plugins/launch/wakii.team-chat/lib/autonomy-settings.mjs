// Settings AUTONOMY per room (spec docs/superpowers/specs/2026-11-13-autonomy-
// linear-pr.md mục 2) — key storage `team.chat.autonomy.<roomId>`, cùng pattern
// `team.chat.roomInfo`/`team.chat.captainCmd`. taskSource GENERIC từ đầu
// (kind/projectId/stateIds — không field linear top-level): đổi task source =
// đổi kind + config, state machine/tickets DB/PR pipeline không đổi (mục 11).
// Host seam truyền vào (orca.host.call storage.*) — main.mjs wired ở slice 2;
// enabled=false mặc định = mọi nhánh autonomy inert (mục 9).
export const AUTONOMY_KEY_PREFIX = 'team.chat.autonomy.'

export const TASK_SOURCE_KINDS = ['linear', 'jira', 'github-issues', 'github-projects']

export function autonomyKey(roomId) {
  return AUTONOMY_KEY_PREFIX + roomId
}

export function defaultAutonomySettings() {
  return {
    enabled: false,
    taskSource: { kind: 'linear', projectId: '', stateIds: [] },
    maxConcurrent: 1,
    lastSeenIssueAt: null,
  }
}

// Clamp cứng maxConcurrent 1–2 (mục 9); kind lạ rơi về 'linear'; stateIds phải
// mảng string; enabled coerce boolean. Giá trị rác → default, KHÔNG throw.
export function normalizeAutonomySettings(raw) {
  const d = defaultAutonomySettings()
  if (!raw || typeof raw !== 'object') return d
  const ts = raw.taskSource && typeof raw.taskSource === 'object' ? raw.taskSource : {}
  const kind = TASK_SOURCE_KINDS.includes(ts.kind) ? ts.kind : d.taskSource.kind
  const stateIds = Array.isArray(ts.stateIds) ? ts.stateIds.filter((s) => typeof s === 'string' && s.trim()) : []
  const mc = Number(raw.maxConcurrent)
  const maxConcurrent = Number.isFinite(mc) ? Math.min(2, Math.max(1, Math.round(mc))) : d.maxConcurrent
  return {
    enabled: raw.enabled === true,
    taskSource: {
      kind,
      projectId: typeof ts.projectId === 'string' ? ts.projectId.trim() : '',
      stateIds,
    },
    maxConcurrent,
    lastSeenIssueAt: typeof raw.lastSeenIssueAt === 'string' && raw.lastSeenIssueAt ? raw.lastSeenIssueAt : null,
  }
}

// Host fail / slot rỗng / JSON sai shape → default (autonomy inert, không crash).
export async function readAutonomySettings(host, roomId) {
  let raw = null
  try {
    raw = await host.call('storage.get', { key: autonomyKey(roomId) })
  } catch { /* host chết → default */ }
  // fix-settings-unwrap (CEO 14/11): host.call('storage.get') thật trả BỌC
  // {value: <giá trị>} — normalize wrapper trực tiếp đọc enabled=undefined
  // → false → poll skip room im lặng. Settings đã normalize luôn có field
  // enabled nên wrapper nhận biết bằng thiếu enabled + có value.
  if (raw && typeof raw === 'object' && raw.enabled === undefined && raw.value !== undefined) {
    raw = raw.value
  }
  return normalizeAutonomySettings(raw)
}

export async function writeAutonomySettings(host, roomId, settings) {
  const normalized = normalizeAutonomySettings(settings)
  await host.call('storage.set', { key: autonomyKey(roomId), value: normalized })
  return normalized
}
