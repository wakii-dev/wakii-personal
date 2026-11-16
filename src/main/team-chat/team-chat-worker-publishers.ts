// HOI-59 SF-1 Phase-B — slot publishers for captain/workers/projects/roomStatus.
// Ported from resources/plugins/launch/wakii.team-chat (registry.mjs publishers,
// main.mjs captain-status ~1787-1804 + publishRoomStatus ~1340-1410) with the
// plugin host API replaced by the injectable storage bridge. Throttles mirror
// the plugin (workers 10s, projects 60s, linear try 60s) so tick cadence stays
// cheap. Electron-free: reached by the worker entry.
import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { orcaBin, orcaCliEnv } from './lib/orca-cli-bin.mjs'
import { resolveProjectsFocus } from './lib/projects-focus.mjs'
import { linearState } from './lib/linear-state.mjs'
import { parseMindmap } from './lib/mindmap-parse.mjs'
import { readAutonomySettings } from './lib/autonomy-settings.mjs'
import { homeDir } from './lib/claude-root.mjs'
import { loadWorkersDb, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamChatStorageBridge } from './team-chat-protocol'

const MINDMAP_MAX_NODES = 400
const LIVE_PANES_TTL_MS = 20_000
const WORKERS_THROTTLE_MS = 10_000
const PROJECTS_THROTTLE_MS = 60_000
const LINEAR_TRY_TTL_MS = 60_000

type RoomMeta = Record<string, unknown>

export type TeamChatPublisherState = {
  livePanesCache: { at: number; panes: Set<string> }
  workersAt: number
  projectsAt: number
  captainSig: string
  workersSig: string
  projectsSig: string
  roomStatusSig: string
  linearTry: Map<string, { at: number; value: unknown }>
}

