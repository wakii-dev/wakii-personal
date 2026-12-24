// (tk_99722942b8/V1 — Visible Execution Model) Brain routing: epic mới →
// spawn worker pane vào epic room qua team-orch worker-start. Inject session
// CHỈ còn cho quyết định (gate/escalation) — execution nhìn thấy được trong room.
// Pure builder + runner tách nhau: test inject runner fake, không spawn pane thật.
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** argv cho team-orch worker-start — mutation qua bin fence (contract mục c). */
export function workerStartArgs({ epicRoom, worktree, brief, agent = 'claude' }) {
  return [
    'worker-start',
    '--room', epicRoom,
    '--worktree', worktree,
    '--prompt', brief,
    '--agent', agent,
    '--background',
  ]
}

/** Bin team-orch: sibling bin/ của lib này (kit source + bản install cùng layout). */
function teamOrchBin(binPath) {
  if (binPath) return binPath
  return join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'team-orch')
}

/** Spawn worker pane vào epic room (nền qua --background, không chặn turn).
 *  Lỗi spawn → throw (caller log + tick sau thử lại). */
export async function spawnEpicWorker({ epicRoom, worktree, brief, agent = 'claude', binPath } = {}) {
  const argv = workerStartArgs({ epicRoom, worktree, brief, agent })
  const proc = spawn(teamOrchBin(binPath), argv, {
    stdio: 'ignore',
    detached: true,
  })
  proc.unref()
  return { argv }
}
