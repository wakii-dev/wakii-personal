#!/usr/bin/env node
// team-chat-onboard.test — zero-dep test cho config/scripts/onboarding/team-chat-onboard.mjs
// (HOI-21 mục 7, pattern rehash-kit.test.mjs). Contract:
//   1) parseApproveFingerprint: bắt ap1-… từ output exit 3 của `plugin dev load`;
//      output không chứa fingerprint → throw fail-loud (không retry mù).
//   2) nextPluginAttempt: exit 0 → done; exit 3 + fingerprint → retry; exit 3
//      không fingerprint → throw; exit khác → throw kèm hướng dẫn daemon.
//   3) buildSampleSettings: stateIds là NAME ('Todo') — Linear API nhận name;
//      enabled mặc định false; projectId rỗng được phép.
//   4) mergeSampleOnlyIfAbsent: ghi CHỈ khi key chưa có; key đã có → không đổi
//      bytes (idempotent 2 lần); storage.json hỏng JSON → throw KHÔNG ghi đè.
import assert from 'node:assert/strict'
import {
  parseApproveFingerprint,
  nextPluginAttempt,
  buildSampleSettings,
  mergeSampleOnlyIfAbsent,
  readStorageStrict
} from './team-chat-onboard.mjs'

let passed = 0
function test(name, fn) {
  fn()
  passed += 1
  console.log(`PASS ${name}`)
}

test('parseApproveFingerprint bắt ap1-… từ output exit 3', () => {
  const out =
    'Loading needs approval. Re-run:\n  orca plugin dev load ./wakii.team-chat --approve ap1-AbC123-_x='
  assert.equal(parseApproveFingerprint(out), 'ap1-AbC123-_x=')
})

test('parseApproveFingerprint fail-loud khi output không chứa fingerprint', () => {
  assert.throws(() => parseApproveFingerprint('không có gì hết'), /fingerprint/)
  assert.throws(() => parseApproveFingerprint(''), /fingerprint/)
})

test('nextPluginAttempt: exit 0 → done', () => {
  assert.deepEqual(nextPluginAttempt(0, ''), { done: true })
})

test('nextPluginAttempt: exit 3 + fingerprint → retry --approve', () => {
  const out = 're-run: orca plugin dev load <dir> --approve ap1-zz9'
  assert.deepEqual(nextPluginAttempt(3, out), { done: false, retryWith: ['--approve', 'ap1-zz9'] })
})

test('nextPluginAttempt: exit 3 không fingerprint → throw (không retry mù)', () => {
  assert.throws(() => nextPluginAttempt(3, 'nothing here'), /fingerprint/)
})

test('nextPluginAttempt: exit khác → throw kèm hướng dẫn daemon', () => {
  assert.throws(() => nextPluginAttempt(1, 'daemon down'), /daemon|dev app/)
})

test('buildSampleSettings: stateIds là NAME, enabled mặc định false', () => {
  const s = buildSampleSettings({})
  assert.equal(s.enabled, false)
  assert.deepEqual(s.taskSource, { kind: 'linear', projectId: '', stateIds: ['Todo'] })
  assert.equal(s.maxConcurrent, 1)
  assert.equal(s.lastSeenIssueAt, null)
})

test('buildSampleSettings: nhận --enable + projectId', () => {
  const s = buildSampleSettings({ enabled: true, projectId: 'bef05e5a' })
  assert.equal(s.enabled, true)
  assert.equal(s.taskSource.projectId, 'bef05e5a')
})

test('readStorageStrict: hỏng JSON → throw', () => {
  assert.throws(() => readStorageStrict('{không phải json'), /JSON|storage/)
  assert.throws(() => readStorageStrict('[1,2]'), /JSON|storage/)
})

test('mergeSampleOnlyIfAbsent: key chưa có → thêm đúng 1 key, giữ key cũ', () => {
  const existing = { 'team.chat.tail': ['x'] }
  const sample = buildSampleSettings({})
  const next = mergeSampleOnlyIfAbsent(existing, 'team.chat.autonomy.orca', sample)
  assert.equal(next.merged, true)
  assert.deepEqual(next.next['team.chat.autonomy.orca'], sample)
  assert.deepEqual(next.next['team.chat.tail'], ['x'])
})

test('mergeSampleOnlyIfAbsent: key đã có → KHÔNG đổi (idempotent)', () => {
  const key = 'team.chat.autonomy.orca'
  const existing = {
    [key]: { enabled: true, taskSource: { kind: 'linear', projectId: 'mine', stateIds: ['Todo'] } }
  }
  const r1 = mergeSampleOnlyIfAbsent(existing, key, buildSampleSettings({}))
  assert.equal(r1.merged, false)
  assert.deepEqual(r1.next, existing)
  // Chạy 2 lần liên tiếp → lần 2 không đổi gì nữa
  const r2 = mergeSampleOnlyIfAbsent(r1.next, key, buildSampleSettings({}))
  assert.equal(r2.merged, false)
  assert.deepEqual(r2.next, existing)
})

console.log(`\n${passed}/${passed} PASS`)
