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
    get firstChild() { return el.children[0] || null },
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

// ── HOI-36 slice 2: gallery + form ──
function runAppend(msgEls, posted, m, fnName, deps) {
  const ctx = {
    document: {
      createElement: mkEl,
      getElementById: (id) => (deps && deps.byId && deps.byId[id]) || null,
    },
    postAs: (from, role, room, text) => posted.push({ from, role, room, text }),
    ceoName: 'Wakii',
    extractWidgetMeta,
  }
  for (const [k, v] of Object.entries(deps || {})) if (k !== 'byId') ctx[k] = v
  vm.createContext(ctx)
  vm.runInContext(extractFn(fnName) + '\nthis.__call = ' + fnName, ctx, { filename: fnName + '.js' })
  ctx.__call(msgEls, m)
}

const extractWidgetMetaSrc = extractFn('extractWidgetMeta')
const extractWidgetMeta = vm.runInContext('(' + extractWidgetMetaSrc + ')', vm.createContext({}), { filename: 'p.js' })
const parseGalleryMeta = vm.runInContext('(' + extractFn('parseGalleryMeta') + ')', vm.createContext({ extractWidgetMeta }), { filename: 'p.js' })
const parseFormMeta = vm.runInContext('(' + extractFn('parseFormMeta') + ')', vm.createContext({ extractWidgetMeta }), { filename: 'p.js' })

t('slice2 — gallery: 4 urls → 4 thumbnail, click mở evLightbox', () => {
  const urls = ['https://a/1.png', 'https://b/2.png', 'https://c/3.png', 'https://d/4.png']
  const posted = []
  const lb = mkEl('div'); lb.style = {}; lb.appendChild(mkEl('img')) // evLightbox thật có <img> con
  const msg = mkEl('div')
  runAppend(msg, posted, { text: 'ảnh đây {"kind":"gallery","urls":' + JSON.stringify(urls) + '}', channel: 'orca' }, 'appendGalleryMeta', { byId: { evLightbox: lb }, parseGalleryMeta })
  const box = msg.children[0]
  assert(box.children.length === 4, 'không đủ 4 thumbnail: ' + box.children.length)
  assert(box.children.every(c => c.tag === 'img' && c.className === 'g-thumb'), 'thumbnail sai')
  box.children[2].click()
  assert(lb.style.display === 'flex', 'lightbox không mở')
  eq(lb.firstChild.src, urls[2])
})

t('slice2 — gallery: 2 urls → 2 thumbnail; >4 urls cắt còn 4', () => {
  const two = parseGalleryMeta('{"kind":"gallery","urls":["https://x/1.png","https://x/2.png"]}')
  eq(two.urls.length, 2)
  const five = parseGalleryMeta('{"kind":"gallery","urls":' + JSON.stringify([
    'https://x/1.png', 'https://x/2.png', 'https://x/3.png', 'https://x/4.png', 'https://x/5.png']) + '}')
  eq(five.urls.length, 4)
})

t('slice2 — form: render question + option chips', () => {
  const posted = []
  const msg = mkEl('div')
  runAppend(msg, posted, { text: '{"kind":"form","ref":"F-7","question":"Chọn hướng?","options":["A nhanh","B gọn"]}', channel: 'orca' }, 'appendFormMeta', { parseFormMeta, formReplyText: vm.runInContext('(' + extractFn('formReplyText') + ')', vm.createContext({}), { filename: 'p.js' }) })
  const box = msg.children[0]
  eq(box.children[0].textContent, 'Chọn hướng?')
  const opts = box.children[1]
  eq(opts.children.length, 2)
  eq(opts.children[0].textContent, 'A nhanh')
  eq(opts.children[1].textContent, 'B gọn')
  eq(parseFormMeta('{"kind":"form","ref":"","options":["x"]}'), null)
  eq(parseFormMeta('{"kind":"form","ref":"F","options":[]}'), null)
})

t('slice2 — bấm option → gửi đúng "<ref> <option>", bấm lại không gửi thêm', () => {
  const posted = []
  const msg = mkEl('div')
  runAppend(msg, posted, { text: '{"kind":"form","ref":"F-7","question":"q","options":["A","B"]}', channel: 'orca' }, 'appendFormMeta', { parseFormMeta, formReplyText: vm.runInContext('(' + extractFn('formReplyText') + ')', vm.createContext({}), { filename: 'p.js' }) })
  const opts = msg.children[0].children[1]
  opts.children[1].click()
  eq(posted.length, 1)
  eq(posted[0].text, 'F-7 B')
  eq(posted[0].room, 'orca')
  eq(posted[0].role, 'owner')
  assert(opts.children[1].disabled === true, 'option không khóa sau bấm')
  opts.children[0].click()
  eq(posted.length, 1, 'bấm option khác vẫn gửi thêm')
})

t('slice2 — kind lạ → parse null, tin thường (không widget)', () => {
  eq(parseGalleryMeta('{"kind":"approve","ref":"X"}'), null)
  eq(parseFormMeta('{"kind":"gallery","urls":["https://x/1.png"]}'), null)
  eq(parseGalleryMeta('{"kind":"unknown","ref":"X"}'), null)
  eq(parseGalleryMeta(''), null)
})

t('slice2 — wiring: dispatch render gọi appendGalleryMeta + appendFormMeta', () => {
  assert(main.indexOf('parseGalleryMeta(text)) appendGalleryMeta(msg, m)') >= 0, 'dispatch không gọi appendGalleryMeta')
  assert(main.indexOf('parseFormMeta(text)) appendFormMeta(msg, m)') >= 0, 'dispatch không gọi appendFormMeta')
})

for (const r of results) console.log(r)
console.log(fail ? 'FAILED ' + fail : 'ALL PASS (' + results.length + ')')
process.exit(fail ? 1 : 0)
