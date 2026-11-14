#!/usr/bin/env node
// HOI-27 — Tickets view trong panel: card ticket riêng (identifier + state +
// mốc cuối + PR) + click mở lịch sử mốc. Helper PURE trong panel.html:
//  - ticketIdIn(text): nhận diện identifier team (HOI-27, SF-3, LOCAL-5)
//  - isTicketMilestone(text): 🎟/[PLAN]/[DONE]/[REVIEW] mới là mốc
//  - groupTicketCards(tickets, msgs): ghép lịch sử mốc theo identifier
//  - ticketCardRow(doc, card): DOM-safe (textContent, không innerHTML) + click
// Chạy: node tests/panel-hoi27-tickets-tests.mjs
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

// fake document tối thiểu (pattern panel-hoi20-mission-control-tests)
function fakeDoc() {
  const mk = (tag) => {
    const el = {
      tagName: tag, children: [], style: {}, dataset: {},
      classList: { _s: new Set(), add(c) { this._s.add(c) }, remove(c) { this._s.delete(c) }, toggle(c, f) { if (f === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c) } else if (f) this._s.add(c); else this._s.delete(c) }, contains(c) { return this._s.has(c) } },
      setAttribute() {}, appendChild(c) { el.children.push(c); return c },
      addEventListener(ev, fn) { el._handlers[el._handlers.length] = { ev, fn } },
      _handlers: [], _text: '', href: '', target: '', rel: '', className: '',
    }
    // textContent đo được: đệ quy con (createTextNode có .text)
    Object.defineProperty(el, 'textContent', {
      get() { return el._text + el.children.map(c => c.text !== undefined ? c.text : c.textContent).join('') },
      set(v) { el._text = String(v); el.children.length = 0 },
      configurable: true,
    })
    return el
  }
  return { createElement: mk, createTextNode: (s) => ({ text: s, textContent: s }), }
}

const ctx = { window: {}, document: fakeDoc() }
vm.createContext(ctx)
for (const name of ['fmt', 'ticketIdIn', 'isTicketMilestone', 'groupTicketCards', 'ticketCardRow']) {
  vm.runInContext(extractFn(name) + `\nthis.${name} = ${name}`, ctx)
}
const { ticketIdIn, isTicketMilestone, groupTicketCards, ticketCardRow } = ctx

