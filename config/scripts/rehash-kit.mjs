#!/usr/bin/env node
// rehash-kit — writer DUY NHẤT cho rehash kit team-chat: kitHash (kit.json).
// Plugin wakii.team-chat đã retire (migration builtin 22/11 — kit về nhà mới
// resources/team-chat-kit): fingerprint bundled-plugins.json không còn đối tượng —
// hash duy nhất cần là kitHash quét kit tree (skills/ + agents/ + bin/).
// Dump bằng JSON.stringify — Node không escape non-ASCII như json.dump python
// (ensure_ascii mặc định) → hết noise hàng trăm dòng \uXXXX, diff chỉ còn thay
// đổi thật.
//
// Usage (chạy từ repo root):
//   node config/scripts/rehash-kit.mjs
//   # fixture/test:
//   node config/scripts/rehash-kit.mjs --kit <dir>
import fs from 'node:fs'
import path from 'node:path'

const HERE = import.meta.dirname
const REPO_ROOT = path.join(HERE, '..', '..')
const { computeKitHash } = await import(
  path.join(REPO_ROOT, 'resources', 'team-chat-kit', 'lib', 'kit-bins.mjs')
)

// kit.json KHÔNG vào hash (tự chứa hash đó) — computeKitHash chỉ quét
// skills/ + agents/ + bin/ (contract kit-bins.mjs).
export async function rehashKit({ kitDir }) {
  const kitJsonPath = path.join(kitDir, 'kit.json')
  const before = fs.readFileSync(kitJsonPath, 'utf8')
  const kitJson = JSON.parse(before)
  const kitHash = computeKitHash(kitDir)
  // Spread giữ nguyên thứ tự key gốc — kitHash đã là key nên chỉ value đổi.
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
  const KIT_DIR = opt('kit') ?? 'resources/team-chat-kit/kit'
  const result = await rehashKit({ kitDir: KIT_DIR })
  console.log(
    `rehash-kit: kitHash=${result.kitHash} ` +
      `kit.json ${result.kitJsonChanged ? 'ĐỔI' : 'không đổi'} — git add ${KIT_DIR}/kit.json.`
  )
}
