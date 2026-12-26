#!/usr/bin/env node
// planRoomSync — DB rooms sync theo worktree hiện tại:
//  - worktree đã bind room open → bỏ qua (không tạo trùng)
//  - room mở chưa worktree (room ma) cùng slug → gán bind
//  - slug trống / room deleted → tạo mới
//  - slug open đã bind worktree khác → không cướp
//  - rooms gốc không mutate; dirty = false khi không đổi
// Chạy: node tests/team-rooms-worktree-sync.test.mjs
import assert from 'node:assert/strict'
import { planRoomSync, slugifyRoomName } from '../lib/team-rooms-worktree-sync.mjs'

let fail = 0
const t = (name, fn) => { try { fn(); console.log(`PASS ${  name}`) } catch (e) { fail++; console.log(`FAIL ${  name  } — ${  e.message}`) } }

t('S1: slug leaf path + diacritics + đ', () => {
  assert.equal(slugifyRoomName('/a/b/dev-cli-test'), 'dev-cli-test')
  assert.equal(slugifyRoomName('C:\\repo\\Vocab Feat\\'), 'vocab-feat')
  assert.equal(slugifyRoomName('/x/Thuật-toàn'), 'thuat-toan')
  assert.equal(slugifyRoomName('/x/Đà-nẵng'), 'a-nang') // Đ hoa không decompose + toLowerCase sau đ→d (giống room-create)
  assert.equal(slugifyRoomName('/x/!!!'), '')
})

t('S2: worktree đã bind → bỏ qua, dirty=false', () => {
  const rooms = { dev: { status: 'open', worktree: '/w/dev' } }
  const r = planRoomSync(rooms, ['/W/Dev']) // match sau chuẩn hoá
  assert.equal(r.dirty, false)
  assert.equal(Object.keys(r.rooms).length, 1)
})

t('S3: room ma (open, thiếu worktree) cùng slug → gán bind', () => {
  const rooms = { demo: { status: 'open', feature: 'demo' } }
  const r = planRoomSync(rooms, ['/w/x/demo'])
  assert.equal(r.dirty, true)
  assert.equal(r.rooms.demo.worktree, '/w/x/demo')
  assert.equal(r.rooms.demo.status, 'open')
  assert.equal(rooms.demo.worktree, undefined, 'bản gốc không mutate')
})

t('S4: slug trống → tạo mới; slug deleted → đè tạo lại', () => {
  const r1 = planRoomSync({}, ['/w/x/fresh'])
  assert.equal(r1.dirty, true)
  assert.equal(r1.rooms.fresh.worktree, '/w/x/fresh')
  const r2 = planRoomSync({ old: { status: 'deleted', worktree: '/gone' } }, ['/w/x/old'])
  assert.equal(r2.rooms.old.status, 'open')
  assert.equal(r2.rooms.old.worktree, '/w/x/old')
})

t('S5: slug open đã bind worktree khác → không cướp', () => {
  const rooms = { shared: { status: 'open', worktree: '/w/a/shared' } }
  const r = planRoomSync(rooms, ['/w/b/shared'])
  assert.equal(r.dirty, false)
  assert.equal(r.rooms.shared.worktree, '/w/a/shared')
})

t('S6: nhiều path 1 lượt — path đầu tạo room, path sau trùng bind bỏ qua', () => {
  const r = planRoomSync({}, ['/w/a/one', '/W/A/One'])
  assert.equal(r.dirty, true)
  assert.equal(Object.keys(r.rooms).length, 1)
})

t('S7: path rỗng/relative bị bỏ qua (caller đã lọc, hàm vẫn an toàn)', () => {
  const r = planRoomSync({}, [''])
  assert.equal(r.dirty, false)
})

console.log(fail ? `FAIL ${  fail}` : 'ALL PASS')
process.exit(fail ? 1 : 0)
