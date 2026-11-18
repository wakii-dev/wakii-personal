// HOI-64 lint — workers DB block tách từ team-db.mjs (max-lines 600, move only).
export function upsertWorkerFull(db, pane, e) {
  const row = workerToRow(pane, e)
  db.prepare(`INSERT INTO workers (pane, name, room, provider, agent, worktree, task, run, dispatch, hired_at, ended_at, meta)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(pane) DO UPDATE SET name=excluded.name, room=excluded.room, provider=excluded.provider,
      agent=excluded.agent, worktree=excluded.worktree, task=excluded.task, run=excluded.run,
      dispatch=excluded.dispatch, hired_at=excluded.hired_at, ended_at=excluded.ended_at, meta=excluded.meta`).run(
    row.pane,
    row.name,
    row.room,
    row.provider,
    row.agent,
    row.worktree,
    row.task,
    row.run,
    row.dispatch,
    row.hired_at,
    row.ended_at,
    row.meta
  )
}

export function saveWorkersDb(db, reg, prune = false) {
  const seen = new Set()
  for (const [pane, e] of Object.entries(reg || {})) {
    if (!e || typeof e !== 'object' || !e.name) {
      continue
    }
    upsertWorkerFull(db, pane, e)
    seen.add(pane)
  }
  if (prune) {
    for (const row of db.prepare('SELECT pane FROM workers').all()) {
      if (!seen.has(row.pane)) {
        deleteWorker(db, row.pane)
      }
    }
  }
}

export function loadWorkersDb(db) {
  const out = {}
  for (const w of db.prepare('SELECT * FROM workers').all()) {
    let meta = {}
    try {
      meta = JSON.parse(w.meta || '{}')
    } catch {
      /* meta hỏng → bỏ qua */
    }
    out[w.pane] = {
      ...meta,
      name: w.name,
      room: w.room,
      provider: w.provider,
      agent: w.agent ?? meta.agent,
      worktree: w.worktree ?? meta.worktree,
      task: w.task ?? meta.task,
      run: w.run ?? meta.run,
      dispatch: w.dispatch ?? meta.dispatch,
      at: w.hired_at,
      endedAt: w.ended_at ?? meta.endedAt
    }
  }
  return out
}

// Seam trả GIÁ TRỊ (không callback) — DB hỏng trả fallback; dùng chỗ đọc 1 dòng.

// workers seam — REG entry {name, room, provider, agent, worktree, task,
// run, dispatch, at, endedAt, ...meta}.
function workerToRow(pane, e) {
  const { name, room, provider, agent, worktree, task, run, dispatch, at, endedAt, ...meta } =
    e || {}
  return {
    pane,
    name,
    room,
    provider: provider ?? 'claude',
    agent: agent ?? null,
    worktree: worktree ?? null,
    task: task ?? null,
    run: run ?? null,
    dispatch: dispatch ?? null,
    hired_at: at ?? Date.now(),
    ended_at: endedAt ?? null,
    meta: JSON.stringify(meta)
  }
}
