#!/usr/bin/env node
// HOI-76 — Timeline trong panel: groupTicketCards gộp events
// kind='ticket.timeline' vào lịch sử card (dòng '⏱ <stage>', sort theo ts) —
// helper PURE trong panel.html, pattern panel-hoi27-tickets-tests.
// Chạy: node tests/panel-hoi76-timeline-tests.mjs
import { readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const testsDir = dirname(fileURLToPath(import.meta.url))
const PLUGIN = resolve(testsDir, '..')
const html = readFileSync(join(PLUGIN, 'panel.html'), 'utf8')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
const main = scripts[scripts.length - 1]

let fail = 0
const t = (name, fn) => { try { fn(); console.log('PASS ' + name) } catch (e) { fail++; console.log('FAIL ' + name + ' — ' + e.message) } }
const assert = (c, m) => { if (!c) throw new Error(m || 'assert failed') }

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

// Stub các helper panel mà groupTicketCards dùng (isTicketMilestone/ticketIdIn
// là helper thật nhưng sống ở scope khác — stub đúng hợp đồng HOI-27).
const ctx = {
  isTicketMilestone: (t) => /\[(PLAN|DONE|REVIEW|DESIGN|MINDMAP)\]|^DONE\b/.test(String(t || '')),
  ticketIdIn: (t) => (String(t || '').match(/[A-Z][A-Z0-9]+-\d+/) || [''])[0],
  JSON
}
vm.createContext(ctx)
vm.runInContext(extractFn('groupTicketCards'), ctx)
const groupTicketCards = ctx.groupTicketCards

const tickets = [
  { identifier: 'HOI-76', title: 'Timeline', status: 'review', pr_url: null },
  { identifier: 'HOI-99', title: 'Khác', status: 'queued' }
]
const msgs = [
  { at: 100, from: 'forge', text: 'DONE HOI-76 — ① ② ③' },
  { at: 110, from: 'captain', text: 'tin thường không phải mốc' }
]
const timeline = [
  { ts: 50, payload: JSON.stringify({ ticket: 'HOI-76', stage: 'claim', actor: 'forge' }) },
  { ts: 60, payload: JSON.stringify({ ticket: 'HOI-76', stage: 'handoff', actor: 'autonomy', note: '@forge nhiệm vụ' }) },
  { ts: 70, payload: JSON.stringify({ ticket: 'HOI-76', stage: 'review', from: 'building' }) },
  { ts: 80, payload: 'rác không parse được' },
  { ts: 90, payload: JSON.stringify({ ticket: 'HOI-99', stage: 'claim', actor: 'x' }) }
]

t('timeline gộp vào history đúng ticket, sort theo ts', () => {
  const cards = groupTicketCards(tickets, msgs, timeline)
  const c = cards[0]
  assert(c.identifier === 'HOI-76', 'card sai')
  assert(c.history.length === 4, 'phải có 1 tin DONE + 3 event, got ' + c.history.length)
  assert(c.history[0].at === 50 && c.history[0].text.includes('claim'), 'event đầu phải là claim @50')
  assert(c.history[1].text.includes('handoff') && c.history[1].text.includes('@forge nhiệm vụ'), 'note mất')
  assert(c.history[2].text.includes('review') && c.history[2].text.includes('building'), 'from-status mất')
  assert(c.history[3].at === 100 && c.history[3].text.startsWith('DONE'), 'tin DONE phải sort sau event @70')
  const c99 = cards[1]
  assert(c99.history.length === 1 && c99.history[0].text.includes('claim'), 'timeline của ticket khác không được lọt card HOI-76')
})

t('payload rác không giết ghép card', () => {
  const cards = groupTicketCards(tickets, [], [{ ts: 1, payload: 'rác' }, { ts: 2, payload: null }, null])
  assert(cards.length === 2 && cards[0].history.length === 0, 'rác phải bỏ qua, không crash')
})

t('không truyền timeline (caller cũ) vẫn chạy như HOI-27', () => {
  const cards = groupTicketCards(tickets, msgs)
  assert(cards[0].history.length === 1, 'chỉ tin DONE')
})

t('chip: panel có render ticket chip timeline', () => {
  assert(main.includes("HOI-76 TIMELINE"), 'marker chip HOI-76 thiếu trong panel.html')
  assert(main.includes('tkOpenIds[tk.identifier] = true'), 'chip phải mở card trong tickets view')
})
process.exit(fail ? 1 : 0)
