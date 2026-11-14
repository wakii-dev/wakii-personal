#!/usr/bin/env node
// HOI-20 follow-up — dropdown project/states load data thật từ task source
// (spec ~/.claude/chat/specs/hoi20-dropdown-catalog.md):
//  - linear.mjs: normalizeCatalog (pure) — CLI project list + team states →
//    {projects:[{id,name}],states:[{id,name}],fetchedAt}; items thiếu id/name bị bỏ
//  - main.mjs: publishAutonomyCatalog (throttle 30' + key catalogReq force) —
//    attach field catalog vào slot team.chat.roomStatus từng room; lỗi giữ data cũ + lastError
//  - panel.html: #autonomyProjectId/#autonomyStateIds thành select dropdown đọc
//    catalog; value settings vẫn là ID THẬT — id cũ không có trong catalog được
//    giữ nguyên (không mất cấu hình), catalog rỗng → "Đang tải…"
// Chạy: node tests/panel-hoi20-catalog-tests.mjs
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { normalizeCatalog, catalogStatesAsNames } from '../lib/task-source/linear.mjs'

const testsDir = dirname(fileURLToPath(import.meta.url))
const PANEL = resolve(testsDir, '../panel.html')
const MAIN = resolve(testsDir, '../main.mjs')
const html = readFileSync(PANEL, 'utf8')
const mainSrc = readFileSync(MAIN, 'utf8')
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

// ── parse sạch ──
t('panel.html script parses (vm.Script)', () => {
  new vm.Script(main, { filename: 'panel-main.js' })
})

t('node --check main.mjs + lib/task-source/linear.mjs', () => {
  for (const f of [MAIN, resolve(testsDir, '../lib/task-source/linear.mjs')]) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' })
    assert(r.status === 0, f + ' — ' + (r.stderr || 'exit ' + r.status))
  }
})

// ── markup dropdown ──
t('markup: #autonomyProjectId + #autonomyStateIds là <select> (states multiple) + nút ⟳ #auCatalogRefresh', () => {
  assert(/<select[^>]*id="autonomyProjectId"/.test(html), '#autonomyProjectId phải là select')
  assert(/<select[^>]*id="autonomyStateIds"[^>]*multiple/.test(html.replace(/\n/g, ' ')), '#autonomyStateIds phải là select multiple')
  assert(html.includes('id="auCatalogRefresh"'), 'thiếu nút ⟳ #auCatalogRefresh')
  assert(html.includes('id="auCatalogHint"'), 'thiếu hint #auCatalogHint')
})

// ── normalizeCatalog (linear.mjs) — data thật CLI → shape slot ──
t('normalizeCatalog: CLI project list + team states → {projects,states,fetchedAt} chỉ giữ {id,name}', () => {
  const cat = normalizeCatalog(
    [{ id: 'p1', name: 'wakii-ade', url: 'https://x', teams: [{ key: 'HOI' }] }, { name: 'không-id' }, null],
    [{ id: 's1', name: 'Todo', type: 'unstarted', color: '#fff', position: 1 }, { id: 's2' }],
    1700000000000,
  )
  eq(cat, { projects: [{ id: 'p1', name: 'wakii-ade' }], states: [{ id: 's1', name: 'Todo' }], fetchedAt: 1700000000000 })
})

t('normalizeCatalog: input rỗng/không phải array → rỗng, fetchedAt thiếu → 0', () => {
  eq(normalizeCatalog(null, undefined), { projects: [], states: [], fetchedAt: 0 })
})

// ── fix poll hút 0 issue: CLI list output chỉ có state.name (không id dùng
// được) → catalog publish states {id:<name>, name:<name>} — dropdown value =
// name, settings stateIds lưu NAME khớp filterLinearIssues (match name có sẵn).
t('catalogStatesAsNames: mock UUID id → catalog state id = name (dropdown value = name)', () => {
  eq(catalogStatesAsNames([
    { id: 'b6a1c2d3-uuid-1', name: 'Todo' },
    { id: 'b6a1c2d3-uuid-2', name: 'In Progress' },
    { id: 'chỉ-uuid-không-name' },
    null,
  ]), [{ id: 'Todo', name: 'Todo' }, { id: 'In Progress', name: 'In Progress' }])
  eq(catalogStatesAsNames(null), [])
})

