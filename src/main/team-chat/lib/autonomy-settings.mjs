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
    maxConcurrent: 6,
    lastSeenIssueAt: null,
    // HOI-25 slice 3 — watchdog rule (d): ngưỡng đứng ticket building/review
    // (ms). null = default 45' của watchdog. Số < 60000/rác → null (giả rác
    // không được phóng đại thành ngưỡng 0 = warn mọi tick).
    stallMs: null
  }
}

// Clamp cứng maxConcurrent 1–6 (mục 9 + HOI-27 default 6); kind lạ rơi về 'linear'; stateIds phải
// mảng string; enabled coerce boolean. Giá trị rác → default, KHÔNG throw.
export function normalizeAutonomySettings(raw) {
  const d = defaultAutonomySettings()
  if (!raw || typeof raw !== 'object') {
    return d
  }
  const ts = raw.taskSource && typeof raw.taskSource === 'object' ? raw.taskSource : {}
  const kind = TASK_SOURCE_KINDS.includes(ts.kind) ? ts.kind : d.taskSource.kind
  const stateIds = Array.isArray(ts.stateIds)
    ? ts.stateIds.filter((s) => typeof s === 'string' && s.trim())
    : []
  const mc = Number(raw.maxConcurrent)
  const maxConcurrent = Number.isFinite(mc)
    ? Math.min(6, Math.max(1, Math.round(mc)))
    : d.maxConcurrent
  const sm = Number(raw.stallMs)
  return {
    enabled: raw.enabled === true,
    taskSource: {
      kind,
      projectId: typeof ts.projectId === 'string' ? ts.projectId.trim() : '',
      stateIds
    },
    maxConcurrent,
    lastSeenIssueAt:
      typeof raw.lastSeenIssueAt === 'string' && raw.lastSeenIssueAt ? raw.lastSeenIssueAt : null,
    stallMs: Number.isFinite(sm) && sm >= 60_000 ? sm : null
  }
}

// Room id variant (quick-win CEO 14/11): key lệch sau sync DB giữa prod/dev
// (vd room 'orca' lưu key 'orca', dev đọc room 'orca-dev'). Quan hệ variant =
// chia sẻ prefix qua dấu '-'; key KHÔNG liên hệ không bao giờ được mượn.
function isVariantRoomId(candidateId, roomId) {
  if (candidateId === roomId) {
    return false
  } // exact đã thử ở trên
  return candidateId.startsWith(`${roomId}-`) || roomId.startsWith(`${candidateId}-`)
}

// Host fail / slot rỗng / JSON sai shape → default (autonomy inert, không crash).
export async function readAutonomySettings(host, roomId) {
  let raw = null
  try {
    raw = await host.call('storage.get', { key: autonomyKey(roomId) })
  } catch {
    /* host chết → default */
  }
  if (raw === null || raw === undefined) {
    // Exact miss → fallback prefix variant (1 lần, không đệ quy): quét keys,
    // mượn settings của room variant ngắn nhất. storage.keys fail → giữ default.
    try {
      const keys = await host.call('storage.keys')
      const list = Array.isArray(keys) ? keys : keys && Array.isArray(keys.keys) ? keys.keys : []
      const variant = list
        .filter((k) => typeof k === 'string' && k.startsWith(AUTONOMY_KEY_PREFIX))
        .map((k) => k.slice(AUTONOMY_KEY_PREFIX.length))
        .filter((id) => isVariantRoomId(id, roomId))
        .sort((a, b) => a.length - b.length)[0]
      if (variant) {
        raw = await host.call('storage.get', { key: autonomyKey(variant) })
      }
    } catch {
      /* keys không khả dụng → default */
    }
  }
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
