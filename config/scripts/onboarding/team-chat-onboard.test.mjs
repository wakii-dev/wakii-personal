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
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  parseApproveFingerprint,
  nextPluginAttempt,
  buildSampleSettings,
  mergeSampleOnlyIfAbsent,
  readStorageStrict,
  parseArgs,
  defaultUserDataDir,
  writeFileAtomic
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

// ---- HOI-24 cụm 5: parseArgs fail-loud, userData đa platform, write atomic ----

test('parseArgs: flag giá trị thiếu → throw fail-loud (không nuốt flag kế làm giá trị)', () => {
  assert.throws(() => parseArgs(['--room']), /thiếu giá trị/)
  assert.throws(() => parseArgs(['--room', '--enable']), /thiếu giá trị/)
  assert.throws(() => parseArgs(['--project-id']), /thiếu giá trị/)
  assert.throws(() => parseArgs(['--data-dir', '--prod']), /thiếu giá trị/)
  assert.throws(() => parseArgs(['--cli']), /thiếu giá trị/)
  // bình thường vẫn parse đúng
  const a = parseArgs(['--room', 'beta', '--project-id', 'p1', '--enable'])
  assert.equal(a.room, 'beta')
  assert.equal(a.projectId, 'p1')
  assert.equal(a.enable, true)
})

test('parseArgs: flag lạ vẫn throw như cũ', () => {
  assert.throws(() => parseArgs(['--biets']), /flag lạ/)
})

test('defaultUserDataDir: darwin/win32/linux + prod/dev + env override', () => {
  const H = '/home/x'
  assert.equal(
    defaultUserDataDir({ platform: 'darwin', home: H, prod: false }),
    '/home/x/Library/Application Support/orca-dev'
  )
  assert.equal(
    defaultUserDataDir({ platform: 'darwin', home: H, prod: true }),
    '/home/x/Library/Application Support/orca'
  )
  assert.equal(
    // join() trên máy POSIX ghép '/' — chỉ quan sát giá trị, không path-separator.
    defaultUserDataDir({ platform: 'win32', home: H, env: { APPDATA: 'C:\\App\\Roaming' } }),
    'C:\\App\\Roaming/orca-dev'
  )
  assert.equal(
    defaultUserDataDir({ platform: 'win32', home: H, env: {} }),
    `${H}/AppData/Roaming/orca-dev`
  )
  assert.equal(
    defaultUserDataDir({ platform: 'linux', home: H, env: { XDG_CONFIG_HOME: '/cfg' } }),
    '/cfg/orca-dev'
  )
  assert.equal(defaultUserDataDir({ platform: 'linux', home: H, env: {} }), `${H}/.config/orca-dev`)
})

test('writeFileAtomic: ghi đúng bytes, đè file cũ, không để lại file tmp', () => {
  const dir = mkdtempSync(join(tmpdir(), 'onboard-atomic-'))
  try {
    const file = join(dir, 'storage.json')
    writeFileAtomic(file, '{"a":1}\n')
    assert.equal(readFileSync(file, 'utf8'), '{"a":1}\n')
    writeFileAtomic(file, '{"a":2}\n')
    assert.equal(readFileSync(file, 'utf8'), '{"a":2}\n')
    const leftovers = readdirSync(dir).filter((f) => f.includes('.tmp-'))
    assert.deepEqual(leftovers, [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

console.log(`\n${passed}/${passed} PASS`)
