#!/usr/bin/env node
// Header Team Chat — AUTONOMY switch + countdown poll (CEO yêu cầu 14/11):
//  - header markup: switch #auHeaderToggle BÊN TRÁI nút ➕ (#newRoomBtn) — mirror
//    settings toggle (#autonomyToggle) qua confirm flow có sẵn (bật lần đầu modal
//    scope, tắt giữa chừng modal số phận việc dở); sync 2 chiều
//  - countdown #auCountdown BÊN PHẢI text "Team Chat" (trước "371 tin") — mm:ss
//    tới lần poll kế (7 phút) từ roomStatus.<room>.autonomy.lastPollAt; chưa có → '—'
//  - main.mjs: publishRoomStatus bổ sung lastPollAt vào passthrough field autonomy
//    (helper thuần autonomyFieldWithLastPoll — test import thẳng)
// Chạy: node tests/panel-header-autonomy-tests.mjs
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const testsDir = dirname(fileURLToPath(import.meta.url))
const PLUGIN = join(testsDir, '..')
const PANEL = join(PLUGIN, 'panel.html')
const html = readFileSync(PANEL, 'utf8')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
const main = scripts[scripts.length - 1]
// main.mjs import module-top (test sync — t() bắt lỗi sync thôi)
const mainMod = await import(join(PLUGIN, 'main.mjs'))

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

// ── header markup: switch trái ➕, countdown phải "Team Chat" trước "371 tin" ──
t('header markup: #auCountdown + #auHeaderToggle (.au-switch), đúng thứ tự', () => {
  const h = html.match(/<header>[\s\S]*?<\/header>/)
  assert(h, 'thiếu <header>')
  const seg = h[0]
  assert(seg.includes('id="auCountdown"'), 'thiếu #auCountdown trong header')
  assert(seg.includes('id="auHeaderToggle"'), 'thiếu #auHeaderToggle trong header')
  assert(/class="au-switch"/.test(seg), 'switch header phải dùng .au-switch như settings')
  const iTxt = seg.indexOf('Team Chat')
  const iCd = seg.indexOf('id="auCountdown"')
  const iCount = seg.indexOf('id="count"')
  const iSwitch = seg.indexOf('id="auHeaderToggle"')
  const iPlus = seg.indexOf('id="newRoomBtn"')
  const iKebab = seg.indexOf('id="kebab"')
  assert(iTxt >= 0 && iTxt < iCd, 'countdown phải đứng SAU text "Team Chat"')
  assert(iCd < iCount, 'countdown phải đứng TRƯỚC count ("N tin")')
  assert(iCount < iSwitch && iSwitch < iPlus && iPlus < iKebab,
    'thứ tự phải là count → switch → ➕ → ⋮ (switch BÊN TRÁI nút ➕)')
})

// ── countdown helpers PURE ──
t('auPollRemainingMs: remaining = 7*60s - (now - lastPollAt), clamp >= 0, thiếu mốc → null', () => {
  const fn = new Function('return ' + extractFn('auPollRemainingMs'))()
  const now = 1_000_000_000
  eq(fn(now - 120_000, now), 300_000, 'còn 5 phút')
  eq(fn(now, now), 420_000, 'vừa poll — đủ 7 phút')
  eq(fn(now - 500_000, now), 0, 'quá hạn → clamp 0')
  eq(fn(0, now), null, 'lastPollAt = 0 → null')
  eq(fn(null, now), null, 'lastPollAt null → null')
  eq(fn(undefined, now), null, 'lastPollAt undefined → null')
  eq(fn(NaN, now), null, 'lastPollAt NaN → null')
})

t('auCountdownText: định dạng mm:ss, thiếu mốc → "—"', () => {
  const remFn = new Function('return ' + extractFn('auPollRemainingMs'))()
  const fn = new Function('auPollRemainingMs', 'return ' + extractFn('auCountdownText'))(remFn)
  const now = 2_000_000_000
  eq(fn(undefined, now), '—', 'chưa có lastPollAt → —')
  eq(fn(0, now), '—', 'lastPollAt 0 → —')
  eq(fn(now - 60_000, now), '06:00', 'còn 6 phút')
  eq(fn(now - 419_000, now), '00:01', 'còn 1 giây')
  eq(fn(now - 420_000, now), '00:00', 'hết giờ')
  eq(fn(now - 500_000, now), '00:00', 'quá hạn → 00:00')
  eq(fn(now, now), '07:00', 'vừa poll')
})