t('main.mjs: publishAutonomyCatalog publish states qua catalogStatesAsNames (id=name)', () => {
  assert(mainSrc.includes('catalogStatesAsNames'), 'main thiếu catalogStatesAsNames')
  assert(/normalizeCatalog\([^)]*catalogStatesAsNames\(/.test(mainSrc.replace(/\n/g, ' ')), 'normalizeCatalog phải nhận states qua catalogStatesAsNames')
})

// ── panel auCatalogOf + auFillSelect ──
const catalogOf = new Function('return ' + extractFn('auCatalogOf'))()
const fillSelect = new Function('return ' + extractFn('auFillSelect'))()

function fakeSelect() {
  return {
    tag: 'select', options: [], style: {}, className: '', firstChild: null,
    appendChild(c) { this.options.push(c) },
    removeChild() { this.options.length = 0 },
  }
}

t('auCatalogOf: slot có catalog → normalize; slot thiếu field → rỗng (graceful, không crash)', () => {
  eq(catalogOf({ catalog: { projects: [{ id: 'p1', name: 'wakii-ade' }], states: [{ id: 's1', name: 'Todo' }], fetchedAt: 5 } }),
    { projects: [{ id: 'p1', name: 'wakii-ade' }], states: [{ id: 's1', name: 'Todo' }], fetchedAt: 5 })
  eq(catalogOf({}), { projects: [], states: [], fetchedAt: 0 })
  eq(catalogOf(null), { projects: [], states: [], fetchedAt: 0 })
  eq(catalogOf({ catalog: { projects: 'rác', states: [{ name: 'không id' }] } }), { projects: [], states: [], fetchedAt: 0 })
})

t('auFillSelect: items → options; id cấu hình cũ KHÔNG có trong catalog vẫn giữ nguyên (không mất setting)', () => {
  const sel = fakeSelect()
  const n = fillSelect({ createElement: () => ({ tag: 'option', value: '', textContent: '', selected: false }) },
    sel, [{ id: 'p1', name: 'wakii-ade' }, { id: 'p2', name: 'other' }], ['p2', 'p-gone'])
  eq(sel.options.map(o => o.value), ['p1', 'p2', 'p-gone'], 'option fallback phải giữ id cũ')
  eq(sel.options.map(o => o.textContent), ['wakii-ade', 'other', 'p-gone'])
  eq(sel.options.filter(o => o.selected).map(o => o.value), ['p2', 'p-gone'])
  eq(n, 2)
})

t('auFillSelect: catalog rỗng → chỉ option placeholder giữ giá trị cũ', () => {
  const sel = fakeSelect()
  fillSelect({ createElement: () => ({ tag: 'option', value: '', textContent: '', selected: false }) },
    sel, [], ['p1'])
  eq(sel.options.map(o => o.value), ['p1'])
  eq(sel.options.filter(o => o.selected).map(o => o.value), ['p1'])
})

// ── main.mjs wiring ──
t('main.mjs: publishAutonomyCatalog throttle + catalogReq force + lỗi giữ data cũ', () => {
  assert(mainSrc.includes('publishAutonomyCatalog'), 'main thiếu publishAutonomyCatalog')
  assert(mainSrc.includes('team.chat.autonomy.catalogReq'), 'main thiếu key catalogReq')
  assert(mainSrc.includes('catalog: cat') || mainSrc.includes('catalog:'), 'roomStatus phải attach field catalog')
  assert(/30\s*\*\s*60_000|30\s*\*\s*60000|1_800_000|1800000/.test(mainSrc), 'thiếu TTL 30 phút')
})

t('main.mjs: listProjects/listStates qua linear adapter (CLI thật, không fake data)', () => {
  const lin = readFileSync(resolve(testsDir, '../lib/task-source/linear.mjs'), 'utf8')
  assert(lin.includes("'project', 'list', '--json'"), 'linear adapter thiếu orca linear project list --json')
  assert(lin.includes("'team', 'states', '--json', '--team'"), 'linear adapter thiếu orca linear team states --json --team')
  assert(lin.includes('listProjects'), 'thiếu method listProjects')
  assert(lin.includes('listStates'), 'thiếu method listStates')
})

t('panel: settings mở mà catalog mới về → fillAutonomy lại (catalog sig guard), dirty-guard vẫn chặn đè unsaved', () => {
  assert(main.includes('auCatalogSig'), 'thiếu catalog sig guard')
  assert(/catSig !== auCatalogSig/.test(main), 'fill lại chỉ khi catalog đổi')
})

// ── fix bug nền (CEO 14/11): dropdown tự fill khi catalog về sau — room slot
// chỉ có catalog (không linear/mindmap/tcGate/release/autonomy, chưa poll) bị
// early-return che mất watcher → dropdown kẹt "Đang tải…" mãi. Watcher phải
// chạy TRƯỚC early-return; loop poll 2s có sẵn re-read roomStatus là watcher. ──
t('renderRoomStatus: catalog sig watcher chạy TRƯỚC early-return (room chỉ có catalog vẫn fill lại dropdown)', () => {
  const body = extractFn('renderRoomStatus')
  const iWatch = body.indexOf('catSig !== auCatalogSig')
  const iEarly = body.indexOf("stStrip.style.display = 'none'")
  assert(iWatch >= 0, 'thiếu catalog sig watcher trong renderRoomStatus')
  assert(iEarly >= 0, 'thiếu early-return trong renderRoomStatus')
  assert(iWatch < iEarly, 'watcher phải chạy TRƯỚC early-return — slot chỉ có catalog bị return sớm → dropdown không tự fill')
})

// ── fix dirty-guard-kẹt (14/11): modal đóng KHÔNG lưu (Huỷ của enable modal /
// "Để nguyên" của disable modal) không auClearDirty → auDirty=true vĩnh viễn,
// dirty-guard skip fillAutonomy mãi → dropdown trống dù slot catalog đã về
// (chứng minh runtime 14/11: auDirty=true + auDirtyKey=room, select rỗng hoàn
// toàn dù window.roomStatus[room].catalog đầy đủ). Cancel phải trả form về
// state đã lưu → clear dirty. ──
t('fix dirty-stuck: Huỷ (enable modal) + Để nguyên (disable modal) phải auClearDirty', () => {
  assert(
    /auModalBtn\('Huỷ', false, function \(\) \{[\s\S]{0,400}?auClearDirty\(\)[\s\S]{0,400}?\}\)/.test(main),
    'Huỷ enable modal thiếu auClearDirty — dirty-guard kẹt chặn fillAutonomy vĩnh viễn'
  )
  assert(
    /auModalBtn\('Để nguyên', false, function \(\) \{[\s\S]{0,300}?auClearDirty\(\)[\s\S]{0,300}?\}\)/.test(main),
    'Để nguyên disable modal thiếu auClearDirty — dirty-guard kẹt chặn fillAutonomy vĩnh viễn'
  )
})

t('fix dirty-stuck: sau cancel, auClearDirty + auFillShouldSkip trả false (guard mở lại fill)', () => {
  const clear = new Function('return ' + extractFn('auClearDirty'))()
  const skip = new Function('return ' + extractFn('auFillShouldSkip'))()
  // giả lập state sau cancel: dirty reset → skip phải false
  clear()
  eq(skip(false, null, 'team.chat.autonomy.orca'), false, 'sau clear dirty-guard phải mở')
})

console.log(results.join('\n'))
console.log('\n== TOTAL: ' + (results.length - fail) + ' PASS / ' + fail + ' FAIL ==')
if (fail) process.exit(1)
console.log('HOI20-CATALOG GREEN')
