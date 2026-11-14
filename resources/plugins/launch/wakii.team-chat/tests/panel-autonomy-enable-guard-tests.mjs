#!/usr/bin/env node
// fix-toggle-empty-scope (14/11, task_d41fa8063596) — confirm "Bật autonomy"
// lúc form trống (reload/restart) từng ghi đè projectId/stateIds thành rỗng →
// pollTick enabled=true mà scope rỗng → hút 0 issue im lặng. Guard:
//  - enable với inputs rỗng → auEnableSettings trả null (KHÔNG enabled,
//    KHÔNG storage.set) + thông báo hiện trong modal (giữ modal/form mở)
//  - enable với inputs đầy đủ → enabled=true + scope đúng như trước
// Chạy: node tests/panel-autonomy-enable-guard-tests.mjs
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const testsDir = dirname(fileURLToPath(import.meta.url))
const PANEL = join(testsDir, '..', 'panel.html')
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

const fromInputs = new Function('return ' + extractFn('autonomySettingsFromInputs'))()
const enable = new Function('autonomySettingsFromInputs', 'return ' + extractFn('auEnableSettings'))(fromInputs)

const MSG = 'Chưa có phạm vi — điền Project + Trạng thái trong Cấu hình bên dưới rồi bấm 💾 trước'

t('enable với inputs rỗng → trả null (KHÔNG enabled, KHÔNG lưu) + thông báo có trong modal', () => {
  new vm.Script(main, { filename: 'panel-main.js' }) // script vẫn parse sạch
  eq(enable({ kind: 'linear', projectId: '', stateIdsRaw: '', maxConcurrent: '1', prev: {} }), null,
    'projectId + stateIds rỗng → null')
  eq(enable({ kind: 'linear', projectId: '  ', stateIdsRaw: 'Todo', maxConcurrent: '1', prev: {} }), null,
    'projectId chỉ whitespace → null')
  eq(enable({ kind: 'linear', projectId: 'p1', stateIdsRaw: '  ,, ', maxConcurrent: '1', prev: {} }), null,
    'stateIds chỉ whitespace/phẩy rỗng → null')
  assert(html.includes(MSG), 'thiếu thông báo scope rỗng trong panel.html')
  assert(main.includes('auModalScopeMsg'), 'modal phải có element #auModalScopeMsg hiện thông báo')
})

t('enable với inputs đầy đủ → enabled=true + scope đúng từ inputs', () => {
  const saved = enable({ kind: 'linear', projectId: ' bef05e5a ', stateIdsRaw: 'Todo, Started', maxConcurrent: '2', prev: { lastSeenIssueAt: '2026-11-13T10:00:00.000Z' } })
  assert(saved && saved.enabled === true, 'đủ scope → enabled=true')
  eq(saved.taskSource, { kind: 'linear', projectId: 'bef05e5a', stateIds: ['Todo', 'Started'] }, 'scope lấy từ inputs')
  eq(saved.maxConcurrent, 2, 'maxConcurrent giữ theo input (clamp)')
  eq(saved.lastSeenIssueAt, '2026-11-13T10:00:00.000Z', 'giữ lastSeenIssueAt từ prev')
})

for (const r of results) console.log(r)
console.log(fail === 0 ? 'ALL PASS (' + results.length + ')' : 'FAILED ' + fail + '/' + results.length)
process.exit(fail === 0 ? 0 : 1)
