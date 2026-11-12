#!/usr/bin/env node
// Batch B (CEO duyệt 12/11) — panel.html:
//  - mục 7: noticeRunCounts — gộp tin system/ACK 📡 giống hệt liền trước → đầu run
//    mang tổng số tin (render ×N), tin lặp → 0 (bỏ), tin thường → -1 (ngắt run)
//  - mục 10: chip release trong renderRoomStatus — đọc st.release {state,tag,at},
//    room không có field → không render; màu state theo stateColor
//  - JS trong panel.html parse sạch (vm.Script)
// Chạy: node tests/panel-batchb-tests.mjs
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

const noticeRunCounts = new Function('return ' + extractFn('noticeRunCounts'))()
const stateColor = new Function('return ' + extractFn('stateColor'))()

const sys = (text) => ({ role: 'system', text, from: 'system' })
const ack = (text) => ({ role: 'captain', text, from: 'captain' })
const user = (text) => ({ role: 'owner', text, from: 'Wakii' })

// ── mục 7: dedupe notice ──
t('3 tin system giống hệt → 1 run ×3', () => {
  const lines = [sys('⚠️ watchdog'), sys('⚠️ watchdog'), sys('⚠️ watchdog')]
  eq(noticeRunCounts(lines), [3, 0, 0])
})

t('2 ACK echo 📡 giống hệt của captain → 1 run ×2', () => {
  const lines = [ack('📡 Captain đã nhận: "làm đi" — đang xử lý.'), ack('📡 Captain đã nhận: "làm đi" — đang xử lý.')]
  eq(noticeRunCounts(lines), [2, 0])
})

t('tin khác giữa chuỗi → ngắt run, đếm lại từ 1', () => {
  const lines = [sys('⚠️ a'), user('xem này'), sys('⚠️ a')]
  eq(noticeRunCounts(lines), [1, -1, 1])
})

t('notice khác text liền nhau → 2 run riêng', () => {
  const lines = [sys('⚠️ a'), sys('⚠️ b'), sys('⚠️ a')]
  eq(noticeRunCounts(lines), [1, 1, 1])
})

t('tin thường xen giữa không mất thứ tự — mọi non-notice = -1', () => {
  const lines = [user('hello'), sys('✅ RECEIPT'), ack('📡 x'), ack('📡 x'), user('ok')]
  eq(noticeRunCounts(lines), [-1, 1, 2, 0, -1])
})

t('run lặp nằm cuối mảng vẫn flush đúng', () => {
  const lines = [sys('💤 idle'), sys('💤 idle')]
  eq(noticeRunCounts(lines), [2, 0])
})

t('mảng rỗng → rỗng', () => {
  eq(noticeRunCounts([]), [])
})

// ── mục 10: chip release ──
t('renderRoomStatus đọc st.release (chip có field mới mới render)', () => {
  assert(main.includes('st.release'), 'renderRoomStatus phải check st.release')
  assert(main.includes("!st.tcGate && !st.release"), 'điều kiện ẩn strip phải gồm !st.release')
})

t('stateColor: building=amber, green=xanh, red=đỏ', () => {
  eq(stateColor('building', true), '#e0a97a')
  eq(stateColor('green', true), '#3fb96f')
  eq(stateColor('red', true), '#c24040')
})

for (const r of results) console.log(r)
console.log(fail ? '\n' + fail + ' FAIL' : '\nALL PASS (' + results.length + ')')
process.exit(fail ? 1 : 0)
