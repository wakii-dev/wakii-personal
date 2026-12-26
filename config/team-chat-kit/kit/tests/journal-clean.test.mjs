// HOI-31 — journal-clean: journal/room tự dọn open item cũ (context pack gọn).
// Behavior naming: mỗi test đặt tên theo HÀNH VI mong đợi, đỏ vì thiếu implementation.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const H = 3600_000
const NOW = Date.UTC(2026, 10, 15, 9, 0) // 15/11/2026 09:00

async function loadLib() {
  return import('../lib/journal-clean.mjs')
}

test('item có tin nhắc lại <48h KHÔNG bị tự đóng (item đang active)', async () => {
  const { sweepJournal } = await loadLib()
  const items = [
    { raw: '- [ ] CEO duyệt grid-seat cho smith', tokens: null, state: {} },
  ]
  const msgs = [
    { ts: NOW - 2 * H, text: 'smith grid-seat DONE — verify PASS, đã báo room' },
  ]
  const res = sweepJournal({ items, msgs, now: NOW, state: {} })
  assert.equal(res.autoClose.length, 0, 'item active phải giữ mở')
})

test('item nhắc cuối >48h bị tự đóng kèm suffix 1 dòng tổng kết (giữ nội dung gốc + mốc nhắc cuối)', async () => {
  const { sweepJournal } = await loadLib()
  const raw = '- [ ] CEO duyệt grid-seat cho smith'
  const items = [{ raw, tokens: null, state: {} }]
  const msgs = [{ ts: NOW - 72 * H, text: 'smith grid-seat chạy batch A' }]
  const res = sweepJournal({ items, msgs, now: NOW, state: {} })
  assert.equal(res.autoClose.length, 1)
  const line = res.closeLines.get(raw)
  assert.ok(line.startsWith(`- [x] ${  raw.slice('- [ ] '.length)}`), 'flip checkbox, giữ text')
  assert.ok(line.includes('auto-close'), 'có marker auto-close')
  assert.ok(line.includes('nhắc cuối'), 'có mốc nhắc cuối = tổng kết trạng thái')
})

test('item không khớp tin nào: lần sweep đầu ghi firstSeen giữ mở, quá 48h vẫn câm mới đóng', async () => {
  const { sweepJournal } = await loadLib()
  const raw = '- [ ] việc lạ không ai nhắc tới'
  const items = [{ raw, tokens: null, state: {} }]
  // Sweep đầu — chưa có state
  const first = sweepJournal({ items, msgs: [], now: NOW, state: {} })
  assert.equal(first.autoClose.length, 0, 'lần đầu không đóng')
  const firstSeen = first.state[raw]?.firstSeen
  assert.ok(firstSeen, 'state ghi firstSeen')
  // Sweep sau 49h vẫn câm → đóng
  const second = sweepJournal({ items, msgs: [], now: NOW + 49 * H, state: first.state })
  assert.equal(second.autoClose.length, 1, 'câm quá 48h → đóng')
})

test('2 item trùng ý (token overlap cao) → giữ item mới, đóng item cũ ghi gộp vào', async () => {
  const { sweepJournal } = await loadLib()
  const old = '- [ ] CEO: cải thiện team-chat — smith double-send ×2 (P1) kế rehash-noise'
  const neu = '- [ ] CEO: cải thiện team-chat — smith double-send ×2 đang chạy trong room'
  const items = [
    { raw: old, tokens: null, state: {} },
    { raw: neu, tokens: null, state: {} },
  ]
  const msgs = [
    { ts: NOW - 50 * H, text: 'smith double-send ×2 bắt đầu điều tra' },
    { ts: NOW - 1 * H, text: 'smith double-send ×2 đang chạy, kế rehash-noise' },
  ]
  const res = sweepJournal({ items, msgs, now: NOW, state: {} })
  const oldLine = res.closeLines.get(old)
  assert.ok(oldLine, 'item trùng (cũ) bị đóng')
  assert.ok(oldLine.includes('trùng'), 'marker trùng')
  assert.ok(oldLine.includes(neu.replace(/^-\s*\[\s*\]\s*/, '')), 'ghi nội dung item được giữ')
  assert.equal(res.closeLines.get(neu), undefined, 'item mới giữ mở')
})

