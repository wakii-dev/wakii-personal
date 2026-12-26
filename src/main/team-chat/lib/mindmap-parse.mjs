// mindmap-parse — (d) parse file mindmap .wakii cho panel chat.
//
// Format (docs/mindmap.wakii): dòng đầu `# wakii-mindmap v1`, thụt lề
// 2 space/mức; dòng `#` là comment. Chịu luôn biến thể box-drawing captain
// hay viết tay (`├──`, `│   `, `└──`) — thuật toán mirror app decoder
// src/main/ipc/wakii-documents.ts (parseOutlineLine) — giữ lockstep 2 nơi.
//
// parseMindmap(path) → cây {text, depth, children[]} của node mức 0 đầu tiên,
// hoặc null khi file thiếu/rỗng/chỉ còn comment — KHÔNG throw.
import { readFileSync } from 'node:fs'

export function parseOutlineLine(line) {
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
      i += cell[0] ? cell[0].length : 0
      columns++
      sawBox = true
      continue
    }
    cell = rest.match(/^ {1,4}/)
    if (cell && /^[├└│|]/.test(rest.slice(cell[0] ? cell[0].length : 0))) {
      i += cell[0] ? cell[0].length : 0
      columns++
      continue
    }
    break
  }
  const rest = line.slice(i)
  const conn = rest.match(/^[├└][\u2500-]{0,3}[ \t]+/)
  if (conn || sawBox) {
    const text = (conn ? rest.slice(conn[0] ? conn[0].length : 0) : rest).trim()
    return text ? { depth: columns + (conn ? 1 : 0), text } : null
  }
  const text = rest.trim()
  if (!text) {
    return null
  }
  return { depth: Math.floor((rest.match(/^ */)[0] || '').length / 2), text }
}

export function parseMindmap(path, opts = {}) {
  let raw
  try {
    raw = (opts.readFileSync ?? defaultRead)(path)
  } catch {
    return null
  }
  if (typeof raw !== 'string' || raw.trim() === '') {
    return null
  }
  const roots = []
  const stack = []
  for (const line of raw.split(/\r?\n/)) {
    const parsed = parseOutlineLine(line)
    if (!parsed) {
      continue
    }
    const node = { text: parsed.text, depth: parsed.depth, children: [] }
    while (stack.length && stack.at(-1).depth >= parsed.depth) {
      stack.pop()
    }
    if (stack.length) {
      stack.at(-1).node.children.push(node)
    } else {
      roots.push(node)
    }
    stack.push({ depth: parsed.depth, node })
  }
  if (!roots.length) {
    return null
  }
  return roots.length === 1 ? roots[0] : { text: '', depth: -1, children: roots }
}

function defaultRead(path) {
  return readFileSync(path, 'utf8')
}
