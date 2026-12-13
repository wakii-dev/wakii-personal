#!/usr/bin/env node
// Guard shim recipe-run (R2.0): resolver ORCA_BIN như team-orch, subcommand
// mặc định `run`, caffeinate chỉ khi có. Chạy thật với orca giả qua ORCA_BIN.
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const HERE = import.meta.dirname
const KIT = join(HERE, '..')
const s = readFileSync(join(KIT, 'bin', 'recipe-run'), 'utf8')

const ok = (cond, msg) => {
  if (!cond) {
    console.error(`FAIL: ${msg}`)
    process.exit(1)
  }
}

ok(s.includes('resolve-orca-bin.sh'), 'recipe-run phải source lib/resolve-orca-bin.sh như team-orch')
ok(s.includes('orca.exe'), 'recipe-run phải normalize ORCA → orca.exe trên Windows')
ok(s.includes('command -v caffeinate'), 'recipe-run chỉ caffeinate khi caffeinate tồn tại (không cứng macOS)')
ok(s.includes('SUB=(run)'), 'thiếu subcommand thì mặc định `run` (surface design §9)')

const dir = mkdtempSync(join(import.meta.dirname, 'recipe-run-shim-'))
try {
  const callsFile = join(dir, 'calls.txt')
  const fakeOrca = join(dir, 'orca')
  writeFileSync(
    fakeOrca,
    `#!/bin/sh\nprintf '%s\\n' "$@" >> ${JSON.stringify(callsFile)}\nexit 0\n`
  )
  chmodSync(fakeOrca, 0o755)
  const shim = join(KIT, 'bin', 'recipe-run')

  execFileSync(shim, ['--recipe', 'development-quick-fix', '--inputs', '{}', '--channel', 'orca', '--from', 'captain'], {
    env: { ...process.env, ORCA_BIN: fakeOrca, PATH: `${dir}:${process.env.PATH ?? ''}` }
  })
  execFileSync(shim, ['list'], {
    env: { ...process.env, ORCA_BIN: fakeOrca, PATH: `${dir}:${process.env.PATH ?? ''}` }
  })
  const calls = readFileSync(callsFile, 'utf8').trim().split('\n')
  ok(calls[0] === 'recipe' && calls[1] === 'run' && calls.includes('development-quick-fix'), 'flag chạy → orca recipe run <flags> (forward đúng thứ tự)')
  ok(calls.at(-2) === 'recipe' && calls.at(-1) === 'list', 'subcommand rõ → orca recipe list')
} finally {
  rmSync(dir, { recursive: true, force: true })
}

console.log('recipe-run-shim: PASS — resolver + subcommand mặc định + forward orca recipe nguyên vẹn')
