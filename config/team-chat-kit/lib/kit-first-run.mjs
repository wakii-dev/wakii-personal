// Kit first-run deploy từ bundle app (audit fresh-machine 05/12 fix #1):
// máy trắng chỉ có Wakii.app thì plugin wakii.team-chat đã retire — không còn
// đường installKit nào. Main process gọi CLI này qua ELECTRON_RUN_AS_NODE với
// argv[2] = kitRoot trong bundle (process.resourcesPath/team-chat-kit/kit).
// Trigger: sidecar ~/.claude/bin/.kit-provides.json vắng/malformed HOẶC bản cài
// ~/.claude lệch bytes với kit bundle (installedKitIntact) → installKit; intact
// → skip (idempotent, không đụng ~/.claude). Chọn intact thay vì so kitHash:
// kit.json trên tip stale rehash (manifest.kitHash ≠ computeKitHash thật) — so
// hash tính lại sẽ reinstall mỗi startup. LUÔN exit 0 — app phải mở dù install
// lỗi (stderr 1 dòng fail-loud); mọi ghi đi qua installKit vốn có.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { installedKitIntact } from './kit-bins.mjs'

const SIDECAR_REL = join('bin', '.kit-provides.json')

// READ-ONLY. 'install' → sidecar vắng/malformed hoặc bản cài lệch bundle;
// 'skip' → intact (idempotent). deps.intact inject cho test.
export function resolveFirstRunKitAction(claude, kitRoot, deps = {}) {
  const intact = deps.intact || installedKitIntact
  let sidecar
  try {
    sidecar = JSON.parse(readFileSync(join(claude, SIDECAR_REL), 'utf8'))
  } catch {
    return { mode: 'install', reason: 'sidecar .kit-provides.json vắng/malformed' }
  }
  if (!sidecar || typeof sidecar !== 'object') {
    return { mode: 'install', reason: 'sidecar không phải object' }
  }
  let isIntact = false
  try {
    isIntact = intact(claude, kitRoot)
  } catch (e) {
    return { mode: 'install', reason: `intact check lỗi — reinstall để lành: ${e && e.message}` }
  }
  if (!isIntact) {
    return { mode: 'install', reason: 'bản cài ~/.claude lệch bytes với kit bundle' }
  }
  return { mode: 'skip', reason: 'kit intact — skip idempotent' }
}

// CLI main: argv[2] = kitRoot bundle. Không bao giờ exit != 0.
async function main() {
  const kitRoot = process.argv[2] || ''
  if (!kitRoot) {
    console.error('kit-first-run: thiếu argv kitRoot — skip')
    return
  }
  const claude = process.env.WAKII_CLAUDE_HOME || join(homedir(), '.claude')
  const action = resolveFirstRunKitAction(claude, kitRoot)
  console.log(`kit-first-run: ${action.mode} — ${action.reason}`)
  if (action.mode !== 'install') {
    return
  }
  const { installKit } = await import('./kit-install.mjs')
  installKit({ log: (m) => console.log(m) }, { kitRoot })
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  main().catch((e) => {
    console.error(`kit-first-run: install lỗi (app vẫn mở) — ${e && e.stack || e}`)
  })
}
