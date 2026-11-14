#!/usr/bin/env node
// HOI-36 slice 1 — tin có kind + widget: chip duyệt trong panel
// (spec ~/.claude/chat/specs/hoi36-weaver.md):
//  - panel.html: tin có meta JSON nhúng {"kind":"approve","ref":...} → chip
//    "✅ Duyệt <ref>"; bấm chip gửi tin room "<ref> ok" qua postAs (pattern [HỎI]).
//  - tin không có kind → render như tin thường (không chip).
// Chạy: node tests/panel-hoi36-widgets-tests.mjs
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const testsDir = dirname(fileURLToPath(import.meta.url))
const PANEL = resolve(testsDir, '../panel.html')
const html = readFileSync(PANEL, 'utf8')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
const main = scripts[scripts.length - 1]

let fail = 0
const results = []
function t(name, fn) {
  try { fn(); results.push('PASS ' + name) }
  catch (e) { fail++; results.push('FAIL ' + name + ' — ' + e.message) }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert failed') }
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected)
  if (a !== b) throw new Error((msg || 'not equal') + ' — actual=' + a + ' expected=' + b)
}

function extractFn(name) {
  const sig = 'function ' + name + '('
  const i = main.indexOf(sig)
  if (i < 0) throw new Error('not found: ' + name)
  let depth = 0
  const j = main.indexOf('{', i)
  for (let k = j; k < main.length; k++) {
    if (main[k] === '{') depth++
    else if (main[k] === '}') { depth--; if (depth === 0) return main.slice(i, k + 1) }
  }
  throw new Error('unbalanced: ' + name)
}

// DOM stub đủ cho appendApproveChip: element có className/textContent/addEventListener/
// appendChild/disabled; click bắt sự kiện qua listeners.
function mkEl(tag) {
  const el = {
    tag, children: [], listeners: {}, className: '', textContent: '', disabled: false,
    type: '',
    appendChild(c) { el.children.push(c); return c },
    addEventListener(ev, fn) { (el.listeners[ev] = el.listeners[ev] || []).push(fn) },
    click() { (el.listeners.click || []).forEach(fn => fn()) },
    querySelectorAll() { return [] },
  }
  return el
}
function runAppendApproveChip(msgEls, posted, m) {
  const ctx = {
    document: { createElement: mkEl },
    postAs: (from, role, room, text) => posted.push({ from, role, room, text }),
    ceoName: 'Wakii',
    parseApproveMeta,
    approveReplyText,
  }
  vm.createContext(ctx)
  vm.runInContext(appendApproveChipSrc + '\nthis.__call = appendApproveChip', ctx, { filename: 'appendApproveChip.js' })
  ctx.__call(msgEls, m)
}

const parseApproveMetaSrc = extractFn('parseApproveMeta')
const approveReplyTextSrc = extractFn('approveReplyText')
const appendApproveChipSrc = extractFn('appendApproveChip')
const parseApproveMeta = vm.runInContext('(' + parseApproveMetaSrc + ')', vm.createContext({}), { filename: 'parseApproveMeta.js' })
const approveReplyText = vm.runInContext('(' + approveReplyTextSrc + ')', vm.createContext({}), { filename: 'approveReplyText.js' })

t('panel.html script parses (vm.Script)', () => {
  new vm.Script(main, { filename: 'panel-main.js' })
})

t('text có kind approve → parse ra {kind, ref}', () => {
  const meta = parseApproveMeta('xong slice 2 {"kind":"approve","ref":"HOI-32-s2"} cảm ơn')
  eq(meta, { kind: 'approve', ref: 'HOI-32-s2' })
})

t('không kind → parseApproveMeta null (tin thường, không chip)', () => {
  eq(parseApproveMeta('tin thường không có json'), null)
  eq(parseApproveMeta('{"kind":"other","ref":"X"}'), null)
  eq(parseApproveMeta(''), null)
})

t('bấm chip → postAs gửi đúng "<ref> ok" vào room của tin', () => {
  const posted = []
  const msg = mkEl('div')
  runAppendApproveChip(msg, posted, { text: '{"kind":"approve","ref":"PLAN-9"}', channel: 'orca' })
  const acts = msg.children[0]
  assert(acts && acts.children.length === 1, 'chip không render')
  const chip = acts.children[0]
  eq(chip.textContent, '✅ Duyệt PLAN-9')
  chip.click()
  eq(posted.length, 1)
  eq(posted[0].text, 'PLAN-9 ok')
  eq(posted[0].room, 'orca')
  eq(posted[0].role, 'owner')
  assert(chip.disabled === true, 'chip không tự khóa sau bấm')
  eq(chip.textContent, '→ đã duyệt ✓')
})

t('2 chip 2 ref không lẫn — mỗi tin chip riêng, ref riêng', () => {
  const posted = []
  const mk = (ref) => { const el = mkEl('div'); runAppendApproveChip(el, posted, { text: '{"kind":"approve","ref":"' + ref + '"}', channel: 'orca' }); return el }
  const a = mk('A-1'); const b = mk('B-2')
  const chipA = a.children[0].children[0], chipB = b.children[0].children[0]
  eq(chipA.textContent, '✅ Duyệt A-1')
  eq(chipB.textContent, '✅ Duyệt B-2')
  chipA.click()
  eq(posted.length, 1); eq(posted[0].text, 'A-1 ok')
  chipB.click()
  eq(posted.length, 2); eq(posted[1].text, 'B-2 ok')
})

t('wiring: dispatch render gọi appendApproveChip khi tin có meta approve', () => {
  assert(main.indexOf("parseApproveMeta(text)) appendApproveChip(msg, m)") >= 0,
    'dispatch không gọi appendApproveChip')
})

for (const r of results) console.log(r)
console.log(fail ? 'FAILED ' + fail : 'ALL PASS (' + results.length + ')')
process.exit(fail ? 1 : 0)
