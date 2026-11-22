#!/usr/bin/env node
// Allowlist passthrough team.chat.roomStatus (CEO duyệt mục 2): field object từ
// nguồn cấu hình (mặc định room-info/<room>.json field release) merge thẳng vào
// slot — chip panel mới không phải sửa main.mjs. Helper thuần → test với reader giả.
// Chạy: node kit/tests/room-status-passthrough.test.mjs
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = mkdtempSync(join(tmpdir(), 'tc-pass-'))
try {
  const { roomStatusPassthrough, ROOM_STATUS_ALLOWLIST_DEFAULT } = await import(join(PLUGIN, '..', 'main.mjs'))

  const files = {}
  const readRaw = (p) => files[p] ?? null
  const ri = (room) => join(root, 'room-info', room + '.json')

  // 1) mặc định: allowlist đăng ký sẵn room-info/<room>.json field release
  const src = ROOM_STATUS_ALLOWLIST_DEFAULT.passthrough[0]
  if (src.file !== 'room-info/{room}.json' || !src.fields.includes('release')) {
    throw new Error('1) mặc định phải gồm room-info/{room}.json field release: ' + JSON.stringify(src))
  }

  // 2) release object trong room-info → merge ra; field thiếu/sai kiểu bỏ qua
  files[ri('orca')] = JSON.stringify({ release: { state: 'GREEN', tag: 'v2.3.12', at: '2026-11-12' }, probe: 'not-object' })
  const out = roomStatusPassthrough(ROOM_STATUS_ALLOWLIST_DEFAULT, 'orca', readRaw, root)
  if (!out || out.release?.tag !== 'v2.3.12') throw new Error('2) release không được merge: ' + JSON.stringify(out))
  if ('probe' in out) throw new Error('2) field ngoài allowlist bị merge')

  // 3) room khác không có file → null (không đụng room khác)
  if (roomStatusPassthrough(ROOM_STATUS_ALLOWLIST_DEFAULT, 'weaver', readRaw, root) !== null) {
    throw new Error('3) room thiếu file phải trả null')
  }

  // 4) allowlist override thêm nguồn + field: field mới merge được không sửa main.mjs
  files[ri('orca')] = JSON.stringify({ release: { state: 'RED', tag: 'x', at: '' }, tcGate2: { state: 'GREEN' } })
  const allow2 = { passthrough: [
    { file: 'room-info/{room}.json', fields: ['release', 'tcGate2'] },
    { file: 'extra/{room}.json', fields: ['flag'] },
  ] }
  files[join(root, 'extra', 'orca.json')] = JSON.stringify({ flag: { on: true } })
  const out2 = roomStatusPassthrough(allow2, 'orca', readRaw, root)
  if (out2?.release?.state !== 'RED' || out2?.tcGate2?.state !== 'GREEN' || out2?.flag?.on !== true) {
    throw new Error('4) override allowlist merge sai: ' + JSON.stringify(out2))
  }

  // 5) JSON hỏng / field rỗng → bỏ qua, không ném
  files[ri('orca')] = '{broken'
  if (roomStatusPassthrough(ROOM_STATUS_ALLOWLIST_DEFAULT, 'orca', readRaw, root) !== null) throw new Error('5) JSON hỏng phải bỏ qua')

  console.log('room-status-passthrough: XANH — allowlist merge đúng, room thiếu file bỏ qua, override mở rộng được')
  process.exit(0)
} catch (e) {
  console.error('room-status-passthrough: ĐỎ — ' + ((e && e.message) || e))
  process.exitCode = 1
} finally {
  try { rmSync(root, { recursive: true, force: true }) } catch { /* tmp best-effort */ }
}