// ── switch header mirror settings toggle (delegation + sync 2 chiều) ──
t('auHeaderSwitchChange: set #autonomyToggle.checked + dispatch change (confirm flow settings xử lý)', () => {
  const fnSrc = extractFn('auHeaderSwitchChange')
  const dispatched = []
  const fakeToggle = { checked: false, dispatchEvent: (ev) => dispatched.push(ev.type) }
  const fakeDoc = { getElementById: (id) => (id === 'autonomyToggle' ? fakeToggle : null) }
  const Event = class { constructor(type) { this.type = type } }
  const fn = new Function('document', 'Event', 'return ' + fnSrc)(fakeDoc, Event)
  fn(true)
  assert(fakeToggle.checked === true, 'phải set checked=true trên #autonomyToggle')
  eq(dispatched, ['change'], 'phải dispatch change 1 lần — settings change handler (auMarkDirty + modal confirm) tự chạy')
  fn(false)
  assert(fakeToggle.checked === false, 'set checked=false')
})

t('auSyncHeaderFromSettings: copy #autonomyToggle.checked → #auHeaderToggle', () => {
  const fnSrc = extractFn('auSyncHeaderFromSettings')
  const els = { autonomyToggle: { checked: true }, auHeaderToggle: { checked: false } }
  const fakeDoc = { getElementById: (id) => els[id] || null }
  const fn = new Function('document', 'return ' + fnSrc)(fakeDoc)
  fn()
  assert(els.auHeaderToggle.checked === true, 'header phải theo settings ON')
  els.autonomyToggle.checked = false
  fn()
  assert(els.auHeaderToggle.checked === false, 'header phải theo settings OFF')
})

// ── confirm flow không đổi (payload enabled đúng qua helpers có sẵn) ──
t('confirm flow: bật lần đầu cần modal, payload lưu enabled=true; tắt khi active cần modal, keep → enabled=false', () => {
  const needEnable = new Function('return ' + extractFn('auNeedsEnableConfirm'))()
  const needDisable = new Function('return ' + extractFn('auNeedsDisableConfirm'))()
  const enable = new Function('autonomySettingsFromInputs', 'return ' + extractFn('auEnableSettings'))(
    (i) => ({ enabled: i.enabled, kind: i.kind, projectId: i.projectId, stateIds: (i.stateIdsRaw || '').split(',').map(s => s.trim()).filter(Boolean), maxConcurrent: parseInt(i.maxConcurrent, 10) || 1 })
  )
  const disable = new Function('return ' + extractFn('auDisableChoice'))()
  assert(needEnable(false) === true, 'chưa từng ON → modal confirm scope')
  const saved = enable({ kind: 'linear', projectId: 'p1', stateIdsRaw: 'Todo', maxConcurrent: '2', prev: {} })
  assert(saved.enabled === true, 'confirm Bật → payload enabled=true (bất chấp input)')
  assert(needDisable(2) === true, 'đang có 2 việc → modal tắt')
  eq(disable('keep', false), { enabled: false, stopAll: false }, 'keep → enabled=false')
})

// ── main.mjs: publishRoomStatus bổ sung lastPollAt vào field autonomy passthrough ──
t('main.mjs autonomyFieldWithLastPoll: merge lastPollAt vào passthrough autonomy, degrade graceful', () => {
  const mod = mainMod
  assert(typeof mod.autonomyFieldWithLastPoll === 'function', 'main.mjs phải export autonomyFieldWithLastPoll')
  const f = mod.autonomyFieldWithLastPoll
  eq(f({ enabled: true, tickets: [] }, 1_234_567), { enabled: true, tickets: [], lastPollAt: 1_234_567 },
    'passthrough có autonomy → thêm lastPollAt, giữ nguyên field cũ')
  eq(f(null, 1_234_567), { lastPollAt: 1_234_567 }, 'không passthrough → field chỉ lastPollAt')
  eq(f({ enabled: true }, 0), { enabled: true }, 'lastPollAt=0 → giữ passthrough, không thêm')
  eq(f(null, 0), null, 'không có gì cả → null (panel hiện —)')
  eq(f([1, 2], 5), { lastPollAt: 5 }, 'passthrough mảng (rác) → bỏ, chỉ lastPollAt')
})

