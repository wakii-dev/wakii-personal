#!/usr/bin/env node
// Auto-follow worktree focus (task_27cd0de456a1):
//  - normWtPath: \→/ + bỏ trailing slash + lowercase
//  - matchWorktreeRoom: room có meta.worktree khớp path focus → room đó; rỗng/không khớp → null
//  - autoFollowWorktreePick: khớp + khác room đang mở → id mới; trùng/không khớp → null (giữ nguyên);
//    scope CTA create-room-from-worktree (CEO 16/11) — design chờ captain duyệt
//  - panel.html khai báo đủ: checkbox #autoFollowWt, lưu/load team.chat.settings.autoFollowWorktree (default ON)
// Chạy: node tests/panel-autofollow-worktree-tests.mjs
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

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

const HELPERS = [
  extractFn('normWtPath'),
  extractFn('matchWorktreeRoom'),
  extractFn('autoFollowWorktreePick'),
  extractFn('filterRoomsForWorktree'),
  extractFn('wtRoomListEmptyState'),
  extractFn('wtPathLeaf')
].join('\n')
// new Function(...)(args) parse thành new (Function(...)(args)) — tạo hàm trước, gọi sau.
const make = (body) => new Function(HELPERS + '\nreturn ' + body)()
const match = make('matchWorktreeRoom')
const pick = make('autoFollowWorktreePick')
const filterR = make('filterRoomsForWorktree')
const emptyState = make('wtRoomListEmptyState')
const leaf = make('wtPathLeaf')

const rooms = [
  { id: 'general', meta: null },
  { id: 'orca-story-x', meta: { worktree: '/Users/hoi/orca/workspaces/orca/story-x' } },
  { id: 'vocab', meta: { worktree: 'C:\\repo\\vocab\\feat' } }
]

// W1 — matchWorktreeRoom exact sau chuẩn hoá
t('W1: match khớp path chính xác (case + trailing slash bỏ qua)', () => {
  const hit = match(rooms, '/Users/hoi/orca/workspaces/orca/story-x/')
  assert(hit && hit.id === 'orca-story-x', 'hit: ' + JSON.stringify(hit))
})

// W2 — Windows backslash +.drive
t('W2: match path Windows backslash', () => {
  const hit = match(rooms, 'c:\\repo\\vocab\\feat')
  assert(hit && hit.id === 'vocab', 'hit: ' + JSON.stringify(hit))
})

// W3 — không khớp / path rỗng → null (giữ nguyên room)
t('W3: không khớp → null', () => {
  assert(match(rooms, '/other/path') === null, 'path lạ phải null')
  assert(match(rooms, '') === null, 'path rỗng phải null')
  assert(match(rooms, null) === null, 'path null phải null')
  assert(match([], '/x') === null, 'roomList rỗng phải null')
})

// W4 — autoFollowWorktreePick: khớp + khác room → id; trùng → null
t('W4: pick — đổi khi khớp room khác, null khi đã ở room đó', () => {
  assert(pick(rooms, '/users/hoi/orca/workspaces/orca/story-x', 'general') === 'orca-story-x',
    'khớp + khác room → id mới')
  assert(pick(rooms, '/users/hoi/orca/workspaces/orca/story-x', 'orca-story-x') === null,
    'đang ở đúng room → null (không re-render)')
  assert(pick(rooms, '/nope', 'general') === null, 'không khớp → null (giữ nguyên)')
})

// W5 — wiring panel: checkbox + settings lưu/load + poll gọi pick
t('W5: panel.html wiring — checkbox #autoFollowWt + settings key + poll hook', () => {
  assert(html.includes("id=\"autoFollowWt\""), 'thiếu checkbox #autoFollowWt trong settings')
  assert(main.includes("autoFollowOn = document.getElementById('autoFollowWt').checked"),
    'saveSettings phải đọc checkbox')
  assert(main.includes('autoFollowWorktree: autoFollowOn'),
    'storage.set team.chat.settings phải có autoFollowWorktree')
  assert(main.includes('rs[2].value.autoFollowWorktree === false'),
    'load phải default ON — chỉ tắt khi === false')
  assert(main.includes('autoFollowWorktreePick(roomList, projR.currentPath, activeRoom)'),
    'poll mỗi tick phải gọi autoFollowWorktreePick với projects.currentPath')
})

