// HOI-33 slice 1 — brief quality gate: bắt brief dispatch đủ worktree/deadline/phạm vi/DONE-first.
// Dùng cho captain so brief trước khi dispatch; wiring vào team-orch do captain quyết (không đụng bin ở slice này).

const REQUIRED = [
  { code: 'worktree', ok: (t) => /\/Users\/|\/home\//.test(t) },
  { code: 'deadline', ok: (t) => /\d+\s*phút|deadline\s*\d+/i.test(t) },
  { code: 'phamvi', ok: (t) => /KHÔNG/.test(t) },
  { code: 'done-first', ok: (t) => /DONE/.test(t) },
]

export function checkBrief(text) {
  const t = String(text ?? '')
  const missing = REQUIRED.filter((r) => !r.ok(t)).map((r) => r.code)
  return { ok: missing.length === 0, missing }
}
