#!/usr/bin/env node
// HOI-80 — suite giao tiếp 7 kịch bản: chạy bin/team-comm-test (mỗi kịch bản
// tmpdir + DB riêng, bot giả qua execFile env) → assert 7/7 PASS + JSON điểm số.
// Chạy: node kit/tests/comm-test-suite.test.mjs
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'team-comm-test')
const out = execFileSync(process.execPath, [BIN], { encoding: 'utf8', timeout: 180_000, stdio: 'pipe' })
const line = out.split('\n').find((l) => l.startsWith('COMMTEST-JSON '))
if (!line) { console.error('thiếu dòng COMMTEST-JSON trong stdout:\n' + out); process.exit(1) }
const results = JSON.parse(line.slice('COMMTEST-JSON '.length))
if (results.length !== 7) { console.error('phải đủ 7 kịch bản, got ' + results.length); process.exit(1) }
const fails = results.filter((r) => !r.pass)
if (fails.length > 0) {
  console.error('kịch bản đỏ: ' + fails.map((f) => `${f.scenario} ${JSON.stringify(f.metric)}`).join(' | '))
  process.exit(1)
}
for (const r of results) {
  if (typeof r.scenario !== 'string' || typeof r.pass !== 'boolean' || typeof r.metric !== 'object') {
    console.error('sai shape điểm số {scenario,pass,metric}: ' + JSON.stringify(r)); process.exit(1)
  }
}
console.log('PASS comm-test-suite: 7/7 kịch bản giao tiếp xanh — ' + results.map((r) => r.scenario).join(', '))
