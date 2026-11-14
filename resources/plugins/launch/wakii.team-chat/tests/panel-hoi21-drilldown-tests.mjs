#!/usr/bin/env node
// HOI-21 slice 3+4 — drill-down + rate-limit counter (autonomy batch 2):
//  - slice 3: Mission Control drill-down — nút #auDetailBtn mở modal (#auOverlay)
//    chi tiết tickets room (identifier/title/status/dispatch_id/attempts/last_error)
//    + vài tin 🔄 poll gần nhất; helper PURE auDrillRows (DOM-safe, textContent)
//  - slice 4: rate-limit counter — poll lỗi rate_limit đếm qua rateLimitOf()
//    (autonomy-poll.mjs), main publish vào slot roomStatus field autonomy.rateLimit,
//    panel hiện badge #auRateLimit cạnh #auCountdown + dòng auPollInfo, reset khi
//    poll thành công (nội bộ poll, KHÔNG đổi nhịp 7')
// Chạy: node tests/panel-hoi21-drilldown-tests.mjs
import { readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const testsDir = dirname(fileURLToPath(import.meta.url))
const PLUGIN = resolve(testsDir, '..')
const PANEL = join(PLUGIN, 'panel.html')
const html = readFileSync(PANEL, 'utf8')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
const main = scripts[scripts.length - 1]

let fail = 0
const pending = []
const results = []
function t(name, fn) {
  try {
    const out = fn()
    if (out && typeof out.then === 'function') {
      // async test — chưa xong, chờ promise (không PASS giả)
      pending.push(out.then(
        () => results.push('PASS ' + name),
        (e) => { fail++; results.push('FAIL ' + name + ' — ' + e.message) }))
      return
    }
    results.push('PASS ' + name)
  } catch (e) { fail++; results.push('FAIL ' + name + ' — ' + e.message) }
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

// fake document tối thiểu (pattern panel-hoi20-mission-control-tests)
function fakeDoc() {
  const mk = (tag) => ({
    tag, children: [], style: {}, attrs: {}, textContent: '', className: '',
    href: '', rel: '', target: '', title: '', listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v) },
    appendChild(c) { this.children.push(c); return c },
    addEventListener(ev, fn) { this.listeners[ev] = fn },
  })
  return { createElement: mk }
}
function findDeep(el, pred, out = []) {
  if (pred(el)) out.push(el)
  ;(el.children || []).forEach(c => findDeep(c, pred, out))
  return out
}

// main.mjs helper thuần (pattern panel-header-autonomy-tests)
const mainMod = await import(join(PLUGIN, 'main.mjs'))

// ── JS parse sạch ──
t('panel.html script parses (vm.Script)', () => {
  new vm.Script(main, { filename: 'panel-main.js' })
})

// ── slice 3: markup drill-down ──
t('markup: #auDetailBtn trong #auTix + #auOverlay dùng chung (modal drill-down)', () => {
  const tix = html.match(/<div class="au-tix" id="auTix">[\s\S]*?<div id="auTixBody">/)
  assert(tix, 'thiếu #auTix')
  assert(tix[0].includes('id="auDetailBtn"'), 'thiếu #auDetailBtn trong #auTix')
  assert(html.includes('id="auOverlay"'), 'thiếu #auOverlay')
})

// ── slice 3: auDrillRows — chi tiết đầy đủ, DOM-safe ──
// extract lazy (helper chưa tồn tại = FAIL trong t, không uncaught)
let drillRows, rateBadge
function ensureHelpers() {
  if (!drillRows) drillRows = new Function('return ' + extractFn('auDrillRows'))()
  if (!rateBadge) rateBadge = new Function('return ' + extractFn('auRateLimitBadge'))()
}

t('auDrillRows: 2 tickets → 2 row, đủ identifier/title/status/dispatch_id/attempts/last_error qua textContent', () => {
  ensureHelpers()
  const rows = drillRows(fakeDoc(), [
    { identifier: 'HOI-21', title: 'Drill-down', status: 'building', dispatch_id: 'ctx_abc', attempts: 1, last_error: null },
    { identifier: 'HOI-22', title: 'Rate counter', status: 'blocked', dispatch_id: 'ctx_def', attempts: 2, last_error: 'worker SIGTERM' },
  ])
  eq(rows.length, 2)
  const texts = []
  findDeep(rows[1], e => { if (e.textContent) texts.push(e.textContent) })
  const all = texts.join(' | ')
  for (const needle of ['HOI-22', 'Rate counter', 'blocked', 'ctx_def', '2', 'worker SIGTERM']) {
    assert(all.includes(needle), 'thiếu ' + needle + ' trong row: ' + all)
  }
  const badge = findDeep(rows[1], e => String(e.className).startsWith('au-bdg'))[0]
  eq(badge.className, 'au-bdg au-bdg-blocked')
  assert(!rows.some(r => 'innerHTML' in r && r.innerHTML), 'không dùng innerHTML')
})

