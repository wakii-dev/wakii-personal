// validate-wakii — (d) validate mindmap JSON schema v1 trước khi ghi file .wakii.
//
// Mirror schema viewer src/shared/wakii-mindmap-types.ts — contract viewer layout:
// node trung tâm (disc) phải id 'epic'. Trả {ok, errors[]} — KHÔNG throw.
const NODE_KINDS = ['epic', 'sf', 'task', 'step', 'area', 'file']
const NODE_STATES = ['pending', 'in-progress', 'done', 'blocked', 'complete']
const EDGE_RELS = ['contains', 'depends-on', 'flows-to', 'impacts', 'writes']

export function validateWakiiMindmap(obj) {
  const errors = []
  const push = (m) => errors.push(m)

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['root phải là object'] }
  }
  if (obj.wakiiMindmap !== 1) {push('wakiiMindmap phải === 1')}
  if (!obj.meta || typeof obj.meta !== 'object') {
    push('meta phải là object')
  } else {
    for (const f of ['story', 'generatedAt', 'generator']) {
      if (typeof obj.meta[f] !== 'string' || !obj.meta[f]) {push(`meta.${f} bắt buộc (string)`)}
    }
  }
  if (!Array.isArray(obj.nodes) || !obj.nodes.length) {push('nodes phải là array không rỗng')}
  if (!Array.isArray(obj.edges)) {push('edges phải là array')}

  const ids = new Set()
  for (const [i, n] of (obj.nodes || []).entries()) {
    const at = `nodes[${i}]`
    if (!n || typeof n !== 'object') { push(`${at} phải là object`); continue }
    if (!n.id || typeof n.id !== 'string') {push(`${at}.id bắt buộc (string)`)}
    else if (ids.has(n.id)) {push(`${at}.id trùng: '${n.id}'`)}
    else {ids.add(n.id)}
    if (!NODE_KINDS.includes(n.kind)) {push(`${at}.kind '${n.kind}' không hợp lệ (${NODE_KINDS.join('|')})`)}
    if (!n.title || typeof n.title !== 'string') {push(`${at}.title bắt buộc (string)`)}
    if (n.state !== undefined && !NODE_STATES.includes(n.state)) {push(`${at}.state '${n.state}' không hợp lệ (${NODE_STATES.join('|')})`)}
    if (n.kind === 'file' && (!n.path || typeof n.path !== 'string')) {push(`${at} kind=file cần path`)}
    if (n.kind === 'step' && (!n.detail || typeof n.detail !== 'string')) {push(`${at} kind=step cần detail`)}
  }
  for (const [i, e] of (obj.edges || []).entries()) {
    const at = `edges[${i}]`
    if (!e || typeof e !== 'object') { push(`${at} phải là object`); continue }
    if (!ids.has(e.from)) {push(`${at}.from '${e.from}' không trỏ node nào`)}
    if (!ids.has(e.to)) {push(`${at}.to '${e.to}' không trỏ node nào`)}
    if (!EDGE_RELS.includes(e.rel)) {push(`${at}.rel '${e.rel}' không hợp lệ (${EDGE_RELS.join('|')})`)}
  }
  if (!ids.has('epic')) {push("thiếu node id='epic' (contract viewer layout: disc trung tâm)")}
  for (const [i, ev] of (obj.evidence || []).entries()) {
    if (!ev || !ids.has(ev.node)) {push(`evidence[${i}].node '${ev?.node}' không trỏ node nào`)}
  }
  return { ok: errors.length === 0, errors }
}

export function validateWakiiFile(path) {
  let obj
  try {
    obj = JSON.parse(readFileSync(path, 'utf8'))
  } catch (err) {
    return { ok: false, errors: [`đọc/parse JSON fail: ${err.message}`] }
  }
  return validateWakiiMindmap(obj)
}

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// CLI: node validate-wakii.mjs <file.wakii> — exit 0 ok / 1 lỗi cụ thể.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = validateWakiiFile(process.argv[2])
  if (!res.ok) {
    console.error(res.errors.join('\n'))
    process.exit(1)
  }
  console.log(`OK ${process.argv[2]}`)
}