// ── panel đọc countdown từ slot roomStatus (graceful khi chưa có autonomy) ──
t('auRenderCountdown đọc roomStatus[activeRoom].autonomy.lastPollAt, không có → "—"', () => {
  const cdFn = new Function('auPollRemainingMs', 'return ' + extractFn('auCountdownText'))(
    new Function('return ' + extractFn('auPollRemainingMs'))()
  )
  const st = { autonomy: { lastPollAt: Date.now() - 125_000 } }
  const a = st.autonomy
  eq(cdFn(a && a.lastPollAt, Date.now()).startsWith('04:'), true, 'đang đếm ~04:5x')
  const none = {}
  eq(cdFn(none.autonomy && none.autonomy.lastPollAt, Date.now()), '—', 'room chưa có autonomy → —')
})

// ── fix 2 bug nền (CEO 14/11): publish sớm field autonomy + countdown fallback ──
t('main.mjs autonomyFieldWithLastPoll: room có settings nhưng chưa poll (lastPollAt=0) → vẫn attach {enabled, scopeCount}', () => {
  const f = mainMod.autonomyFieldWithLastPoll
  eq(f(null, 0, { enabled: true, taskSource: { kind: 'linear', projectId: 'p1', stateIds: ['Todo', 'Done'] }, maxConcurrent: 1 }),
    { enabled: true, scopeCount: 2 }, 'settings ON chưa poll → field {enabled, scopeCount}, không lastPollAt')
  eq(f({ kind: 'linear' }, 0, { enabled: false, taskSource: { projectId: 'p1', stateIds: [] } }),
    { kind: 'linear', enabled: false, scopeCount: 0 }, 'settings OFF (đã cấu hình) + passthrough → merge')
  eq(f(null, 1_234, { enabled: true, taskSource: { stateIds: ['Todo'] } }),
    { enabled: true, scopeCount: 1, lastPollAt: 1_234 }, 'có poll rồi → kèm lastPollAt')
  eq(f(null, 0, null), null, 'không settings → hành vi cũ (null)')
  eq(f(null, 0, 'rác'), null, 'settings rác → coi như không có')
})

t('auPollRemainingMs: fallback đếm từ mốc bật (enabledAt) khi chưa poll; 2-arg cũ giữ nguyên', () => {
  const fn = new Function('return ' + extractFn('auPollRemainingMs'))()
  const now = 1_000_000_000
  eq(fn(now - 120_000, now), 300_000, '2-arg cũ: từ lastPollAt')
  eq(fn(0, now, now - 60_000), 360_000, 'chưa poll + mốc bật 1 phút trước → còn 6 phút')
  eq(fn(0, now, now - 500_000), 0, 'mốc bật quá 7 phút → clamp 0')
  eq(fn(0, now, null), null, 'chưa poll + không mốc → null')
  eq(fn(0, now, undefined), null, 'chưa poll + không mốc (undefined) → null')
  eq(fn(0, now, 0), null, 'mốc 0 → null')
})

t('auCountdownText: enabled + chưa poll → "07:00" (đếm từ mốc bật nếu có) thay vì "—"', () => {
  const remFn = new Function('return ' + extractFn('auPollRemainingMs'))()
  const fn = new Function('auPollRemainingMs', 'return ' + extractFn('auCountdownText'))(remFn)
  const now = 2_000_000_000
  eq(fn(undefined, now), '—', '2-arg cũ: chưa có gì → — (back-compat)')
  eq(fn(0, now, { enabled: true, enabledAt: 0 }), '07:00', 'enabled + chưa poll + không mốc → full 07:00')
  eq(fn(0, now, { enabled: true, enabledAt: now - 60_000 }), '06:00', 'enabled + mốc bật 1 phút trước → 06:00')
  eq(fn(0, now, { enabled: false }), '—', 'không enabled → —')
  eq(fn(now - 60_000, now, { enabled: true, enabledAt: 0 }), '06:00', 'có lastPollAt → ưu tiên mốc poll')
})

t('auRenderCountdown truyền opts {enabled, enabledAt} + mốc local auEnabledAtLocal tồn tại', () => {
  assert(/auCountdownText\(a && a\.lastPollAt, Date\.now\(\),\s*\{\s*enabled:/.test(main),
    'auRenderCountdown phải truyền opts {enabled, enabledAt} vào auCountdownText')
  assert(/auEnabledAtLocal\s*=\s*Date\.now\(\)/.test(main), 'thiếu mốc local auEnabledAtLocal = Date.now() khi lưu ON')
})

for (const r of results) console.log(r)
console.log(fail === 0 ? 'ALL PASS (' + results.length + ')' : 'FAILED ' + fail + '/' + results.length)
process.exit(fail === 0 ? 0 : 1)
