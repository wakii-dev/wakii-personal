import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { linearState } from './lib/linear-state.mjs'
import { parseMindmap } from './lib/mindmap-parse.mjs'
import { withTeamDbVal } from './lib/team-db.mjs'
import { readBuiltinAutonomySettings } from './builtin-autonomy-settings'
import type { TeamChatStorageBridge } from './team-chat-protocol'

// Pane publishers sống ở team-chat-worker-publishers-panes.ts (max-lines) —
// re-export giữ compat cho tick + tests (setOrcaRunner seam gồm module-level
// runner var — cùng module instance với publishWorkers/publishProjects).
export {
  setOrcaRunner,
  publishWorkers,
  publishCaptain,
  publishProjects
} from './team-chat-worker-publishers-panes'

const MINDMAP_MAX_NODES = 400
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

function linearIdentifierOf(v: unknown): string {
  const s =
    v && typeof v === 'object'
      ? (v as { identifier?: unknown; key?: unknown }).identifier ||
        (v as { key?: unknown }).key ||
        ''
      : v
  if (typeof s !== 'string') {
    return ''
  }
  const m = s.match(/([A-Z][A-Z0-9]+-\d+)/)
  return m ? m[1] : ''
}

type MindmapNode = { text?: string; depth?: number; children?: MindmapNode[] }

function capMindmapTree(node: MindmapNode | null, counter: { n: number }): unknown {
  if (!node || counter.n >= MINDMAP_MAX_NODES) {
    return null
  }
  counter.n++
  return {
    text: node.text,
    depth: node.depth,
    children: (node.children || []).map((c) => capMindmapTree(c, counter)).filter(Boolean)
  }
}

function roomStatusPassthrough(
  allowlist: { passthrough?: { file: string; fields?: string[] }[] } | null,
  room: string,
  readRaw: (p: string) => string | null,
  baseDir: string
): Record<string, unknown> | null {
  const out: Record<string, unknown> = {}
  for (const s of allowlist?.passthrough ?? []) {
    const rel = String(s.file).replaceAll('{room}', room)
    const raw = readRaw(baseDir ? join(baseDir, rel) : rel)
    if (raw == null) {
      continue
    }
    let info: Record<string, unknown>
    try {
      info = JSON.parse(raw)
    } catch {
      continue
    }
    for (const f of s.fields ?? []) {
      const v = info?.[f]
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) {
        out[f] = v
      }
    }
  }
  return Object.keys(out).length ? out : null
}

function autonomyFieldWithLastPoll(
  passAutonomy: unknown,
  lastPollAt: number,
  settings: Record<string, unknown> | null
): Record<string, unknown> | null {
  const base =
    passAutonomy && typeof passAutonomy === 'object' && !Array.isArray(passAutonomy)
      ? (passAutonomy as Record<string, unknown>)
      : {}
  const s = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : null
  if (!s) {
    if (typeof lastPollAt === 'number' && lastPollAt > 0) {
      return { ...base, lastPollAt }
    }
    return Object.keys(base).length ? { ...base } : null
  }
  const taskSource = s.taskSource as { stateIds?: unknown } | undefined
  const out: Record<string, unknown> = {
    ...base,
    enabled: s.enabled === true,
    scopeCount: Array.isArray(taskSource?.stateIds) ? taskSource.stateIds.length : 0
  }
  if (typeof lastPollAt === 'number' && lastPollAt > 0) {
    out.lastPollAt = lastPollAt
  }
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
    const rawInfo = readRaw(join(chatDir, 'room-info', `${r}.json`))
    let info: Record<string, unknown> | null = null
    if (rawInfo != null) {
      try {
        info = JSON.parse(rawInfo)
      } catch {
        // room without room-info
      }
    }
    const issueId =
      linearIdentifierOf(meta.linearIssue) || (info ? linearIdentifierOf(info.linearIssue) : '')
    let lin: unknown = null
    if (issueId) {
      const t = state.linearTry.get(issueId)
      const cached =
        t && Date.now() - t.at < LINEAR_TRY_TTL_MS ? (t.value as { state?: string } | null) : null
      if (cached && cached.state === 'unavailable') {
        lin = cached
      } else {
        lin = linearState(issueId)
        state.linearTry.set(issueId, { at: Date.now(), value: lin })
      }
    }
    let mm: { path: string; tree: unknown } | null = null
    const mmRaw =
      meta.mindmap || (info && info.mindmap && (info.mindmap as { path?: string }).path) || ''
    if (mmRaw) {
      let p = String(mmRaw)
      if (!p.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(p)) {
        p = join(String(meta.worktree ?? ''), p)
      }
      const tree = parseMindmap(p) as MindmapNode | null
      if (tree) {
        mm = { path: p, tree: capMindmapTree(tree, { n: 0 }) }
      }
    }
    const g =
      info && info.tcGate && typeof info.tcGate === 'object'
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
    // Captain online (bug 18/11 — card "chưa có online" cần captain/state từ
    // DB workers; adopt/release builtin cập nhật row, publisher soi row).
    const capRow = withTeamDbVal(
      (db: { prepare: (sql: string) => { get: (...p: unknown[]) => unknown } }) =>
        db
          .prepare(
            "SELECT pane FROM workers WHERE name = 'captain' AND room = ? AND ended_at IS NULL AND hired_at > ? ORDER BY hired_at DESC LIMIT 1"
          )
          .get(r, Date.now() - 24 * 60 * 60_000),
      null as { pane?: unknown } | null
    )
    const captainPane = capRow && typeof capRow.pane === 'string' ? capRow.pane : ''
    const stAu = await readBuiltinAutonomySettings(r).catch(() => null)
    const auField = autonomyFieldWithLastPoll(
      stAu && typeof stAu === 'object' ? (stAu as Record<string, unknown>).autonomy : null,
      0,
      stAu && typeof stAu === 'object' ? (stAu as Record<string, unknown>) : null
    )
    if (lin || mm || tcGate || pass || auField || captainPane) {
      byRoom[r] = {
        ...(lin ? { linear: lin } : {}),
        ...(mm ? { mindmap: mm } : {}),
        ...(tcGate ? { tcGate } : {}),
        ...pass,
        ...(auField ? { autonomy: auField } : {}),
        ...(captainPane ? { captain: captainPane, state: 'adopt' } : {})
      }
    }
  }
  const sig = JSON.stringify(byRoom)
  if (sig === state.roomStatusSig) {
    return
  }
  state.roomStatusSig = sig
  try {
    await bridge.set('team.chat.roomStatus', JSON.parse(JSON.stringify(byRoom)))
  } catch {
    // over-cap: keep the last good slot
  }
}

/** Room set from DB rooms + tail channels (plugin main.mjs:1789-1794). */
export function buildRoomSet(roomsReg: Record<string, RoomMeta>, tail: string[]): Set<string> {
  const roomSet = new Set(Object.keys(roomsReg).filter((r) => roomsReg[r].status !== 'deleted'))
  for (const line of tail) {
    try {
      const ch = (JSON.parse(line) as { channel?: string }).channel
      if (ch && !(roomsReg[ch] && roomsReg[ch].status === 'deleted')) {
        roomSet.add(ch)
      }
    } catch {
      // skip broken line
    }
  }
  return roomSet
}