t('auDrillRows: title độc hại đi qua textContent nguyên văn (không inject)', () => {
  const rows = drillRows(fakeDoc(), [
    { identifier: 'X-1', title: '<img src=x onerror=alert(1)>', status: 'queued' },
  ])
  const texts = []
  findDeep(rows[0], e => { if (e.textContent) texts.push(e.textContent) })
  assert(texts.join(' | ').includes('<img'), 'title phải nguyên văn')
})

t('auDrillRows: thiếu field (dispatch_id rỗng, last_error null, attempts 0) → không chữ undefined/null', () => {
  const rows = drillRows(fakeDoc(), [{ identifier: 'X-2', title: 't', status: 'queued' }])
  const texts = []
  findDeep(rows[0], e => { if (e.textContent) texts.push(e.textContent) })
  const all = texts.join(' | ')
  assert(!/undefined|\bnull\b/.test(all), 'dính undefined/null: ' + all)
})

t('auDrillRows: input rác (undefined/sai shape) → graceful', () => {
  eq(drillRows(fakeDoc(), undefined).length, 0)
  eq(drillRows(fakeDoc(), [null, 'x', { identifier: 'Y-1', title: 'ok', status: 'queued' }]).length, 3)
})

// ── slice 3: modal drill-down wire (nút + polls + overlay) ──
t('modal drill-down: auShowDrilldownModal dùng auDrillRows + polls + #auOverlay + ĐÓNG được', () => {
  const fn = extractFn('auShowDrilldownModal')
  assert(fn.includes('auDrillRows('), 'modal phải render ticket qua auDrillRows')
  assert(fn.includes('.polls'), 'modal phải render tin 🔄 poll gần nhất (field polls)')
  assert(fn.includes('auOpenOverlay'), 'modal phải mở qua #auOverlay')
  assert(fn.includes('auCloseOverlay'), 'modal phải có nút đóng')
})

t('nút #auDetailBtn gọi auShowDrilldownModal', () => {
  assert(/getElementById\('auDetailBtn'\)\.addEventListener/.test(main), 'thiếu listener #auDetailBtn')
})

// ── slice 4: badge rate-limit counter (header + Mission Control) ──
t('markup: #auRateLimit cạnh #auCountdown (ẩn mặc định)', () => {
  assert(html.includes('id="auRateLimit"'), 'thiếu #auRateLimit')
  const iCd = html.indexOf('id="auCountdown"')
  const iRl = html.indexOf('id="auRateLimit"')
  assert(iRl > 0 && iCd > 0 && Math.abs(iRl - iCd) < 400, '#auRateLimit phải cạnh #auCountdown trong header')
})

t('auRateLimitBadge: 0 → rỗng (ẩn); n>0 → "⚠n"', () => {
  ensureHelpers()
  eq(rateBadge(0), '')
  eq(rateBadge(3), '⚠3')
  eq(rateBadge(undefined), '')
  eq(rateBadge(-1), '')
})

t('auRenderCountdown cập nhật #auRateLimit từ roomStatus autonomy.rateLimit.count', () => {
  const fn = extractFn('auRenderCountdown')
  assert(fn.includes('auRateLimit'), 'auRenderCountdown phải set #auRateLimit')
  assert(fn.includes('auRateLimitBadge'), 'phải qua helper auRateLimitBadge')
  assert(/rateLimit[^]*?count|count[^]*?rateLimit/.test(fn), 'phải đọc rateLimit.count từ roomStatus')
})

t('renderMissionControl: rate limit >0 → auPollInfo thêm "⚠n rate limit"', () => {
  const fn = extractFn('renderMissionControl')
  assert(fn.includes('auRateLimitBadge'), 'renderMissionControl phải dùng auRateLimitBadge cho auPollInfo')
})

