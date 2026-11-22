#!/usr/bin/env node
// HOI-77 — Bot WIP Milestone + live chip: kiểm cả 2 tầng bằng nội dung thật
// của panel.html + main.mjs (logic chip chạy trong renderRoomStatus — inline,
// nên assert marker + ngưỡng màu bằng string/pattern):
//   Tầng 1: hand-off text mang chỉ dẫn milestone giữa turn (autonomy-handoff.mjs)
//   Tầng 2: slot roomStatus.autonomy.live (workers DB) + chip 'name · 12ph'
//           dot xanh <10ph / cam <20ph / đỏ ≥20ph, tick 2s tự cập nhật
// Chạy: node tests/panel-hoi77-live-tests.mjs
import { readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const testsDir = dirname(fileURLToPath(import.meta.url))
const PLUGIN = resolve(testsDir, '..')
const panel = readFileSync(join(PLUGIN, 'panel.html'), 'utf8')
const mainMjs = readFileSync(join(PLUGIN, 'main.mjs'), 'utf8')
const handoff = readFileSync(resolve(PLUGIN, '..', '..', '..', '..', 'src', 'main', 'team-chat', 'lib', 'autonomy-handoff.mjs'), 'utf8')

let fail = 0
const t = (name, fn) => { try { fn(); console.log('PASS ' + name) } catch (e) { fail++; console.log('FAIL ' + name + ' — ' + e.message) } }
const assert = (c, m) => { if (!c) throw new Error(m || 'assert failed') }

t('Tầng 1: hand-off text bắt bot post milestone giữa turn', () => {
  assert(handoff.includes("🔧 ${botName}: đang <việc>"), 'khuôn milestone thiếu trong autonomyHandoffText')
  assert(handoff.includes('đổi giai đoạn'), 'điều kiện đổi giai đoạn thiếu')
})

t('Tầng 2: main.mjs publish slot live từ workers DB (không gọi CLI)', () => {
  assert(mainMjs.includes('AS last_msg_at'), 'query last_msg_at thiếu')
  assert(mainMjs.includes("w.ended_at IS NULL"), 'phải lọc worker còn giữ ghế')
  assert(mainMjs.includes('live: auLive'), 'slot auExtras.live thiếu')
})

t('Tầng 2: panel chip LIVE dot theo độ tươi hoạt động', () => {
  assert(panel.includes('HOI-77 LIVE'), 'marker chip LIVE thiếu')
  assert(panel.includes("mins < 10 ? '#3fb96f'"), 'ngưỡng xanh <10ph sai')
  assert(panel.includes("mins < 20 ? '#e0a97a'"), 'ngưỡng cam <20ph sai')
  assert(panel.includes("'#e0a97a' : '#c24040'"), 'ngưỡng đỏ ≥20ph sai')
  assert(panel.includes('last_msg_at'), 'phải dùng tin cuối bot (im lặng vẫn sống)')
  assert(panel.includes('tick 2s'), 'ghi chú cập nhật tự động thiếu')
})
process.exit(fail ? 1 : 0)