// F1 — filter ON: chỉ general + room khớp worktree (CEO 10/11: logic đúng
// tuyệt đối, không fallback — activeRoom không khớp worktree BỊ ẨN)
t('F1: filter ON — chỉ general + room khớp worktree, activeRoom không khớp bị ẩn', () => {
  const out = filterR(rooms, '/users/hoi/orca/workspaces/orca/story-x', 'vocab')
  const ids = out.map(r => r.id)
  assert(ids.includes('general'), 'general luôn hiện')
  assert(ids.includes('orca-story-x'), 'room khớp worktree hiện')
  assert(!ids.includes('vocab'), 'activeRoom không khớp worktree bị ẩn (không fallback)')
  assert(!ids.includes('nonexist') && ids.length === 2, 'đúng 2 room, room lạ không sinh')
})
// F1b — CEO 10/11: logic đúng tuyệt đối, không fallback — worktree NULL (floating) ẩn khi ON
t('F1b: filter ON — room worktree NULL (floating) bị ẩn', () => {
  const out = filterR(rooms, '/users/hoi/orca/workspaces/orca/story-x', 'vocab')
  const ids = out.map(r => r.id)
  assert(ids.includes('general'), 'general luôn hiện')
  assert(!ids.includes('nonexist'), 'room lạ vẫn ẩn')
})
// F1c — room không có meta (undefined) không crash, bị ẩn khi ON
t('F1c: filter ON — room không meta bị ẩn không crash', () => {
  const out = filterR([{ id: 'general', meta: null }, { id: 'nometa' }], '/users/hoi/orca/workspaces/orca/story-x', 'nometa')
  assert(out.length === 1 && out[0].id === 'general', 'chỉ general còn')
})
// F2 — filter ON, activeRoom = room khớp → không nhân bản
t('F2: filter ON — activeRoom trùng room khớp → không lặp', () => {
  const ids = filterR(rooms, '/users/hoi/orca/workspaces/orca/story-x', 'orca-story-x').map(r => r.id)
  assert(ids.filter(i => i === 'orca-story-x').length === 1, 'không nhân bản room khớp')
  assert(ids.length === 2, 'general + room khớp')
})
// F3 — filter OFF (path rỗng) → nguyên list
t('F3: filter OFF (path rỗng/null) → nguyên list tất cả room', () => {
  assert(filterR(rooms, null, 'vocab') === rooms, 'path null trả nguyên tham chiếu list')
  assert(filterR(rooms, '', 'vocab').length === 3, 'path rỗng trả đủ 3 room')
  assert(filterR(null, '/x', 'a').length === 0, 'list null → rỗng, không crash')
})
// F4 — wiring panel: renderRooms lọc qua filterRoomsForWorktree + toggle OFF re-render
t('F4: panel wiring — renderRooms dùng filter + autoFollowOn gate + toggle OFF re-render', () => {
  assert(main.includes('filterRoomsForWorktree(roomList, autoFollowOn ? currentWtPath : null, activeRoom)'),
    'renderRooms phải lọc, gate theo autoFollowOn')
  assert(main.includes('currentWtPath = projR.currentPath || null'),
    'poll phải cập nhật currentWtPath từ projects.currentPath')
  assert(main.includes('renderRooms() // tắt auto-follow → hiện lại đầy đủ room list ngay'),
    'saveSettings toggle OFF phải renderRooms lại')
})

// E1 — HOI-59 hướng A (CEO 16/11): wtRoomListEmptyState — follow ON + path có +
// không room khớp → CTA empty-state; còn lại → false.
t('E1: empty-state — follow ON + no-match → true; OFF/path rỗng/khớp → false', () => {
  const wt = '/users/hoi/orca/workspaces/orca/story-x'
  assert(emptyState(rooms, wt, true) === false, 'path khớp room → false (bình thường)')
  assert(emptyState(rooms, '/nope', true) === true, 'follow ON + không khớp → true')
  assert(emptyState(rooms, '/nope', false) === false, 'follow OFF → false')
  assert(emptyState(rooms, '', true) === false, 'path rỗng → false')
  assert(emptyState(rooms, null, true) === false, 'path null → false')
  assert(emptyState([], wt, true) === false, 'list rỗng → false (chưa load, không CTA)')
})

// E2 — wtPathLeaf: leaf cuối chuẩn hoá backslash; rỗng → ''
t('E2: wtPathLeaf — leaf cuối + backslash + rỗng', () => {
  assert(leaf('/a/b/repo-x') === 'repo-x', 'leaf cuối')
  assert(leaf('C:\\u\\w\\Main X') === 'Main X', 'backslash chuẩn hoá')
  assert(leaf('') === '' && leaf(null) === '', 'rỗng/null → rỗng')
})

// E3 — wiring CTA: renderRooms render #wtEmptyCta trước filter (chỉ card CTA,
// không general không room cũ) + nút #wtCreateRoomBtn prefill nrRepo.
t('E3: wiring CTA — wtEmptyCta + wtCreateRoomBtn + prefill nrRepo + guard trước filter', () => {
  assert(main.includes("card.id = 'wtEmptyCta'"), 'thiếu empty-state card #wtEmptyCta')
  assert(main.includes('Worktree này chưa có room'), 'thiếu text CTA')
  assert(main.includes("btn.id = 'wtCreateRoomBtn'"), 'thiếu nút #wtCreateRoomBtn')
  assert(main.includes("btn.textContent = 'Tạo room'"), 'thiếu label Tạo room')
  assert(main.includes('wtRoomListEmptyState(roomList, currentWtPath, autoFollowOn)'),
    'renderRooms phải gate empty-state bằng helper')
  assert(main.indexOf('wtRoomListEmptyState(roomList, currentWtPath, autoFollowOn)') <
    main.indexOf('filterRoomsForWorktree(roomList, autoFollowOn ? currentWtPath : null, activeRoom)'),
    'guard empty-state phải đứng TRƯỚC filter (chỉ card, không list)')
  assert(main.includes("(window.projects && window.projects.current) || wtPathLeaf(currentWtPath)"),
    'nút Tạo room phải prefill nrRepo từ projects.current hoặc leaf worktree path')
  assert(main.includes("ri.value = cur"), 'prefill phải ghi vào nrRepo')
})

let pass = 0
results.forEach(r => { console.log(r); if (r.startsWith('PASS')) pass++ })
console.log(`TOTAL ${pass} PASS / ${fail} FAIL`)
process.exit(fail ? 1 : 0)
