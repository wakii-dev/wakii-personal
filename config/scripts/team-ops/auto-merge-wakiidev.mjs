#!/usr/bin/env node
// Auto-merge wakii-dev (item 15 việc B): điều kiện đủ tạm thời (chưa CI) = warden APPROVED.
// Merge NHÁNH CHỈ ĐỊNH vào wakii-dev; CẤM đụng main.
// Chạy: node config/scripts/team-ops/auto-merge-wakiidev.mjs --branch <branch> --approved-by <warden evidence>
import { execFileSync } from 'node:child_process'

const REPO = '/Users/hoivu/Desktop/projects/orca'
const TARGET = 'wakii-dev'
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : null
}
const branch = arg('branch')
const approvedBy = arg('approved-by')
if (!branch || !approvedBy) {
  console.error('Cần --branch <branch> --approved-by <warden evidence>')
  process.exit(2)
}
if (branch === 'main' || branch.startsWith(TARGET)) {
  console.error(`Cấm merge ${branch}`)
  process.exit(2)
}
const run = (cmd, args) => execFileSync(cmd, args, { cwd: REPO, encoding: 'utf8' })
const status = run('git', ['status', '--porcelain'])
  .split('\n')
  .filter((l) => l && !l.includes('.wakii/checkpoints.jsonl'))
if (status.length) {
  console.error(
    `Working tree co WIP nguoi khac - dung, nho chu tree commit (single-writer): ${status.slice(0, 5).join('; ')}`
  )
  process.exit(1)
}
const msg = run('git', [
  'merge',
  '--no-ff',
  branch,
  '-m',
  `merge(${branch}): auto-merge — warden APPROVED (evidence: ${approvedBy}) [item 15 auto-merge]`
])
console.log(msg.split('\n')[0])
