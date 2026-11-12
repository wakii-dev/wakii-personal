#!/usr/bin/env node
// rehash-kit.test — zero-dep test cho config/scripts/rehash-kit.mjs (CEO 12/11 mục 4).
// Contract:
//   1) kit.json dump KHÔNG sinh escape \uXXXX (noise python json.dump ensure_ascii) —
//      nội dung non-ASCII giữ nguyên dạng UTF-8 thật.
//   2) kitHash ghi = computeKitHash(kit dir) thật.
//   3) fingerprint bundled entry cập nhật = hashPackagedPluginTree(launcher dir).
//   4) Chạy 2 lần (tree không đổi) → lần 2 KHÔNG đổi bytes — "diff chỉ còn thay đổi thật".
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const HERE = import.meta.dirname
const { rehashKit } = await import(path.join(HERE, 'rehash-kit.mjs'))
const { computeKitHash } = await import(
  pathToFileURL(path.join(HERE, '..', '..', 'resources/plugins/launch/wakii.team-chat/main.mjs'))
)

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rehash-kit-test-'))
const kitDir = path.join(root, 'kit')
const launcherDir = path.join(root, 'fixture.kit')
const bundledFile = path.join(root, 'bundled-plugins.json')
// computeKitHash quét skills/ + agents/ + bin/ — fixture cần đủ 3 dirs
fs.mkdirSync(path.join(kitDir, 'bin'), { recursive: true })
fs.mkdirSync(path.join(kitDir, 'skills'), { recursive: true })
fs.mkdirSync(path.join(kitDir, 'agents'), { recursive: true })
fs.mkdirSync(launcherDir, { recursive: true })
fs.writeFileSync(path.join(kitDir, 'bin', 'demo'), '#!/bin/bash\necho demo\n')
fs.writeFileSync(path.join(launcherDir, 'main.mjs'), 'export const x = 1\n')
// kit.json mô phỏng noise: \u1ebf = ế — escape tường minh như json.dump python đã ghi
fs.writeFileSync(
  path.join(kitDir, 'kit.json'),
  '{\n  "version": "9.9.9",\n  "kitHash": "deadbeefdeadbeef",\n  "note": "ti\\u1ebfng Vi\\u1ec7t \\u2713"\n}\n'
)
fs.writeFileSync(
  bundledFile,
  `${JSON.stringify({ plugins: [{ pluginKey: 'fixture.kit', contentHash: 'old-fp' }] }, null, 2)}\n`
)

// 1+2) rehash 1: kit.json sạch escape + kitHash đúng cây
const r1 = await rehashKit({ kitDir, launcherDir, bundledFile, pluginKey: 'fixture.kit' })
const kitJsonRaw = fs.readFileSync(path.join(kitDir, 'kit.json'), 'utf8')
assert.ok(
  !kitJsonRaw.includes('\\u'),
  `1) kit.json còn escape \\u sau rehash (noise chưa sạch):\n${kitJsonRaw}`
)
const kitJson = JSON.parse(kitJsonRaw)
assert.equal(kitJson.note, 'tiếng Việt ✓', '1) mất nội dung non-ASCII khi dump')
assert.equal(kitJson.kitHash, computeKitHash(kitDir), '2) kitHash ≠ computeKitHash cây')
assert.equal(r1.kitHash, computeKitHash(kitDir), '2) return kitHash lệch')

// 3) fingerprint bundled cập nhật
const bundled = JSON.parse(fs.readFileSync(bundledFile, 'utf8'))
const entry = bundled.plugins.find((x) => x.pluginKey === 'fixture.kit')
assert.ok(entry && entry.contentHash !== 'old-fp', '3) bundled entry không cập nhật')
assert.equal(entry.contentHash, r1.fingerprint, '3) fingerprint return ≠ bundled entry')

// 4) idempotent: chạy 2 lần cùng tree → bytes không đổi (diff = 0)
const beforeRerun = kitJsonRaw
const r2 = await rehashKit({ kitDir, launcherDir, bundledFile, pluginKey: 'fixture.kit' })
const afterRerun = fs.readFileSync(path.join(kitDir, 'kit.json'), 'utf8')
assert.equal(afterRerun, beforeRerun, '4) chạy 2 lần đổi bytes kit.json (diff phải rỗng)')
assert.equal(r2.kitJsonChanged, false, '4) lần 2 vẫn báo kitJsonChanged=true')
assert.equal(r2.fingerprint, r1.fingerprint, '4) fingerprint đổi giữa 2 lần chạy cùng tree')

fs.rmSync(root, { recursive: true, force: true })
console.log(
  'PASS rehash-kit: sạch \\u noise + kitHash đúng cây + fingerprint cập nhật + idempotent diff=0'
)
