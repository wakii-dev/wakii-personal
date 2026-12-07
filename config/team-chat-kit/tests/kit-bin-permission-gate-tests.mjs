#!/usr/bin/env node
// BO-001C — kit bins KHÔNG hard-code bypass: mọi --dangerously-skip-permissions
// phải nằm sau gate ORCA_CHAT_PERMISSION_MODE == 'full-access' (fail-closed).
// Content-assert (đọc bytes) — không spawn claude. Chạy: node tests/kit-bin-permission-gate-tests.mjs
import { readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const testsDir = dirname(fileURLToPath(import.meta.url))
const kitBin = resolve(testsDir, '../kit/bin')

let pass = 0
let fail = 0
const failures = []
function check(caseId, name, cond, detail = '') {
  if (cond === true) pass++
  else fail++, failures.push(`${caseId} ${name}${detail ? ' — ' + detail : ''}`)
  console.log(`  [${cond === true ? 'PASS' : 'FAIL'}] ${caseId} ${name}${cond === true ? '' : ' — ' + (detail || 'assert sai')}`)
}

const FLAG = '--dangerously-skip-permissions'
const SEAM = 'ORCA_CHAT_PERMISSION_MODE'

// Gate pattern mỗi bin (BO-001C): env == 'full-access' MỚI gán flag, mặc định rỗng.
const BINS = [
  {
    id: 'B1',
    file: join(kitBin, 'team-orch'),
    // python ternary: _perm = " --danger…" if env.get == "full-access" else ""
    // flag trong bin có dấu cách dẫn đầu: `_perm = " --danger…"`
    gate: new RegExp(
      `_perm = " ${FLAG}" if os\\.environ\\.get\\("${SEAM}"\\) == "full-access" else ""`
    ),
    // team-orch là python ternary 1 dòng — default rỗng nằm trong `else ""` của gate
    defaultEmpty: /else ""/,
    defaultLine: /_perm = /
  },
  {
    id: 'B2',
    file: join(kitBin, 'story-resume'),
    gate: new RegExp(`\\$\{${SEAM}:-\}" = "full-access`, 's'),
    defaultEmpty: /CLAUDE_PERM_ARGS=""/,
    defaultLine: /CLAUDE_PERM_ARGS=/
  },
  {
    id: 'B3',
    file: join(kitBin, 'autonomy-cron-run.sh'),
    gate: new RegExp(`\\$\{${SEAM}:-\}" = "full-access`, 's'),
    defaultEmpty: /perm_args=""/,
    defaultLine: /perm_args=/
  }
]

for (const bin of BINS) {
  const src = readFileSync(bin.file, 'utf8')
  check(`${bin.id}a`, `${bin.file} nêu seam ${SEAM}`, src.includes(SEAM))
  check(`${bin.id}b`, `${bin.file} flag chỉ qua gate full-access`, bin.gate.test(src))
  check(`${bin.id}c`, `${bin.file} default KHÔNG flag (fail-closed)`, bin.defaultEmpty.test(src))
  // Mọi dòng chứa flag phải là dòng gán giá trị gated (default rỗng / gán trong gate)
  const flagLines = src.split('\n').filter((l) => l.includes(FLAG))
  const unguarded = flagLines.filter(
    (l) => !(bin.defaultLine.test(l) || l.trim().startsWith('#'))
  )
  check(
    `${bin.id}d`,
    `${bin.file} mọi dòng flag đều gated/comment (không hard-code)`,
    unguarded.length === 0,
    unguarded.join(' | ')
  )
}

console.log(`\n${pass} pass, ${fail} fail`)
if (fail > 0) {
  console.log('FAILURES:\n' + failures.join('\n'))
  process.exit(1)
}
