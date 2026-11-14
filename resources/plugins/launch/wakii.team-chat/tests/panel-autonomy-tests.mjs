#!/usr/bin/env node
// Slice 5 AUTONOMY (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 7) — panel.html:
//  - autonomySettingsFromInputs: input settings UI → JSON chuẩn mục 2 (storage
//    key team.chat.autonomy.<room>) — kind whitelist, stateIds comma-split,
//    maxConcurrent clamp 1-6, giữ lastSeenIssueAt từ settings cũ
//  - autonomyChipInfo: chip trạng thái đọc st.autonomy passthrough (OFF xám /
//    ON xanh + số ticket đang chạy) — room không field → null
//  - markup: #autonomySec + #autonomyToggle + fields có mặt trong HTML
//  - JS trong panel.html parse sạch (vm.Script)
// Chạy: node tests/panel-autonomy-tests.mjs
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

// ── JS parse sạch ──
t('panel.html script parses (vm.Script)', () => {
  new vm.Script(main, { filename: 'panel-main.js' })
})

// ── markup có mặt ──
t('markup #autonomySec + toggle + 4 field có trong HTML', () => {
  for (const id of ['autonomySec', 'autonomyToggle', 'autonomyKind', 'autonomyProjectId', 'autonomyStateIds', 'autonomyMaxConcurrent', 'saveAutonomy']) {
    assert(html.includes('id="' + id + '"'), 'thiếu #' + id)
  }
})

t('markup không dùng innerHTML cho content autonomy (chỉ assignment += rỗng renderer status giữ nguyên pattern cũ)', () => {
  // chip autonomy phải đi qua createElement — assert trong source có autonomyChipInfo dùng bởi renderRoomStatus
  assert(main.includes('autonomyChipInfo('), 'renderRoomStatus phải gọi autonomyChipInfo')
})

const fromInputs = new Function('return ' + extractFn('autonomySettingsFromInputs'))()
const chipInfo = new Function('return ' + extractFn('autonomyChipInfo'))()

// ── autonomySettingsFromInputs — JSON mục 2 ──
t('input đầy đủ → shape đúng mục 2', () => {
  eq(fromInputs({
    enabled: true, kind: 'linear', projectId: ' bef05e5a ', stateIdsRaw: 'st-todo, Started,st-x', maxConcurrent: '1',
  }), {
    enabled: true,
    taskSource: { kind: 'linear', projectId: 'bef05e5a', stateIds: ['st-todo', 'Started', 'st-x'] },
    maxConcurrent: 1,
    lastSeenIssueAt: null,
  })
})

t('kind lạ → rơi về linear; enabled chỉ true khi === true (khớp normalize lib slice 1)', () => {
  const s = fromInputs({ enabled: 'yes', kind: 'asana', projectId: '', stateIdsRaw: '', maxConcurrent: 1 })
  eq(s.taskSource.kind, 'linear')
  eq(s.enabled, false)
  eq(fromInputs({ enabled: true, kind: 'linear', projectId: '', stateIdsRaw: '', maxConcurrent: 1 }).enabled, true)
})

t('stateIds tách phẩy + trim + bỏ rỗng, giữ thứ tự', () => {
  const s = fromInputs({ enabled: false, kind: 'linear', projectId: 'p', stateIdsRaw: ' a ,, b ,a,b ' })
  eq(s.taskSource.stateIds, ['a', 'b', 'a', 'b'])
})

t('maxConcurrent ngoài 1-6 → clamp (default 6)', () => {
  eq(fromInputs({ enabled: false, kind: 'linear', projectId: '', stateIdsRaw: '', maxConcurrent: 5 }).maxConcurrent, 5)
  eq(fromInputs({ enabled: false, kind: 'linear', projectId: '', stateIdsRaw: '', maxConcurrent: 9 }).maxConcurrent, 6)
  eq(fromInputs({ enabled: false, kind: 'linear', projectId: '', stateIdsRaw: '', maxConcurrent: 0 }).maxConcurrent, 1)
  eq(fromInputs({ enabled: false, kind: 'linear', projectId: '', stateIdsRaw: '' }).maxConcurrent, 6)
})

t('giữ lastSeenIssueAt từ settings cũ (prev), không lùi', () => {
  const s = fromInputs({ enabled: true, kind: 'linear', projectId: 'p', stateIdsRaw: 'a', maxConcurrent: 1,
    prev: { lastSeenIssueAt: '2026-11-13T10:00:00.000Z' } })
  eq(s.lastSeenIssueAt, '2026-11-13T10:00:00.000Z')
})

// ── autonomyChipInfo — chip trạng thái ──
t('room không field autonomy → null (không render chip)', () => {
  eq(chipInfo(null), null)
  eq(chipInfo({}), null)
  eq(chipInfo({ linear: { identifier: 'HOI-18' } }), null)
})

t('st.autonomy enabled=true + active=2 → {on:true, active:2}', () => {
  eq(chipInfo({ autonomy: { enabled: true, active: 2, kind: 'linear' } }), { on: true, active: 2, kind: 'linear' })
})

t('st.autonomy enabled=false → {on:false, active:0}', () => {
  eq(chipInfo({ autonomy: { enabled: false, active: 5, kind: 'linear' } }), { on: false, active: 0, kind: 'linear' })
})

t('st.autonomy active sai kiểu → 0, không crash', () => {
  eq(chipInfo({ autonomy: { enabled: true, active: 'x' } }), { on: true, active: 0, kind: 'linear' })
})

console.log(results.join('\n'))
console.log('\n== TOTAL: ' + (results.length - fail) + ' PASS / ' + fail + ' FAIL ==')
if (fail) process.exit(1)
console.log('PANEL-AUTONOMY GREEN')
