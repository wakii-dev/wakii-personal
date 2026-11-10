#!/usr/bin/env node
// Guard chống regression "mất resolver orca" (FI: room ecf-128 spawn rc=4):
// team-orch bị mất khối resolve OS-aware 2 lần qua merge resolution (rename
// kit-wide / provider-as-setting) — không gate nào bắt vì kit-rehash chỉ check
// hash. Test này assert khối resolver + normalize orca.exe TỒN TẠI trong bin.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const KIT = join(HERE, '..')
const s = readFileSync(join(KIT, 'bin', 'team-orch'), 'utf8')

const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1) } }

ok(s.includes('command -v orca'), 'team-orch phải resolve orca qua PATH (command -v) — fallback /opt/homebrew đơn lẻ vỡ trên Windows')
ok(s.includes('AppData/Local/Programs/orca/resources/bin/orca'), 'team-orch phải có fallback orca.exe Windows (LOCALAPPDATA/HOME)')
ok(s.includes('orca.exe'), 'team-orch phải normalize ORCA → orca.exe (python nhúng không exec shim .cmd)')
ok(!/ORCA="\$\{ORCA_BIN:-\/opt\/homebrew\/bin\/orca\}"/.test(s), 'cấm fallback /opt/homebrew ĐƠN LẺ không guard')

console.log('team-orch-orca-resolver: PASS — resolver + normalize orca.exe nguyên vẹn')
