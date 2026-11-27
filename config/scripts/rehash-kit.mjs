#!/usr/bin/env node
// rehash-kit — writer DUY NHẤT cho rehash kit team-chat: kitHash (kit.json) trong
// 1 lệnh. Era builtin-only (2.3.26, commit e08ec19d): kit sống ở
// config/team-chat-kit/kit — KHÔNG còn plugin packaging nên fingerprint
// (bundled-plugins.json) không còn áp dụng.
// Dump bằng JSON.stringify — Node không escape non-ASCII như json.dump python.
//
// Usage (chạy từ repo root):
//   node config/scripts/rehash-kit.mjs
//   # fixture/test:
//   node config/scripts/rehash-kit.mjs --kit <dir>
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const HERE = import.meta.dirname
const REPO_ROOT = path.join(HERE, '..', '..')
const kitBins = pathToFileURL(path.join(REPO_ROOT, 'config/team-chat-kit/lib/kit-bins.mjs'))
const { computeKitHash } = await import(kitBins)

// kit.json KHÔNG vào hash (tự chứa hash đó) — computeKitHash chỉ quét
// skills/ + agents/ + bin/ (contract kit-bins.mjs).
export async function rehashKit({ kitDir }) {
  const kitJsonPath = path.join(kitDir, 'kit.json')
  const before = fs.readFileSync(kitJsonPath, 'utf8')
  const kitJson = JSON.parse(before)
  const kitHash = computeKitHash(kitDir)
  fs.writeFileSync(kitJsonPath, `${JSON.stringify({ ...kitJson, kitHash }, null, 2)}\n`)
  return {
    kitHash,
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
  const KIT_DIR = 'config/team-chat-kit/kit'
  const result = await rehashKit({ kitDir: opt('kit') ?? KIT_DIR })
  console.log(
    `rehash-kit: kitHash=${result.kitHash} ` +
      `kit.json ${result.kitJsonChanged ? 'ĐỔI' : 'không đổi'} — git add kit.json.`
  )
}
