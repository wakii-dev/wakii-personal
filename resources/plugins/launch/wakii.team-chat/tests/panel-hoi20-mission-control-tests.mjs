#!/usr/bin/env node
// HOI-20 — UI Mission Control (hướng B, design-spec
// docs/superpowers/specs/2026-11-13-autonomy-ui-mission-control.md) — panel.html:
//  - markup #autonomySec thay bằng Mission Control card (.au-mc: hero + .au-pipe +
//    .au-tix + .au-err + footer) + #auOverlay cho 2 modal confirm bật/tắt
//  - helpers PURE: auBadgeClass / auWorstDot / auPipelineLive / auSumline /
//    auNeedsEnableConfirm / auNeedsDisableConfirm / auDisableChoice / auTicketRows
//  - render graceful: slot autonomy chưa mở rộng (không tickets/lastPollAt) →
//    helpers không crash, pipeline mờ
//  - DOM-safe: render ticket qua createElement/textContent (fake document)
// Chạy: node tests/panel-hoi20-mission-control-tests.mjs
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

// fake document tối thiểu — đủ cho render helpers (createElement/appendChild/
// className/textContent/setAttribute/addEventListener)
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

// ── JS parse sạch ──
t('panel.html script parses (vm.Script)', () => {
  new vm.Script(main, { filename: 'panel-main.js' })
})

// ── markup Mission Control có mặt ──
t('markup #autonomySec Mission Control: summary + .au-mc + hero/pipe/tix/err/foot + #auOverlay', () => {
  const sec = html.match(/<details class="set-sec" id="autonomySec">[\s\S]*?<\/details>/)
  assert(sec, 'thiếu #autonomySec')
  assert(/Mission Control/.test(sec[0]), 'summary phải nói Mission Control')
  for (const marker of ['au-mc', 'au-switch', 'au-pipe', 'au-tix', 'au-err', 'au-foot', 'autonomyToggle']) {
    assert(sec[0].includes(marker), 'thiếu ' + marker + ' trong #autonomySec')
  }
  assert(html.includes('id="auOverlay"'), 'thiếu #auOverlay (modal dùng chung)')
})

t('markup form config còn đủ field cũ (tương thích panel-autonomy-tests)', () => {
  for (const id of ['autonomyKind', 'autonomyProjectId', 'autonomyStateIds', 'autonomyMaxConcurrent', 'saveAutonomy']) {
    assert(html.includes('id="' + id + '"'), 'thiếu #' + id)
  }
})

