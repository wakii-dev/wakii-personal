#!/usr/bin/env node
// rehash-kit — writer DUY NHẤT cho rehash kit team-chat: kitHash (kit.json) +
// fingerprint (bundled-plugins.json) trong 1 lệnh, thay 4 bước tay trong hint
// của config/scripts/kit-rehash-check.mjs (CEO 12/11 mục 4).
// Dump bằng JSON.stringify — Node không escape non-ASCII như json.dump python
// (ensure_ascii mặc định) → hết noise hàng trăm dòng \uXXXX, diff chỉ còn thay
// đổi thật.
//
// Usage (chạy từ repo root):
//   node config/scripts/rehash-kit.mjs
//   # fixture/test:
//   node config/scripts/rehash-kit.mjs --kit <dir> --launcher <dir> \
//     --bundled <file> --plugin-key <key>
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const HERE = import.meta.dirname
const requireCjs = createRequire(import.meta.url)
const { hashPackagedPluginTree } = requireCjs(
  './desktop-distribution/runtime-verification/verify-packaged-plugin-resources.cjs'
)
const REPO_ROOT = path.join(HERE, '..', '..')
const launcherMain = pathToFileURL(
  path.join(REPO_ROOT, 'resources/plugins/launch/wakii.team-chat/main.mjs')
)
const { computeKitHash } = await import(launcherMain)

// kit.json KHÔNG vào hash (tự chứa hash đó) — computeKitHash chỉ quét
// skills/ + agents/ + bin/ (contract kit-bins.mjs), nên thứ tự ghi an toàn:
// kitHash ghi trước, fingerprint hash cả plugin dir (gồm kit.json mới) sau.
export async function rehashKit({ kitDir, launcherDir, bundledFile, pluginKey }) {
  const kitJsonPath = path.join(kitDir, 'kit.json')
  const before = fs.readFileSync(kitJsonPath, 'utf8')
  const kitJson = JSON.parse(before)
  const kitHash = computeKitHash(kitDir)
  // Spread giữ nguyên thứ tự key gốc — kitHash đã là key nên chỉ value đổi.
  fs.writeFileSync(kitJsonPath, `${JSON.stringify({ ...kitJson, kitHash }, null, 2)}\n`)

  const fingerprint = hashPackagedPluginTree(launcherDir)
  const bundled = JSON.parse(fs.readFileSync(bundledFile, 'utf8'))
  const entry = bundled.plugins.find((x) => x.pluginKey === pluginKey)
  if (!entry) {
    throw new Error(`bundled ${bundledFile}: không có pluginKey ${pluginKey} — sửa tay file trước`)
  }
  entry.contentHash = fingerprint
  fs.writeFileSync(bundledFile, `${JSON.stringify(bundled, null, 2)}\n`)
  return {
    kitHash,
    fingerprint,
    kitJsonChanged: before !== fs.readFileSync(kitJsonPath, 'utf8')
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename
if (isMain) {
  const args = process.argv.slice(2)
  const opt = (name) => {
    const i = args.indexOf(`--${name}`)
    return i !== -1 ? args[i + 1] : undefined
  }
  const LAUNCHER_DIR = 'resources/plugins/launch/wakii.team-chat'
  const result = await rehashKit({
    kitDir: opt('kit') ?? `${LAUNCHER_DIR}/kit`,
    launcherDir: opt('launcher') ?? LAUNCHER_DIR,
    bundledFile: opt('bundled') ?? 'resources/plugins/launch/bundled-plugins.json',
    pluginKey: opt('plugin-key') ?? 'wakii.team-chat'
  })
  console.log(
    `rehash-kit: kitHash=${result.kitHash} fingerprint=${result.fingerprint.slice(0, 16)}… ` +
      `kit.json ${result.kitJsonChanged ? 'ĐỔI' : 'không đổi'} — git add kit.json + bundled-plugins.json.`
  )
}
