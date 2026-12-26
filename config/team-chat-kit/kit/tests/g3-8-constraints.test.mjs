// (tk_42e704040c / G3) AgentOS Compatibility Check — kit-side asserts.
// 8 ràng buộc: (1) intake format + (2) DAG template + (5) composite 4 tầng +
// (6) RAI shape/build = PORTAL side (docs/G3-VALIDATOR-SPEC.md — ticket
// agentos). Kit-side assert được: (3) canonical path, (4) fence, (7)
// mr_target default branch, (8) decided_by người thật.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const TESTS = dirname(fileURLToPath(import.meta.url))
const ROOT = join(TESTS, '..', '..') // config/team-chat-kit (docs)
const KIT = join(ROOT, 'kit') // kit source (bin/lib)

test('G3.3 canonical path — pin wakii appdata, fail-loud orca//orca-dev', () => {
  const contract = readFileSync(join(ROOT, 'docs', 'PORTAL-CONTRACT.md'), 'utf8')
  assert.ok(contract.includes('Application Support/wakii/'), 'contract pin canonical')
  assert.ok(contract.includes('orca/'), 'contract phải cảnh báo orca/ sai path')
  for (const bin of ['team-chat', 'team-orch']) {
    const src = readFileSync(join(KIT, 'bin', bin), 'utf8')
    assert.ok(!src.includes('orca-dev'), `${bin} hard-code orca-dev`)
  }
})

test('G3.4 fence — kit lib không gọi sqlite trực tiếp (ngoài whitelist team-db + maintenance CLI)', () => {
  const libDir = join(KIT, 'lib')
  const whitelist = ['team-db.mjs', 'team-db-schema.mjs', 'claude-root.mjs',
    'journal-clean.cli.mjs', 'idle-stale.mjs']
  const offenders = []
  for (const f of readdirSync(libDir)) {
    if (!f.endsWith('.mjs') || f.endsWith('.test.mjs') || whitelist.includes(f)) {
      continue
    }
    const src = readFileSync(join(libDir, f), 'utf8')
    if (src.includes('sqlite3.connect') || src.includes('new DatabaseSync')) {
      offenders.push(f)
    }
  }
  assert.deepEqual(offenders, [],
    `mutation/lib file gọi sqlite trực tiếp (phải qua team-db fence): ${offenders}`)
})

test('G3.7 mr_target = default branch remote — không hard-code "ci"/"main"/"wakii-dev"', () => {
  const src = readFileSync(join(ROOT, 'lib', 'kit-bins.mjs'), 'utf8')
  assert.ok(!/mr[_ ]target["']?\s*[:=]\s*["'](ci|main|wakii-dev)["']/.test(src),
    'mr_target hard-code nhánh cụ thể — phải default branch remote')
})

test('G3.8 decided_by người thật — send fence yêu cầu identity --from', () => {
  const src = readFileSync(join(KIT, 'bin', 'team-chat'), 'utf8')
  assert.ok(src.includes('--from'), 'send phải có identity --from')
})
