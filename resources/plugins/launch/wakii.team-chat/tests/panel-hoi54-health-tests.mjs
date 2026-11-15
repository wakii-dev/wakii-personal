#!/usr/bin/env node
// HOI-54 — Mission Control health dashboard: panel.html helper PURE
// buildHealthRows (extractFn + vm) + healthTick trả results (import lib thật).
// Chạy: node tests/panel-hoi54-health-tests.mjs
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { createHealthPing } from '../lib/autonomy-health.mjs'

const testsDir = dirname(fileURLToPath(import.meta.url))
const html = readFileSync(resolve(testsDir, '../panel.html'), 'utf8')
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

const ctx = {}
vm.createContext(ctx)
vm.runInContext(extractFn('buildHealthRows'), ctx)
const buildHealthRows = ctx.buildHealthRows

t('room chưa ping (không có trong data) → rỗng', () => {
  eq(buildHealthRows({}, 'orca'), [])
  eq(buildHealthRows(null, 'orca'), [])
  eq(buildHealthRows({ orca: {} }, 'orca'), [])
})

t('room đã ping → đủ dòng theo layer, ok boolean', () => {
  const rows = buildHealthRows({
    orca: { at: 1794738364000, results: [
      { name: 'poll', ok: true },
      { name: 'tail', ok: false, reason: 'readtail >60s không update' },
    ] },
  }, 'orca')
  eq(rows, [
    { name: 'poll', ok: true, reason: '' },
    { name: 'tail', ok: false, reason: 'readtail >60s không update' },
  ])
})

t('room khác không lộ — chỉ đọc room đang mở', () => {
  const rows = buildHealthRows({ general: { at: 1, results: [{ name: 'poll', ok: true }] } }, 'orca')
  eq(rows, [])
})

t('results thiếu reason/name → degrade không crash', () => {
  const rows = buildHealthRows({ orca: { results: [null, { ok: 1 }] } }, 'orca')
  eq(rows, [{ name: '?', ok: false, reason: '' }, { name: '?', ok: true, reason: '' }])
})

t('markup #auHealth tồn tại trong Mission Control + storage key team.chat.health được poll', () => {
  assert(html.includes('id="auHealth"'), 'missing #auHealth markup')
  assert(html.includes("key: 'team.chat.health'"), 'missing storage.get team.chat.health')
  assert(main.includes('buildHealthRows(window.health, activeRoom)'), 'render không gọi buildHealthRows')
})

t('healthTick trả results — mirror storage cần mảng {name,ok,reason}', async () => {
  const seen = []
  const hp = createHealthPing({
    readSettings: async () => ({ enabled: true }),
    checks: [{ name: 'poll', check: async () => ({ ok: true }) }],
    kvGet: async () => null,
    kvSet: async (k, v) => seen.push([k, v]),
    kvClaim: async () => true,
    postRoom: async () => {},
    now: () => 1_700_000_000_000,
  })
  const out = await hp.healthTick('orca')
  assert(out.action === 'pinged', 'action phải là pinged')
  eq(out.results, [{ name: 'poll', ok: true, reason: '' }])
})

for (const line of results) console.log(line)
console.log(fail ? 'FAIL ' + fail + ' test(s)' : 'ALL PASS (' + results.length + ')')
process.exit(fail ? 1 : 0)