// ── slice 4: main.mjs — poll counter + publish slot ──
t('autonomy-poll rateLimitOf: fetch lỗi rate_limit → count tăng; lỗi khác → không đếm', async () => {
  // kiểm trực tiếp qua lib (không qua panel source)
  const { createAutonomyPoll } = await import(join(PLUGIN, 'lib', 'autonomy-poll.mjs'))
  let mode = 'rl'
  const poll = createAutonomyPoll({
    readSettings: async () => ({ enabled: true, taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s'] }, maxConcurrent: 1 }),
    fetchIssues: async () => { if (mode === 'rl') throw new Error('orca linear list fail: Rate limit exceeded'); if (mode === 'other') throw new Error('auth fail'); return [] },
    enqueue: async () => null,
    countActive: async () => 0,
    writeSettings: async () => {},
    wake: async () => {},
    now: () => 1_700_000_000_000,
  })
  await poll.pollTick(['orca'])
  eq(poll.rateLimitOf().count, 1, 'rate-limit lỗi phải đếm')
  assert(typeof poll.rateLimitOf().lastAt === 'number' && poll.rateLimitOf().lastAt > 0, 'thiếu mốc lastAt')
  // force=true bỏ throttle 1 tick (now tĩnh → tick thường bị throttle, không fetch)
  await poll.pollTick(['orca'], { force: true })
  eq(poll.rateLimitOf().count, 2, 'lặp lỗi phải cộng dồn')
  mode = 'other'
  await poll.pollTick(['orca'], { force: true })
  eq(poll.rateLimitOf().count, 2, 'lỗi KHÔNG rate-limit không được đếm')
})

t('autonomy-poll rateLimitOf: fetch thành công → counter reset về 0', async () => {
  const { createAutonomyPoll } = await import(join(PLUGIN, 'lib', 'autonomy-poll.mjs'))
  let boom = true
  const poll = createAutonomyPoll({
    readSettings: async () => ({ enabled: true, taskSource: { kind: 'linear', projectId: 'p', stateIds: ['s'] }, maxConcurrent: 1 }),
    fetchIssues: async () => { if (boom) throw new Error('Rate limit exceeded'); return [] },
    enqueue: async () => null,
    countActive: async () => 0,
    writeSettings: async () => {},
    wake: async () => {},
    now: () => 1_700_000_000_000,
  })
  await poll.pollTick(['orca'])
  eq(poll.rateLimitOf().count, 1)
  boom = false
  await poll.pollTick(['orca'], { force: true })
  eq(poll.rateLimitOf().count, 0, 'poll thành công phải reset')
})

t('main.mjs autonomyFieldWithLastPoll: extras 4th arg — attach tickets/polls/rateLimit, thiếu → shape cũ', () => {
  const f = mainMod.autonomyFieldWithLastPoll
  const withAll = f(null, 1_700_000_000_000, { enabled: true, taskSource: { stateIds: ['a'] } }, {
    tickets: [{ identifier: 'HOI-21', title: 't', status: 'building' }],
    polls: [{ text: '🔄 poll: fetched 0', at: 1 }],
    rateLimit: { count: 2, lastAt: 5 },
  })
  eq(withAll.tickets.length, 1)
  eq(withAll.polls.length, 1)
  eq(withAll.rateLimit.count, 2)
  eq(withAll.enabled, true)
  const without = f(null, 0, { enabled: false, taskSource: { stateIds: [] } })
  assert(!('tickets' in without) && !('rateLimit' in without), 'không extras → không được attach field rỗng')
  const legacy3 = f(null, 1_700_000_000_000, null)
  eq(legacy3, { lastPollAt: 1_700_000_000_000 }, '3-arg cũ phải giữ nguyên hành vi')
})

t('publishRoomStatus đọc DB tickets + poll msgs + rateLimitOf (source check)', () => {
  const src = readFileSync(join(PLUGIN, 'main.mjs'), 'utf8')
  assert(src.includes('rateLimitOf()'), 'publishRoomStatus phải đọc autonomyPoll.rateLimitOf()')
  assert(/FROM tickets WHERE room/.test(src), 'phải query tickets theo room')
  assert(/🔄 poll:/.test(src) && /FROM messages/.test(src), 'phải query tin 🔄 poll từ messages')
})

Promise.all(pending).then(() => {
  console.log(results.join('\n'))
  console.log('\n== TOTAL: ' + (results.length - fail) + ' PASS / ' + fail + ' FAIL ==')
  if (fail) process.exit(1)
  console.log('HOI21-DRILLDOWN GREEN')
})
if (fail) process.exit(1)
console.log('HOI21-DRILLDOWN GREEN')