t('palette: CSS .au-* không thêm hex ngoài bảng design-spec mục 0', () => {
  const css = html.match(/\.au-mc[\s\S]*?<\/style>/)
  assert(css, 'thiếu CSS .au-*')
  const allowed = new Set(['#101114', '#131318', '#17171b', '#2b2b31', '#2b3a52', '#e6e6e9', '#8b8b93', '#6d6d75', '#3fb96f', '#1d2b22', '#cfe8d4', '#6fbfcf', '#b79ae0', '#e07a7a', '#d9b380', '#b9b9c0', '#232328', '#26262c', '#3a3a42', '#e0a97a', '#7fa8dc', '#c24040', '#9db8e8', '#000', '#fff'])
  const hexes = css[0].match(/#[0-9a-fA-F]{3,8}\b/g) || []
  for (const h of hexes) assert(allowed.has(h.toLowerCase()), 'hex lạ trong CSS .au-*: ' + h)
})

const badgeClass = new Function('return ' + extractFn('auBadgeClass'))()
const worstDot = new Function('return ' + extractFn('auWorstDot'))()
const pipeLive = new Function('return ' + extractFn('auPipelineLive'))()
const sumline = new Function('return ' + extractFn('auSumline'))()
const needEnable = new Function('return ' + extractFn('auNeedsEnableConfirm'))()
const needDisable = new Function('return ' + extractFn('auNeedsDisableConfirm'))()
const disableChoice = new Function('return ' + extractFn('auDisableChoice'))()
const ticketRows = new Function('return ' + extractFn('auTicketRows'))()
// fix-autonomy-toggle (14/11): enable-save + dirty-guard
const enableSettings = new Function(extractFn('autonomySettingsFromInputs') + '; return ' + extractFn('auEnableSettings'))()
const fillSkip = new Function('return ' + extractFn('auFillShouldSkip'))()

// ── auBadgeClass — badge theo status ──
t('auBadgeClass: status chuẩn → class riêng; lạ → queued (không inject class)', () => {
  for (const s of ['queued', 'planning', 'building', 'review', 'pr_open', 'blocked', 'done']) {
    eq(badgeClass(s), 'au-bdg au-bdg-' + s, 'status ' + s)
  }
  eq(badgeClass('weird; <b>'), 'au-bdg au-bdg-queued')
  eq(badgeClass(undefined), 'au-bdg au-bdg-queued')
})

// ── auWorstDot — dot chip màu trạng thái nặng nhất ──
t('auWorstDot: blocked đè pr_open đè building/review đè queued; rỗng → null', () => {
  eq(worstDot([{ status: 'queued' }, { status: 'building' }, { status: 'pr_open' }, { status: 'blocked' }]), '#e07a7a')
  eq(worstDot([{ status: 'queued' }, { status: 'building' }, { status: 'pr_open' }]), '#b79ae0')
  eq(worstDot([{ status: 'queued' }, { status: 'review' }]), '#6fbfcf')
  eq(worstDot([{ status: 'queued' }, { status: 'queued' }]), '#8b8b93')
  eq(worstDot([]), null)
  eq(worstDot(undefined), null)
  eq(worstDot([{ status: 'done' }]), null)
})

// ── auPipelineLive — node sáng theo điều kiện thật ──
t('auPipelineLive: enabled + lastPollAt mới (<15\') → Linear sáng; cũ/mất → tắt', () => {
  const now = Date.now()
  eq(pipeLive({ enabled: true, lastPollAt: now - 5 * 60000, tickets: [] }).linear, true)
  eq(pipeLive({ enabled: true, lastPollAt: now - 16 * 60000, tickets: [] }).linear, false)
  eq(pipeLive({ enabled: true, tickets: [] }).linear, false)
})

t('auPipelineLive: captain=planning, team=building/review, pr=pr_open + đếm prCount', () => {
  const a = { enabled: true, lastPollAt: Date.now(), tickets: [
    { status: 'planning' }, { status: 'building' }, { status: 'pr_open' }, { status: 'pr_open' },
  ] }
  const p = pipeLive(a)
  eq([p.captain, p.team, p.pr, p.prCount], [true, true, true, 2])
})

t('auPipelineLive: enabled=false → off=true, mọi node mờ; slot chưa có field → graceful off', () => {
  const p = pipeLive({ enabled: false, tickets: [{ status: 'building' }] })
  eq([p.off, p.linear, p.captain, p.team, p.pr], [true, false, false, false, false])
  const g = pipeLive(null)
  eq(g.off, true)
  eq(g.prCount, 0)
})

// ── auSumline — dòng tổng hợp hero, thiếu gì ẩn phần đó ──
t('auSumline: đủ dữ liệu → "Đang hút <states> từ <project> · n/m việc"', () => {
  const s = sumline({ enabled: true, project: 'wakii-ade', stateIds: ['Todo', 'Started'], active: 2, maxConcurrent: 2 })
  assert(s.includes('Todo, Started'), 'thiếu states: ' + s)
  assert(s.includes('wakii-ade'), 'thiếu project: ' + s)
  assert(s.includes('2/2'), 'thiếu n/m: ' + s)
})

t('auSumline: thiếu project/stateIds → ẩn phần đó (không chữ undefined)', () => {
  const s = sumline({ enabled: true, active: 1, maxConcurrent: 2 })
  assert(!/undefined/.test(s), 'dính undefined: ' + s)
  eq(sumline(null).includes('Đang tắt'), true)
  eq(sumline({ enabled: false }).includes('Đang tắt'), true)
})

// ── modal confirm bật/tắt ──
t('auNeedsEnableConfirm: bật khi trước đó enabled !== true → confirm; đã ON → không', () => {
  eq(needEnable(false), true)
  eq(needEnable(undefined), true)
  eq(needEnable(true), false)
})

t('auNeedsDisableConfirm: active > 0 → confirm; 0/không có → không', () => {
  eq(needDisable(2), true)
  eq(needDisable(0), false)
  eq(needDisable(undefined), false)
})

t('auDisableChoice: "keep" → enabled:false giữ việc; "stop" mà chưa có seam → null (ẩn lựa chọn, không fake)', () => {
  eq(disableChoice('keep'), { enabled: false, stopAll: false })
  eq(disableChoice('stop', false), null)
  eq(disableChoice('stop', true), { enabled: false, stopAll: true })
})

// ── render tickets (DOM-safe, fake document) ──
t('auTicketRows: 3 tickets → 3 row + badge class theo status + textContent (không innerHTML)', () => {
  const rows = ticketRows(fakeDoc(), [
    { identifier: 'HOI-20', title: 'UI Mission Control', status: 'building' },
    { identifier: 'HOI-24', title: 'Fix chip', status: 'queued' },
    { identifier: 'HOI-18', title: 'Activity log', status: 'pr_open', pr_url: 'https://example.com/pr/18' },
  ])
  eq(rows.length, 3)
  const badges = rows.map(r => findDeep(r, e => String(e.className).startsWith('au-bdg'))[0])
  eq(badges.map(b => b.className), [
    'au-bdg au-bdg-building',
    'au-bdg au-bdg-queued',
    'au-bdg au-bdg-pr_open',
  ])
  const link = findDeep(rows[2], e => e.tag === 'a')[0]
  assert(link, 'pr_open phải có link pr_url')
  eq(link.href, 'https://example.com/pr/18')
  eq(link.rel, 'noopener')
  eq(link.target, '_blank')
})

t('auTicketRows: blocked hiện attempts + nhãn cần bạn xem; title/identifier qua textContent (không HTML)', () => {
  const rows = ticketRows(fakeDoc(), [
    { identifier: 'HOI-22', title: '<img src=x onerror=alert(1)>', status: 'blocked', attempts: 2 },
  ])
  const texts = []
  findDeep(rows[0], e => { if (e.textContent) texts.push(e.textContent) })
  const all = texts.join(' | ')
  assert(all.includes('HOI-22'), 'thiếu identifier')
  assert(all.includes('<img'), 'title phải đi qua textContent nguyên văn: ' + all)
  assert(all.includes('2'), 'thiếu attempts')
  assert(all.includes('cần bạn xem'), 'thiếu nhãn blocked: ' + all)
  assert(!rows.some(r => 'innerHTML' in r && r.innerHTML), 'không dùng innerHTML')
})

// ── fix-autonomy-toggle (CEO báo 14/11): bật xong tự off ──
t('auEnableSettings: LUÔN enabled=true bất chấp input, giữ lastSeenIssueAt từ prev', () => {
  eq(enableSettings({ enabled: false, kind: 'linear', projectId: ' p1 ', stateIdsRaw: 'a,b', maxConcurrent: '2' }).enabled, true)
  const s = enableSettings({ kind: 'linear', projectId: 'p1', stateIdsRaw: 'a', maxConcurrent: 1, prev: { lastSeenIssueAt: '2026-11-14T00:00:00.000Z' } })
  eq(s.enabled, true)
  eq(s.lastSeenIssueAt, '2026-11-14T00:00:00.000Z')
  eq(s.taskSource.projectId, 'p1')
})

t('auFillShouldSkip: dirty CÙNG room → skip fill; khác room hoặc sạch → fill', () => {
  eq(fillSkip(true, 'team.chat.autonomy.orca', 'team.chat.autonomy.orca'), true)
  eq(fillSkip(true, 'team.chat.autonomy.orca', 'team.chat.autonomy.dev'), false)
  eq(fillSkip(false, null, 'team.chat.autonomy.orca'), false)
  eq(fillSkip(undefined, undefined, 'k'), false)
})

t('confirm "Bật autonomy" lưu NGAY storage.set qua auEnableSettings (không đợi 💾 thứ hai)', () => {
  const fn = extractFn('auShowEnableModal')
  assert(fn.includes("call('storage.set'"), 'confirm phải gọi storage.set lưu ON ngay')
  assert(fn.includes('auEnableSettings('), 'confirm phải dựng payload qua auEnableSettings')
  assert(fn.includes('auSavedEnabled = true'), 'confirm phải cập nhật auSavedEnabled')
})

t('fillAutonomy có dirty-guard auFillShouldSkip (không ghi đè unsaved state)', () => {
  const fn = extractFn('fillAutonomy')
  assert(fn.includes('auFillShouldSkip('), 'fillAutonomy phải qua dirty-guard')
})

console.log(results.join('\n'))
console.log('\n== TOTAL: ' + (results.length - fail) + ' PASS / ' + fail + ' FAIL ==')
if (fail) process.exit(1)
console.log('HOI20-MISSION-CONTROL GREEN')
