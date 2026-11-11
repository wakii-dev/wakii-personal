// wakii.yaml team-chat config — parser subset + collector per-room worktree.
// Layer L0: (không deps nội bộ) ← registry (L2) import. Plugin KHÔNG import
// package 'yaml' (chỉ builtin node) — parser này chỉ hỗ trợ đúng shape schema:
//   team-chat:
//     agents: { <name>: { brief: <str>, role: <str>, provider: <str tùy chọn> } }
//     rooms: { <room>: { captain: <str>, default-agent/default-provider: <str tùy chọn> } }
// Section vắng/sai shape/YAML hỏng → null (caller fallback roster thường).
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Parse minimal YAML mapping (nested maps của scalar, comment #, quote đơn/kép
// trên value). Không hỗ trợ list/multi-line/anchor — đủ cho schema trên.
export function parseTeamChatYaml(source) {
  let doc
  try {
    doc = parseMiniYamlMapping(source)
  } catch {
    return null
  }
  const tc = doc && typeof doc === 'object' ? doc['team-chat'] : null
  return normalizeTeamChat(tc)
}

export function normalizeTeamChat(tc) {
  if (!tc || typeof tc !== 'object' || Array.isArray(tc)) return null
  // section vắng = {} (providers-only wakii.yaml hợp lệ); section SAI shape = null
  // agents: brief+role bắt buộc, provider tùy chọn (provider per member — CEO 9/11)
  const agents = scalarMapOfMaps(tc.agents ?? {}, ['brief', 'role', 'provider'], ['brief', 'role'])
  // rooms: captain bắt buộc; default-agent + default-provider tùy chọn (CEO 9/11)
  const rooms = scalarMapOfMaps(tc.rooms ?? {}, ['captain', 'default-agent', 'default-provider'], ['captain'])
  // providers: đủ 4 trường (tui bắt buộc — sai regex = dispatch vào shell trống, bug 1/11)
  const providers = scalarMapOfMaps(tc.providers ?? {}, ['cli', 'cmd', 'tui', 'install-hint'])
  if (!agents || !rooms || !providers) return null
  if (!Object.keys(agents).length && !Object.keys(rooms).length && !Object.keys(providers).length) return null
  return { agents, rooms, providers }
}

// { k: { fields… } } → { k: { chỉ fields cần } } — giá trị phải scalar string.
// fields sau optionalFrom là tùy chọn; sai shape → null.
function scalarMapOfMaps(v, fields, required = fields) {
  if (v === undefined) return null
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const out = {}
  for (const [key, entry] of Object.entries(v)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
    const item = {}
    for (const f of fields) {
      const val = entry[f]
      if (typeof val !== 'string' || !val.trim()) {
        if (required.includes(f)) return null
        continue
      }
      item[f] = val.trim()
    }
    out[key] = item
  }
  return out
}

function parseMiniYamlMapping(source) {
  const lines = String(source).split('\n').filter((l) => {
    const t = l.trim()
    return t && !t.startsWith('#')
  })
  const root = {}
  // stack của { indent, obj } — root tại indent -1
  const stack = [{ indent: -1, obj: root }]
  for (const line of lines) {
    const indent = line.match(/^ */)[0].length
    if (line.slice(indent).startsWith('\t')) throw new Error('tab indent')
    const body = line.trim()
    const m = body.match(/^([^:]+):\s*(.*)$/)
    if (!m) throw new Error('line không phải key: value')
    const key = unquote(m[1].trim())
    const rawVal = m[2].trim()
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) stack.pop()
    const parent = stack[stack.length - 1].obj
    if (rawVal === '' || rawVal === '{}' || rawVal === '[]') {
      if (rawVal === '[]') throw new Error('list không hỗ trợ')
      const child = {}
      parent[key] = child
      stack.push({ indent, obj: child })
    } else {
      parent[key] = unquote(rawVal)
    }
  }
  return root
}

function unquote(s) {
  // inline comment: cắt tại " #" đầu tiên NGOÀI quote (kể cả quote+comment cuối
  // 'x.md' # ghi chú — review P2 8/11), rồi strip quote.
  let q = null
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (q) {
      if (ch === q) q = null
      continue
    }
    if (ch === '"' || ch === "'") {
      q = ch
      continue
    }
    if (ch === '#' && i > 0 && /\s/.test(s[i - 1])) return unquote(s.slice(0, i).trimEnd())
  }
  if (s.length >= 2 && ((s[0] === '"' && s.endsWith('"')) || (s[0] === "'" && s.endsWith("'")))) {
    return s.slice(1, -1)
  }
  return s.trim()
}

// Đọc wakii.yaml team-chat từ 1 worktree — fail → null (best-effort).
export function readWorktreeTeamChat(worktree) {
  // Accept POSIX paths ('/') and Windows drive paths ('C:/', 'C:\')
  if (!worktree || typeof worktree !== 'string') return null
  const isAbsPath = worktree.startsWith('/') || /^[A-Za-z]:[/\\]/.test(worktree)
  if (!isAbsPath) return null
  let source
  try {
    source = readFileSync(join(worktree, 'wakii.yaml'), 'utf8')
  } catch {
    return null
  }
  return parseTeamChatYaml(source)
}

// Gom team-chat từ MỌI room có worktree trong rooms.json (multi-home: wakii.yaml
// của worktree room là nguồn). Merge map theo key (room/agent trùng → sau thắng).
// Cache theo sig [mtime rooms.json + mtime wakii.yaml từng room] — tick 2s rẻ.
let tcCache = { sig: '', at: 0, data: null }
export function collectTeamChatFromRooms(chatDir, now = Date.now()) {
  const roomsFile = join(chatDir, 'rooms.json')
  let st
  try {
    st = statSync(roomsFile)
  } catch {
    return null
  }
  let rooms
  try {
    rooms = JSON.parse(readFileSync(roomsFile, 'utf8'))
  } catch {
    return null
  }
  // sig gồm cả mtime từng yaml — file đổi là cache vỡ ngay, không chờ TTL.
  const sigs = [String(st.mtimeMs)]
  for (const e of Object.values(rooms)) {
    const wt = e && e.worktree
    if (typeof wt === 'string' && wt) {
      try {
        sigs.push(String(statSync(join(wt, 'wakii.yaml')).mtimeMs))
      } catch {
        sigs.push('-')
      }
    }
  }
  const sig = sigs.join('|')
  if (sig === tcCache.sig && now - tcCache.at < 20000) return tcCache.data
  const agents = {}
  const roomMap = {}
  const providerMap = {}
  for (const [, e] of Object.entries(rooms)) {
    const tc = readWorktreeTeamChat(e && e.worktree)
    if (!tc) continue
    Object.assign(agents, tc.agents)
    Object.assign(roomMap, tc.rooms)
    Object.assign(providerMap, tc.providers)
  }
  const data = Object.keys(agents).length || Object.keys(roomMap).length || Object.keys(providerMap).length
    ? { agents, rooms: roomMap, providers: providerMap }
    : null
  tcCache = { sig, at: now, data }
  return data
}
