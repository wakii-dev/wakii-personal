import { basename, extname } from 'node:path'
import type { WakiiFileOpenPayload } from '../../shared/wakii-file-open-payload'
import type {
  WakiiMindmap,
  WakiiMindmapEdge,
  WakiiMindmapNode
} from '../../shared/wakii-mindmap-types'

// Keep this module in sync with WAKII_FILE_EXTENSIONS in config/electron-builder.config.cjs
// and the .wakii ProgID block in config/nsis/orca-installer-hooks.nsh — a mismatch on either
// side leaves the association silently dead (the markdown rule of 4 places).

/** Input is untrusted: a larger file is rejected instead of parsed (schema v1 spec, cap 5MB). */
export const MAX_WAKII_DOCUMENT_BYTES = 5 * 1024 * 1024

export function isWakiiDocumentName(name: string): boolean {
  return extname(name).toLowerCase() === '.wakii'
}

export type WakiiMindmapValidation =
  | { ok: true; mindmap: WakiiMindmap }
  | { ok: false; reason: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Required-field table from schema v1 (spec 2026-09-27 §3) — nothing deeper. Structural
 * checks (duplicate ids, dangling edges, unknown enums) belong to the viewer's decoder.
 */
export function validateWakiiMindmapFile(value: unknown): WakiiMindmapValidation {
  if (!isRecord(value)) {
    return { ok: false, reason: 'document is not a JSON object' }
  }
  const document = value
  if (document.wakiiMindmap !== 1) {
    return { ok: false, reason: 'wakiiMindmap must be 1' }
  }
  if (!isRecord(document.meta)) {
    return { ok: false, reason: 'meta is missing' }
  }
  const meta = document.meta
  for (const field of ['story', 'generatedAt', 'generator']) {
    const fieldValue = meta[field]
    if (typeof fieldValue !== 'string' || fieldValue === '') {
      return { ok: false, reason: `meta.${field} is required` }
    }
  }
  if (!Array.isArray(document.nodes)) {
    return { ok: false, reason: 'nodes is missing' }
  }
  if (!document.nodes.some((node) => isNamedNode(node) && node.kind === 'epic')) {
    return { ok: false, reason: 'at least one epic node is required' }
  }
  for (const node of document.nodes) {
    if (!isNamedNode(node)) {
      return { ok: false, reason: 'every node requires id, kind, and title' }
    }
  }
  // Why edges is required here: the canonical kit decoder (story-mindmap --decode) treats a
  // missing edges[] as INVALID, and SF-3's renderer decoder keeps that rule.
  if (!Array.isArray(document.edges)) {
    return { ok: false, reason: 'edges is missing' }
  }
  for (const edge of document.edges) {
    if (!isNamedNode(edge, ['from', 'to', 'rel'])) {
      return { ok: false, reason: 'every edge requires from, to, and rel' }
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the table above verified every field the envelope type requires (wakiiMindmap=1, meta strings, node id/kind/title, edge from/to/rel); enum VALUES stay unchecked by design — the viewer drops unknown kinds via the kind filter and dangling edges via visibility (spec §8: no partial render).
  return { ok: true, mindmap: document as WakiiMindmap }
}

function isNamedNode(
  value: unknown,
  fields: readonly string[] = ['id', 'kind', 'title']
): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false
  }
  return fields.every((field) => {
    const fieldValue = value[field]
    return typeof fieldValue === 'string' && fieldValue !== ''
  })
}

/**
 * Kit room-mindmap outline — team-workflow `.wakii` files (header `# wakii-mindmap v1`)
 * are indented text, not schema-v1 JSON: plain 2 spaces per level, or the box-drawing
 * variant captains hand-write (`├──`, `│   `, `└──`). Mirrored in the kit parser
 * resources/plugins/launch/wakii.team-chat/kit/lib/mindmap-parse.mjs — keep in lockstep.
 */
const OUTLINE_HEADER_RE = /^#\s*wakii-mindmap\b/

type OutlineLine = { depth: number; text: string }

function parseOutlineLine(line: string): OutlineLine | null {
  if (!line.trim() || /^\s*#/.test(line)) {
    return null
  }
  let i = 0
  let columns = 0
  let sawBox = false
  for (;;) {
    const rest = line.slice(i)
    let cell = rest.match(/^[│|][ \u2500]{0,3}/)
    if (cell) {
      i += cell[0]?.length ?? 0
      columns++
      sawBox = true
      continue
    }
    cell = rest.match(/^ {1,4}/)
    if (cell && /^[├└│|]/.test(rest.slice(cell[0]?.length ?? 0))) {
      i += cell[0]?.length ?? 0
      columns++
      continue
    }
    break
  }
  const rest = line.slice(i)
  const conn = rest.match(/^[├└][\u2500-]{0,3}[ \t]+/)
  if (conn || sawBox) {
    const text = (conn ? rest.slice(conn[0]?.length ?? 0) : rest).trim()
    return text ? { depth: columns + (conn ? 1 : 0), text } : null
  }
  const text = rest.trim()
  if (!text) {
    return null
  }
  return { depth: Math.floor((rest.match(/^ */)?.[0]?.length ?? 0) / 2), text }
}

type OutlineTree = { text: string; children: OutlineTree[] }

/**
 * Converts an outline document to a schema-v1 graph: root → epic (id must be the
 * literal `epic` — computeLayout centers that id), level 1 → sf, level 2 → task,
 * deeper → step. Steps keep their true `contains` edge but carry the SF as `parent`
 * because the orbit layout only positions nodes parented to their SF. Returns null
 * when the content is not an outline (no header) or has no outline lines — the
 * caller then reports the JSON schema error as before.
 */
function decodeWakiiOutline(filePath: string, contents: string): WakiiFileOpenPayload | null {
  if (!OUTLINE_HEADER_RE.test(contents)) {
    return null
  }
  const lines: OutlineLine[] = []
  for (const raw of contents.split(/\r?\n/)) {
    const parsed = parseOutlineLine(raw)
    if (parsed) {
      lines.push(parsed)
    }
  }
  if (!lines.length) {
    return null
  }
  const roots: OutlineTree[] = []
  const stack: { depth: number; node: OutlineTree }[] = []
  for (const line of lines) {
    const node: OutlineTree = { text: line.text, children: [] }
    while (stack.length && (stack.at(-1)?.depth ?? -1) >= line.depth) {
      stack.pop()
    }
    const parent = stack.at(-1)
    if (parent) {
      parent.node.children.push(node)
    } else {
      roots.push(node)
    }
    stack.push({ depth: line.depth, node })
  }
  const multiRoot = roots.length > 1
  const epicTitle = multiRoot ? basename(filePath, extname(filePath)) : (roots[0]?.text ?? '')
  const branches = multiRoot ? roots : (roots[0]?.children ?? [])
  const nodes: WakiiMindmapNode[] = [{ id: 'epic', kind: 'epic', title: epicTitle }]
  const edges: WakiiMindmapEdge[] = []
  let nextId = 1
  branches.forEach((branch, branchIndex) => {
    const sfId = `n${nextId++}`
    nodes.push({
      id: sfId,
      kind: 'sf',
      title: branch.text,
      tier: Math.min(branchIndex, 2),
      parent: 'epic'
    })
    edges.push({ from: 'epic', to: sfId, rel: 'contains' })
    const visit = (node: OutlineTree, depth: number, edgeFrom: string): void => {
      const id = `n${nextId++}`
      nodes.push({ id, kind: depth === 2 ? 'task' : 'step', title: node.text, parent: sfId })
      edges.push({ from: edgeFrom, to: id, rel: 'contains' })
      for (const child of node.children) {
        visit(child, depth + 1, id)
      }
    }
    for (const child of branch.children) {
      visit(child, 2, sfId)
    }
  })
  const mindmap: WakiiMindmap = {
    wakiiMindmap: 1,
    meta: {
      story: basename(filePath, extname(filePath)),
      generatedAt: new Date().toISOString(),
      generator: 'wakii-outline-import'
    },
    nodes,
    edges
  }
  const validation = validateWakiiMindmapFile(mindmap)
  if (!validation.ok) {
    return null
  }
  return { path: filePath, mindmap }
}

/**
 * Validates already-read `.wakii` contents. Never throws: every failure becomes the payload's
 * error half so the renderer always receives a per-file verdict. The caller owns the fs read
 * and must size-cap it BEFORE reading (see resolveOpenedWakiiFiles); the byteLength re-check
 * below only covers growth between the caller's stat and read.
 */
export function decodeWakiiContents(filePath: string, contents: string): WakiiFileOpenPayload {
  if (Buffer.byteLength(contents, 'utf8') > MAX_WAKII_DOCUMENT_BYTES) {
    return wakiiFileError(filePath, 'too-large', `File exceeds ${MAX_WAKII_DOCUMENT_BYTES} bytes`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(contents)
  } catch (error) {
    const outline = decodeWakiiOutline(filePath, contents)
    if (outline) {
      return outline
    }
    return wakiiFileError(
      filePath,
      'schema',
      error instanceof Error ? error.message : String(error)
    )
  }
  const validation = validateWakiiMindmapFile(parsed)
  if (!validation.ok) {
    return wakiiFileError(filePath, 'schema', validation.reason)
  }
  return { path: filePath, mindmap: validation.mindmap }
}

function wakiiFileError(
  filePath: string,
  code: 'io' | 'schema' | 'too-large',
  message: string
): WakiiFileOpenPayload {
  return { path: filePath, error: { code, message } }
}