export function createTeamChatPublisherState(): TeamChatPublisherState {
  return {
    livePanesCache: { at: 0, panes: new Set() },
    workersAt: 0,
    projectsAt: 0,
    captainSig: '',
    workersSig: '',
    projectsSig: '',
    roomStatusSig: '',
    linearTry: new Map()
  }
}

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
      for (const t of (JSON.parse(out).result.terminals ?? []) as Array<{ handle?: string }>) {
        if (t.handle) panes.add(t.handle)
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
  if (Date.now() - state.workersAt < WORKERS_THROTTLE_MS) return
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
    if (sig === state.workersSig) return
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
    if (sig === state.captainSig) return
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
  if (Date.now() - state.projectsAt < PROJECTS_THROTTLE_MS) return
  state.projectsAt = Date.now()
  try {
    const out = await orcaRunner(['worktree', 'list', '--json'])
    if (!out) return
    const wts = JSON.parse(out).result.worktrees as Array<{ path?: string }>
    const items: Array<{ name: string; path: string }> = []
    const seen = new Set<string>()
    for (const w of wts) {
      const p = String(w.path || '').replace(/\\/g, '/')
      if (!p.startsWith('/') && !/^[a-z]:/i.test(p)) continue
      const m = p.match(/\/workspaces\/([^/]+)\//)
      const name = m ? m[1] : p.split('/').filter(Boolean).slice(-1)[0] || p
      if (seen.has(name)) continue
      seen.add(name)
      items.push({ name, path: m ? p.slice(0, p.indexOf('/workspaces/')) : p })
    }
    let current = ''
    let currentPath = ''
    try {
      const tOut = await orcaRunner(['terminal', 'list', '--json'])
      const terms = tOut ? ((JSON.parse(tOut).result.terminals ?? []) as Array<Record<string, unknown>>) : []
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
    if (sig === state.projectsSig) return
    state.projectsSig = sig
    await bridge.set('team.chat.projects', JSON.parse(JSON.stringify(value)))
  } catch {
    // projects best-effort
  }
}

function linearIdentifierOf(v: unknown): string {
  const s = v && typeof v === 'object' ? ((v as { identifier?: unknown; key?: unknown }).identifier || (v as { key?: unknown }).key || '') : v
  if (typeof s !== 'string') return ''
  const m = s.match(/([A-Z][A-Z0-9]+-\d+)/)
  return m ? m[1] : ''
}

type MindmapNode = { text?: string; depth?: number; children?: MindmapNode[] }

function capMindmapTree(node: MindmapNode | null, counter: { n: number }): unknown {
  if (!node || counter.n >= MINDMAP_MAX_NODES) return null
  counter.n++
  return {
    text: node.text,
    depth: node.depth,
    children: (node.children || []).map((c) => capMindmapTree(c, counter)).filter(Boolean)
  }
}

function roomStatusPassthrough(
  allowlist: { passthrough?: Array<{ file: string; fields?: string[] }> } | null,
  room: string,
  readRaw: (p: string) => string | null,
  baseDir: string
): Record<string, unknown> | null {
  const out: Record<string, unknown> = {}
  for (const s of allowlist?.passthrough ?? []) {
    const rel = String(s.file).replaceAll('{room}', room)
    const raw = readRaw(baseDir ? join(baseDir, rel) : rel)
    if (raw == null) continue
    let info: Record<string, unknown>
    try {
      info = JSON.parse(raw)
    } catch {
      continue
    }
    for (const f of s.fields ?? []) {
      const v = info?.[f]
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) out[f] = v
    }
  }
  return Object.keys(out).length ? out : null
}

function autonomyFieldWithLastPoll(
  passAutonomy: unknown,
  lastPollAt: number,
  settings: Record<string, unknown> | null
): Record<string, unknown> | null {
  const base = passAutonomy && typeof passAutonomy === 'object' && !Array.isArray(passAutonomy)
    ? (passAutonomy as Record<string, unknown>)
    : {}
  const s = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : null
  if (!s) {
    if (typeof lastPollAt === 'number' && lastPollAt > 0) return { ...base, lastPollAt }
    return Object.keys(base).length ? { ...base } : null
  }
  const taskSource = s.taskSource as { stateIds?: unknown } | undefined
  const out: Record<string, unknown> = {
    ...base,
    enabled: s.enabled === true,
    scopeCount: Array.isArray(taskSource?.stateIds) ? taskSource.stateIds.length : 0
  }
  if (typeof lastPollAt === 'number' && lastPollAt > 0) out.lastPollAt = lastPollAt
  return out
}

const ROOM_STATUS_ALLOWLIST_DEFAULT = {
  passthrough: [{ file: 'room-info/{room}.json', fields: ['release'] }]
}

/** team.chat.roomStatus — linear/mindmap/tcGate/passthrough/autonomy subset
 * (plugin main.mjs:1340-1410). Deviation vs plugin: autonomy extras (tickets,
 * polls, rateLimit) omitted — autonomy-poll state lives with the plugin until SF-3. */
export async function publishRoomStatus(
  bridge: TeamChatStorageBridge,
  state: TeamChatPublisherState,
  roomSet: Set<string>,
  roomsReg: Record<string, RoomMeta>,
  chatDir: string
): Promise<void> {
  const rawCache: Record<string, string | null> = {}
  const readRaw = (p: string): string | null => {
    if (!(p in rawCache)) {
      try {
        rawCache[p] = readFileSync(p, 'utf8')
      } catch {
        rawCache[p] = null
      }
    }
    return rawCache[p]
  }
  const byRoom: Record<string, Record<string, unknown>> = {}
  for (const r of roomSet) {
    const meta = roomsReg[r] ?? {}
    const rawInfo = readRaw(join(chatDir, 'room-info', r + '.json'))
    let info: Record<string, unknown> | null = null
    if (rawInfo != null) {
      try {
        info = JSON.parse(rawInfo)
      } catch {
        // room without room-info
      }
    }
    const issueId = linearIdentifierOf(meta.linearIssue) || (info ? linearIdentifierOf(info.linearIssue) : '')
    let lin: unknown = null
    if (issueId) {
      const t = state.linearTry.get(issueId)
      const cached = t && Date.now() - t.at < LINEAR_TRY_TTL_MS
        ? (t.value as { state?: string } | null)
        : null
      if (cached && cached.state === 'unavailable') {
        lin = cached
      } else {
        lin = linearState(issueId)
        state.linearTry.set(issueId, { at: Date.now(), value: lin })
      }
    }
    let mm: { path: string; tree: unknown } | null = null
    const mmRaw = meta.mindmap || (info && info.mindmap && (info.mindmap as { path?: string }).path) || ''
    if (mmRaw) {
      let p = String(mmRaw)
      if (!p.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(p)) p = join(String(meta.worktree ?? ''), p)
      const tree = parseMindmap(p) as MindmapNode | null
      if (tree) mm = { path: p, tree: capMindmapTree(tree, { n: 0 }) }
    }
    const g = info && info.tcGate && typeof info.tcGate === 'object'
      ? (info.tcGate as Record<string, unknown>)
      : null
    const tcGate = g
      ? {
          state: String(g.state ?? g.status ?? ''),
          commit: String(g.commit ?? g.baseline ?? ''),
          at: String(g.at ?? g.checkedAt ?? '')
        }
      : null
    const pass = roomStatusPassthrough(ROOM_STATUS_ALLOWLIST_DEFAULT, r, readRaw, chatDir)
    const stAu = await readAutonomySettings(bridgeAsHost(bridge), r).catch(() => null)
    const auField = autonomyFieldWithLastPoll(
      stAu && typeof stAu === 'object' ? (stAu as Record<string, unknown>).autonomy : null,
      0,
      stAu && typeof stAu === 'object' ? (stAu as Record<string, unknown>) : null
    )
    if (lin || mm || tcGate || pass || auField) {
      byRoom[r] = {
        ...(lin ? { linear: lin } : {}),
        ...(mm ? { mindmap: mm } : {}),
        ...(tcGate ? { tcGate } : {}),
        ...(pass ?? {}),
        ...(auField ? { autonomy: auField } : {})
      }
    }
  }
  const sig = JSON.stringify(byRoom)
  if (sig === state.roomStatusSig) return
  state.roomStatusSig = sig
  try {
    await bridge.set('team.chat.roomStatus', JSON.parse(JSON.stringify(byRoom)))
  } catch {
    // over-cap: keep the last good slot
  }
}

/** Host shim so the verbatim autonomy-settings lib reads through the bridge. */
function bridgeAsHost(bridge: TeamChatStorageBridge): {
  call: (method: string, args?: unknown) => Promise<unknown>
} {
  return {
    call: async (method, args) => {
      if (method === 'storage.get') {
        return bridge.get(((args as { key?: string }) ?? {}).key ?? '')
      }
      if (method === 'storage.keys') {
        return bridge.keys()
      }
      return null
    }
  }
}

/** Room set from DB rooms + tail channels (plugin main.mjs:1789-1794). */
export function buildRoomSet(
  roomsReg: Record<string, RoomMeta>,
  tail: string[]
): Set<string> {
  const roomSet = new Set(
    Object.keys(roomsReg).filter((r) => roomsReg[r].status !== 'deleted')
  )
  for (const line of tail) {
    try {
      const ch = (JSON.parse(line) as { channel?: string }).channel
      if (ch && !(roomsReg[ch] && roomsReg[ch].status === 'deleted')) roomSet.add(ch)
    } catch {
      // skip broken line
    }
  }
  return roomSet
}