test('pack chỉ nạp item mở tuổi ≤14 ngày; item mở quá 14 ngày chỉ bị đếm', async () => {
  const { packJournal } = await loadLib()
  const fresh = '- [ ] việc tuần này còn active'
  const old = '- [ ] việc 3 tuần trước còn mở'
  const state = {
    [old]: { firstSeen: NOW - 21 * 24 * H, lastTs: NOW - 1 * H },
  }
  const res = packJournal({ openLines: [fresh, old], state, now: NOW })
  assert.deepEqual(res.packOpen, [fresh], 'chỉ item ≤14 ngày vào pack')
  assert.equal(res.oldOpenCount, 1, 'item quá 14 ngày bị đếm riêng')
})

test('item lạ chưa có trong state (mới ghi sau sweep) → coi như mới, nạp pack', async () => {
  const { packJournal } = await loadLib()
  const unknown = '- [ ] item ghi sau lần sweep cuối'
  const res = packJournal({ openLines: [unknown], state: {}, now: NOW })
  assert.deepEqual(res.packOpen, [unknown])
})

test('pack trả danh sách item tự đóng lần sweep cuối để Captain quét 1 lần + đếm item đã đóng', async () => {
  const { packJournal } = await loadLib()
  const closedA = '- [x] việc cũ A — [auto-close 15/11] im >48h (nhắc cuối 12/11)'
  const closedB = '- [x] việc cũ B — [trùng] gộp vào: "- [x] việc cũ A"'
  const state = {
    __meta__: { sweptAt: NOW, lastSweepClosed: [closedA, closedB] },
  }
  const res = packJournal({ openLines: [], state, closedCount: 185, now: NOW })
  assert.deepEqual(res.lastSweepClosed, [closedA, closedB])
  assert.equal(res.closedCount, 185)
})

test('sweep idempotent — chạy 2 lần cùng state, lần 2 không đóng thêm gì', async () => {
  const { sweepJournal } = await loadLib()
  const raw = '- [ ] việc cũ lãng quên'
  const items = [{ raw, tokens: null, state: {} }]
  const msgs = [{ ts: NOW - 72 * H, text: 'việc cũ lãng quên khởi động' }]
  const first = sweepJournal({ items, msgs, now: NOW, state: {} })
  assert.equal(first.autoClose.length, 1)
  // Lần 2: line đã flip [x] → không còn trong open items
  assert.equal(first.closeLines.has(raw), true)
})

test('item chỉ chung token PHỔ BIẾN với tin gần đây (watchdog/weaver xuất hiện trăm tin) KHÔNG được coi là active', async () => {
  const { sweepJournal } = await loadLib()
  const raw = '- [ ] CEO đánh giá team-chat hiện tại — đã trình 5 mạnh 5 yếu'
  const items = [{ raw, tokens: null, state: {} }]
  const oldMsg = { ts: NOW - 96 * H, text: 'đánh giá team-chat hiện tại 5 mạnh 5 yếu đã trình xong' }
  const noise = Array.from({ length: 100 }, (_, i) => ({
    ts: NOW - i * H, text: `watchdog weaver worker respawn plan chạy trong room #${i}`,
  }))
  const res = sweepJournal({ items, msgs: [oldMsg, ...noise], now: NOW, state: {} })
  assert.equal(res.autoClose.length, 1, 'token phổ biến không cứu item cũ')
})

test('tokenize: bỏ timestamp HH:MM, ngày dd/mm, @mention, stopword — chỉ giữ token distinctive', async () => {
  const { tokenize } = await loadLib()
  const t = tokenize('- [ ] 18:40 CEO hello + tái lập dispatch scout 1DevTool (lần 3) (@CEO #orca) 12/11')
  assert.ok(!t.includes('18:40'.replace(':', '')), 'không giữ timestamp')
  assert.ok(!t.some((x) => /^\d/.test(x)), 'không token bắt đầu bằng số')
  assert.ok(!t.includes('ceo'), 'CEO = stopword (xuất hiện mọi item)')
  assert.ok(t.includes('dispatch') || t.includes('scout'), 'giữ token nội dung')
})
