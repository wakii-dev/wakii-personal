// HOI-59 SF-1 Phase-B — pane publishers (workers/captain/projects) + orca
// runner seam. Tách khỏi team-chat-worker-publishers.ts (max-lines 300 cho
// .ts); publishers re-export giữ compat. Move-only từ commit port plugin
// registry.mjs publishers (workers 10s, projects 60s throttle parity).
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { resolveProjectsFocus } from './lib/projects-focus.mjs'
import { homeDir } from './lib/claude-root.mjs'
import { loadWorkersDb, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamChatStorageBridge } from './team-chat-protocol'
import type { TeamChatPublisherState } from './team-chat-worker-publishers'

const LIVE_PANES_TTL_MS = 20_000
const WORKERS_THROTTLE_MS = 10_000
const PROJECTS_THROTTLE_MS = 60_000

function execFileOrca(args: string[], timeoutMs = 15_000): Promise<string> {
  return new Promise((resolve) => {
    execFile(orcaBin(), args, { timeout: timeoutMs, env: orcaCliEnv() }, (error, stdout) =>
      resolve(error ? '' : stdout)
    )
  })
}

// Injectable so tests never hit the real orca CLI.
type OrcaRunner = (args: string[], timeoutMs?: number) => Promise<string>
let orcaRunner: OrcaRunner = execFileOrca
export function setOrcaRunner(runner: OrcaRunner): void {
  orcaRunner = runner
}

async function livePanes(state: TeamChatPublisherState): Promise<Set<string>> {
  if (Date.now() - state.livePanesCache.at < LIVE_PANES_TTL_MS) {
    return state.livePanesCache.panes
  }
  const panes = new Set<string>()
  try {
    const out = await orcaRunner(['terminal', 'list', '--json'])
    if (out) {
      for (const t of (JSON.parse(out).result.terminals ?? []) as { handle?: string }[]) {
        if (t.handle) {
          panes.add(t.handle)
        }
      }
    }
  } catch {
    // list fail → empty to let wake retry
  }
  state.livePanesCache = { at: Date.now(), panes }
  return panes
}

/** team.chat.workers — DB workers is the source (plugin registry.mjs:215-233). */
export async function publishWorkers(
  bridge: TeamChatStorageBridge,
  state: TeamChatPublisherState
): Promise<void> {
  if (Date.now() - state.workersAt < WORKERS_THROTTLE_MS) {
    return
  }
  state.workersAt = Date.now()
  try {
    const reg = withTeamDbVal(loadWorkersDb, {}) as Record<string, Record<string, unknown>>
    const live = await livePanes(state)
    const list = Object.entries(reg)
      .filter(([, e]) => e && e.name !== 'captain')
      .map(([pane, e]) => ({
        pane,
        name: e.name || pane,
        room: e.room || null,
        worktree: e.worktree || '',
        provider: e.provider || 'claude',
        live: live.has(pane)
      }))
    const sig = JSON.stringify(list)
    if (sig === state.workersSig) {
      return
    }
    state.workersSig = sig
    await bridge.set('team.chat.workers', JSON.parse(JSON.stringify(list)))
  } catch {
    // workers best-effort
  }
}

/** team.chat.captain — per-room online map (plugin main.mjs:1787-1804). */
export async function publishCaptain(
  bridge: TeamChatStorageBridge,
  state: TeamChatPublisherState,
  roomSet: Set<string>
): Promise<void> {
  try {
    const reg = withTeamDbVal(loadWorkersDb, {}) as Record<string, Record<string, unknown>>
    const entries = Object.entries(reg)
      .filter(([, e]) => e && e.name === 'captain')
      .map(([pane, e]) => ({ pane, room: e.room || null, worktree: e.worktree || '' }))
    const live = await livePanes(state)
    const byRoom: Record<string, { online: boolean; pane?: string; worktree?: string }> = {}
    for (const r of roomSet) {
      const hit = entries.find((c) => c.room === r && live.has(c.pane))
      byRoom[r] = hit
        ? { online: true, pane: hit.pane, worktree: String(hit.worktree || '') }
        : { online: false }
    }
    const sig = JSON.stringify(byRoom)
    if (sig === state.captainSig) {
      return
    }
    state.captainSig = sig
    await bridge.set('team.chat.captain', JSON.parse(JSON.stringify(byRoom)))
  } catch {
    // captain best-effort
  }
}

/** team.chat.projects — open workspaces for create-room (plugin registry.mjs:147-184).
 * Deviation vs plugin: workspace.readContext host call is not reachable from the
 * worker yet — focus falls back to the terminal heuristic (projects-focus). */
export async function publishProjects(
  bridge: TeamChatStorageBridge,
  state: TeamChatPublisherState
): Promise<void> {
  if (Date.now() - state.projectsAt < PROJECTS_THROTTLE_MS) {
    return
  }
  state.projectsAt = Date.now()
  try {
    const out = await orcaRunner(['worktree', 'list', '--json'])
    if (!out) {
      return
    }
    const wts = JSON.parse(out).result.worktrees as { path?: string }[]
    const items: { name: string; path: string }[] = []
    const seen = new Set<string>()
    for (const w of wts) {
      const p = String(w.path || '').replace(/\\/g, '/')
      if (!p.startsWith('/') && !/^[a-z]:/i.test(p)) {
        continue
      }
      const m = p.match(/\/workspaces\/([^/]+)\//)
      const name = m ? m[1] : p.split('/').findLast(Boolean) || p
      if (seen.has(name)) {
        continue
      }
      seen.add(name)
      items.push({ name, path: m ? p.slice(0, p.indexOf('/workspaces/')) : p })
    }
    let current = ''
    let currentPath = ''
    try {
      const tOut = await orcaRunner(['terminal', 'list', '--json'])
      const terms = tOut
        ? ((JSON.parse(tOut).result.terminals ?? []) as Record<string, unknown>[])
        : []
      const focus = resolveProjectsFocus(null, terms)
      current = focus.current
      currentPath = focus.currentPath
    } catch {
      // focus best-effort
    }
    const value = {
      current,
      currentPath,
      root: join(homeDir(), 'orca', 'workspaces').replace(/\\/g, '/'),
      items
    }
    const sig = JSON.stringify(value)
    if (sig === state.projectsSig) {
      return
    }
    state.projectsSig = sig
    await bridge.set('team.chat.projects', JSON.parse(JSON.stringify(value)))
  } catch {
    // projects best-effort
  }
}
