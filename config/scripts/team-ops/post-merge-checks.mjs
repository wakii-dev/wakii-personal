#!/usr/bin/env node
// Post-merge checks (item 15 việc B) — chạy SAU khi gộp APPROVED vào wakii-dev:
// 1) golden e2e (tests/e2e golden-journeys) — fail → in JSON mở item + assign bug-hunter.
// 2) auto-merge gate: chỉ merge khi có evidence warden APPROVED (chưa có CI → APPROVED là điều kiện đủ tạm thời, captain duyệt 29/11).
// Cấm đụng main. Chạy: node config/scripts/team-ops/post-merge-checks.mjs [--skip-e2e]
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const REPO = '/Users/hoivu/Desktop/projects/orca'
const run = (cmd, opts = {}) =>
  execFileSync(cmd, opts.args ?? [], {
    cwd: REPO,
    encoding: 'utf8',
    stdio: opts.quiet ? ['ignore', 'pipe', 'inherit'] : undefined
  })

const skipE2e = process.argv.includes('--skip-e2e')
const result = { goldenE2e: null, merge: null }

if (!skipE2e) {
  try {
    const out = run('pnpm', { args: ['test', 'tests/e2e/golden-journeys/'], quiet: true })
    result.goldenE2e = { ok: true }
    console.log(out.split('\n').slice(-4).join('\n'))
  } catch (e) {
    result.goldenE2e = {
      ok: false,
      output: String(e.stdout ?? '')
        .split('\n')
        .slice(-20)
        .join('\n')
    }
    // fail → metadata để tự mở item + assign bug-hunter (dispatcher/captain đọc file này)
    writeFileSync(
      `${REPO}/.wakii/post-merge-golden-fail.json`,
      JSON.stringify(
        {
          openedAt: new Date().toISOString(),
          assign: 'bug-hunter',
          summary: 'Golden e2e FAIL sau merge — tự động từ post-merge-checks',
          evidence: result.goldenE2e.output
        },
        null,
        2
      )
    )
    console.error(
      'GOLDEN E2E FAIL — metadata .wakii/post-merge-golden-fail.json cho item mới (assign bug-hunter)'
    )
    process.exit(1)
  }
}

console.log(JSON.stringify(result))
