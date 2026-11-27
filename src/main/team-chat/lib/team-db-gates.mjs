// team-chat plan-gate (HOI-56) — tách khỏi team-db.mjs (max-lines 600 cho
// .mjs); team-db.mjs re-export giữ compat. Move-only.

// ── Plan-gate (HOI-56): gate row = nguồn sự thật duy nhất cho hook chặn ghi ──
// createPlanGate → pending · approvePlanGate → approved · latestGateForWorktree
// = câu query hook dùng (gate MỚI NHẤT theo worktree — approve gate cũ không
// mở lane sau khi worker post plan mới).
export function createPlanGate(
  db,
  { worktree, pane, task, room, plan, createdBy, nowMs = Date.now() }
) {
  if (!worktree) {
    throw new Error('createPlanGate: worktree bắt buộc')
  }
  const id = `pg-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  db.prepare(
    `INSERT INTO gates (id, kind, worktree, pane, task, room, status, plan, created_by, created_at)
     VALUES (?, 'plan', ?, ?, ?, ?, 'pending', ?, ?, ?)`
  ).run(
    id,
    worktree,
    pane ?? null,
    task ?? null,
    room ?? null,
    plan ?? null,
    createdBy ?? null,
    nowMs
  )
  return latestGateById(db, id)
}

export function latestGateById(db, id) {
  return db.prepare('SELECT * FROM gates WHERE id = ?').get(id) ?? null
}

export function latestGateForWorktree(db, worktree) {
  return (
    db
      .prepare(
        'SELECT * FROM gates WHERE worktree = ? ORDER BY created_at DESC, rowid DESC LIMIT 1'
      )
      .get(worktree) ?? null
  )
}

export function approvePlanGate(db, id, nowMs = Date.now()) {
  return (
    db
      .prepare(
        `UPDATE gates SET status = 'approved', resolved_at = ? WHERE id = ? AND kind = 'plan'`
      )
      .run(nowMs, id).changes > 0
  )
}
