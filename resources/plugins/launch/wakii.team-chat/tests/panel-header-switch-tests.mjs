#!/usr/bin/env node
// HOI-48 (CEO 15/11) — header switch AUTONOMY hiện OFF dù settings enabled=true.
// Nguyên nhân: auSyncHeaderFromSettings chỉ mirror checkbox settings modal
// (default off); fillAutonomy (đọc storage) chỉ chạy khi settings modal mở →
// panel load / room change sau rebuild không ai nạp enabled từ storage.
// Fix: auSyncHeaderFromStorage sync TRỰC TIẾP từ storage ở mọi render path
// header vẽ lại (panel load + room change: click, auto-follow, fallback).
// Chạy: node tests/panel-header-switch-tests.mjs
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

let fail = 0
const results = []
async function t(name, fn) {
  try { await fn(); results.push('PASS ' + name) }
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

// Môi trường vm: extracted fns + stub call/document + state per-room.
// Trả { ctx, flush } — flush chờ microtask chain của promise .then chạy xong.
function mkSandbox(storage) {
  const els = {
    autonomyToggle: { checked: false },
    auHeaderToggle: { checked: false }
  }
  const ctx = {
    activeRoom: 'general',
    auDirty: false,
    auDirtyKey: null,
    auSavedEnabled: false,
    autonomyKey: function () { return 'team.chat.autonomy.' + ctx.activeRoom },
    call: function (method, params) {
      assert(method === 'storage.get', 'call sai method: ' + method)
      const key = params && params.key
      return Promise.resolve({ value: storage[key] })
    },
    document: { getElementById: (id) => els[id] || null }
  }
  ctx.__els = els
  const src = ['auFillShouldSkip', 'auStoredSwitchOn', 'auSyncHeaderFromSettings', 'auSyncHeaderFromStorage']
    .map(extractFn).join('\n')
  vm.runInNewContext(src, ctx, { filename: 'panel-header-switch-extract.js' })
  const flush = () => new Promise(r => setTimeout(r, 0))
  return { ctx, flush }
}

// ── JS parse sạch ──
await t('panel.html script parses (vm.Script)', () => {
  new vm.Script(main, { filename: 'panel-main.js' })
})

// ── HOI-48 ①: enabled=true → switch header ON sau render ──
await t('enabled=true → header switch ON sau khi sync từ storage', async () => {
  const { ctx, flush } = mkSandbox({ 'team.chat.autonomy.general': { enabled: true } })
  ctx.auSyncHeaderFromStorage()
  await flush()
  assert(ctx.__els.auHeaderToggle.checked === true, 'header switch phải ON, đang ' + ctx.__els.auHeaderToggle.checked)
  assert(ctx.__els.autonomyToggle.checked === true, 'settings toggle phải mirror ON')
  assert(ctx.auSavedEnabled === true, 'auSavedEnabled phải true (mốc decide modal confirm)')
})

// ── HOI-48 ②: enabled=false (hoặc chưa có settings) → switch OFF ──
await t('enabled=false → header switch OFF; storage trống → OFF', async () => {
  const off = mkSandbox({ 'team.chat.autonomy.general': { enabled: false } })
  off.ctx.auSyncHeaderFromStorage()
  await off.flush()
  assert(off.ctx.__els.auHeaderToggle.checked === false, 'enabled=false phải OFF')
  const empty = mkSandbox({})
  empty.ctx.auSyncHeaderFromStorage()
  await empty.flush()
  assert(empty.ctx.__els.auHeaderToggle.checked === false, 'storage trống phải OFF (không crash)')
})

// ── HOI-48 ③: room đổi giữa lúc chờ → KHÔNG apply giá trị room cũ; sync lại → room mới ──
await t('room đổi giữa chờ → bỏ qua giá trị room cũ; sync room mới → đúng giá trị room mới', async () => {
  const { ctx, flush } = mkSandbox({
    'team.chat.autonomy.oldroom': { enabled: true },
    'team.chat.autonomy.newroom': { enabled: false }
  })
  ctx.activeRoom = 'oldroom'
  ctx.auSyncHeaderFromStorage() // promise chưa resolve
  ctx.activeRoom = 'newroom' // room đổi trong lúc chờ
  await flush()
  // auStoredSwitchOn tính với key MỚI (storage.get key cũ trả enabled=true
  // nhưng room đã đổi → auStoredSwitchOn chạy trên settings room mới)
  assert(ctx.__els.auHeaderToggle.checked === false, 'không được dính enabled=true của room cũ')
  // sync lại cho room mới (render path room-change gọi lần nữa)
  ctx.auSyncHeaderFromStorage()
  await flush()
  assert(ctx.__els.auHeaderToggle.checked === false, 'room mới enabled=false → OFF')
  assert(ctx.auSavedEnabled === false, 'auSavedEnabled theo room mới')
})

// ── HOI-48 ④: settings modal mở + dirty cùng room → KHÔNG ghi đè lệch ──
await t('dirty cùng room (modal đang sửa chưa lưu) → sync không ghi đè header/toggle', async () => {
  const { ctx, flush } = mkSandbox({ 'team.chat.autonomy.general': { enabled: true } })
  ctx.auDirty = true
  ctx.auDirtyKey = ctx.autonomyKey()
  ctx.__els.auHeaderToggle.checked = false
  ctx.__els.autonomyToggle.checked = false
  ctx.auSyncHeaderFromStorage()
  await flush()
  assert(ctx.__els.auHeaderToggle.checked === false, 'dirty-guard phải chặn, header giữ nguyên')
  assert(ctx.__els.autonomyToggle.checked === false, 'dirty-guard phải chặn, toggle giữ nguyên')
  assert(ctx.auSavedEnabled === false, 'auSavedEnabled không bị đổi khi dirty')
})

// ── Wire: sync được gọi ở mọi render path header vẽ lại ──
await t('wire: auSyncHeaderFromStorage được gọi ở panel load + room click + auto-follow + fallback', () => {
  // panel load (khối khởi động cuối)
  assert(/\.then\(function \(\) \{ poll\(\); loadProviderData\(\); auSyncHeaderFromStorage\(\) \}\)/.test(main),
    'thiếu call auSyncHeaderFromStorage ở khối khởi động panel load')
  // room click handler
  assert(/renderRoomStatus\(\)\s*\n\s*auSyncHeaderFromStorage\(\)/.test(main),
    'thiếu call auSyncHeaderFromStorage trong room click handler')
  // auto-follow đổi room trong poll
  assert(/activeRoom = followId[\s\S]{0,200}auSyncHeaderFromStorage\(\)/.test(main),
    'thiếu call auSyncHeaderFromStorage trong auto-follow path')
  // fallback room đang mở biến mất
  assert(/activeRoom = roomList\[0\] \? roomList\[0\]\.id : 'general'\s*\n\s*auSyncHeaderFromStorage\(\)/.test(main),
    'thiếu call auSyncHeaderFromStorage trong fallback path')
})

const resultsLine = results.join('\n')
console.log(resultsLine)
if (fail > 0) { console.log('FAIL: ' + fail + '/' + results.length); process.exit(1) }
console.log('PASS ' + results.length + '/' + results.length)