t('ticketIdIn: nhận đúng identifier team (HOI-27, SF-3, LOCAL-5)', () => {
  eq(ticketIdIn('[DONE] HOI-31 — Journal tự dọn'), 'HOI-31')
  eq(ticketIdIn('🎟 SF-3 nhận việc — kit bins'), 'SF-3')
  eq(ticketIdIn('xong LOCAL-5 rồiLOCAL-6 tách dòng'), 'LOCAL-5')
})
t('ticketIdIn: KHÔNG khớp token thường (P0, v5, 123)', () => {
  eq(ticketIdIn('bug P0 fingerprint stale'), null)
  eq(ticketIdIn('bản v5 shipped'), null)
  eq(ticketIdIn('tin thường không có mã'), null)
})
t('isTicketMilestone: chỉ 🎟/[PLAN]/[DONE]/[REVIEW] là mốc', () => {
  assert(isTicketMilestone('🎟 HOI-27 nhận việc'), '🎟 phải là mốc')
  assert(isTicketMilestone('[PLAN] HOI-27 — card ticket'), '[PLAN] phải là mốc')
  assert(isTicketMilestone('[DONE] HOI-27 xong'), '[DONE] phải là mốc')
  assert(isTicketMilestone('[REVIEW] HOI-27 verdict ok'), '[REVIEW] phải là mốc')
  assert(!isTicketMilestone('tin thường nhắc HOI-27'), 'tin thường không phải mốc')
  assert(!isTicketMilestone(''), 'rỗng không phải mốc')
})
t('groupTicketCards: ghép đúng identifier + sort theo at + ticket không mốc vẫn có card', () => {
  const tickets = [
    { identifier: 'HOI-27', title: 'card ticket', status: 'building' },
    { identifier: 'HOI-31', title: 'journal clean', status: 'pr_open', pr_url: 'https://x/pull/150' },
  ]
  const msgs = [
    { at: 200, from: 'captain', text: '[PLAN] HOI-27 — card' },
    { at: 100, from: 'system', text: '🎟 HOI-27 nhận việc' },
    { at: 300, from: 'captain', text: '[DONE] HOI-31 — PR: https://x/pull/150' },
    { at: 150, from: 'captain', text: 'tin thường nhắc HOI-31 nhưng không phải mốc' },
  ]
  const cards = groupTicketCards(tickets, msgs)
  eq(cards.length, 2, '2 card')
  eq(cards[0].identifier, 'HOI-27')
  eq(cards[0].history.map(h => h.at), [100, 200], 'HOI-27 sort tăng at, lọc tin thường')
  eq(cards[0].status, 'building')
  eq(cards[1].identifier, 'HOI-31')
  eq(cards[1].prUrl, 'https://x/pull/150')
  eq(cards[1].history.length, 1)
})
t('ticketCardRow: DOM-safe + badge state + link PR không nổ toggle', () => {
  const doc = fakeDoc()
  const card = ticketCardRow(doc, { identifier: 'HOI-27', title: 'card ticket', status: 'pr_open', prUrl: 'https://x/pull/151', history: [{ at: 1, from: 'captain', text: '[DONE] HOI-27 xong' }] })
  assert(card.className.indexOf('tk-card') >= 0, 'class tk-card')
  eq(card.textContent.includes('HOI-27'), true, 'có identifier')
  eq(card.textContent.includes('[DONE] HOI-27 xong'), true, 'có dòng mốc')
  const link = card.children[0].children.find(c => c.tagName === 'a')
  assert(link, 'có link PR')
  eq(link.href, 'https://x/pull/151')
  assert(link._handlers.some(h => h.ev === 'click'), 'link PR có stopPropagation click')
})
t('ticketCardRow: click toggle class open (lịch sử mở/đóng)', () => {
  const doc = fakeDoc()
  const card = ticketCardRow(doc, { identifier: 'HOI-31', title: 't', status: 'done', history: [] })
  const click = card._handlers.find(h => h.ev === 'click')
  assert(click, 'card có handler click')
  click.fn()
  assert(card.classList.contains('open'), 'click 1 → open')
  click.fn()
  assert(!card.classList.contains('open'), 'click 2 → đóng')
  // lịch sử rỗng → dòng "(chưa có tin mốc nào)"
  eq(card.textContent.includes('(chưa có tin mốc nào)'), true)
})
t('HOI-27 ①: card khởi tạo open từ openIds (giữ qua rebuild)', () => {
  const doc = fakeDoc()
  const card = ticketCardRow(doc, { identifier: 'HOI-27', title: 't', status: 'building', history: [{ at: 1, from: 'captain', text: '[PLAN] HOI-27' }] }, { 'HOI-27': true })
  assert(card.classList.contains('open'), 'openIds có HOI-27 → card open ngay sau rebuild')
  const card2 = ticketCardRow(doc, { identifier: 'HOI-27', title: 't', status: 'building', history: [] }, {})
  assert(!card2.classList.contains('open'), 'openIds rỗng → card đóng')
  const card3 = ticketCardRow(doc, { identifier: 'HOI-31', title: 't', status: 'done', history: [] }, { 'HOI-27': true })
  assert(!card3.classList.contains('open'), 'openIds chỉ HOI-27 → HOI-31 đóng')
})
t('HOI-27 ①: click toggle cập nhật openIds (renderTickets rebuild không mất state)', () => {
  const doc = fakeDoc()
  const openIds = {}
  const card = ticketCardRow(doc, { identifier: 'HOI-31', title: 't', status: 'done', history: [] }, openIds)
  const click = card._handlers.find(h => h.ev === 'click')
  click.fn()
  eq(openIds['HOI-31'], true, 'click mở → openIds true')
  click.fn()
  eq(openIds['HOI-31'], false, 'click đóng → openIds false')
  // rebuild với openIds hiện tại → card vẫn open đúng state trước rebuild
  const rebuilt = ticketCardRow(doc, { identifier: 'HOI-31', title: 't', status: 'done', history: [] }, openIds)
  assert(!rebuilt.classList.contains('open'), 'rebuild sau click đóng → vẫn đóng')
})

console.log(results.join('\n'))
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS')
process.exit(fail ? 1 : 0)
