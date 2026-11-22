#!/usr/bin/env node
// kit-rehash-check — fence cho failure mode "rehash sót" (04-10/10: 3 lần/tuần —
// kit/bin hay kit/skills staged mà kitHash (kit.json) không đổi cùng commit →
// mọi consumer chết parse/khớp-sai).
// Plugin wakii.team-chat đã retire (migration builtin 22/11) — fingerprint
// bundled-plugins.json hết đối tượng, check còn lại kitHash khớp kit tree.
// Repo-specific: wakii repo (husky pre-commit gọi). Không staged file kit → exit 0.
// Skip có chủ đích: KIT_REHASH_SKIP=1 (escape có ghi nhận — pattern WAKII_GUARD_OFF).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const KIT_DIR = 'resources/team-chat-kit/kit'
const KIT_JSON = `${KIT_DIR}/kit.json`

const staged = execFileSync('git', ['diff', '--cached', '--name-only'], { encoding: 'utf8' })
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
const touchesKit = staged.some((f) => f.startsWith('resources/team-chat-kit/'))
if (!touchesKit) {
  process.exit(0)
}
if (process.env.KIT_REHASH_SKIP === '1') {
  console.log('kit-rehash-check: KIT_REHASH_SKIP=1 — bỏ qua (escape có ghi nhận)')
  process.exit(0)
}

// bash -n fence (08/11: merge kit sót conflict marker trong bins — bash vỡ mà
// manifest không bắt): mọi bin staged có shebang bash/sh phải parse pass.
const stagedBins = staged.filter((f) => f.startsWith(`${KIT_DIR}/bin/`))
for (const bin of stagedBins) {
  const shebang = fs.readFileSync(bin, 'utf8').split('\n', 1)[0]
  if (!/#![^\n]*\b(bash|sh)\b/.test(shebang)) {
    continue // python/node/.ps1 — không phải bash
  }
  try {
    execFileSync('bash', ['-n', bin], { stdio: ['ignore', 'ignore', 'pipe'] })
  } catch (e) {
    console.error(`kit-rehash-check FAIL — bash -n vỡ: ${bin}\n${e.stderr}`)
    process.exit(1)
  }
}
if (stagedBins.length) {
  console.log(`bash -n: ${stagedBins.length} bin staged parse OK ✓`)
}

const kitJson = JSON.parse(fs.readFileSync(KIT_JSON, 'utf8'))
const { computeKitHash } = await import(path.resolve('resources/team-chat-kit/lib/kit-bins.mjs'))
const actualKitHash = computeKitHash(KIT_DIR)
if (kitJson.kitHash !== actualKitHash) {
  console.error(
    `kit-rehash-check FAIL — kit staged mà kitHash không khớp cây:\n` +
      `kitHash stale: kit.json=${kitJson.kitHash.slice(0, 8)} ≠ tree ${actualKitHash.slice(0, 8)}` +
      '\n\nfix:\n' +
      `  1. node config/scripts/rehash-kit.mjs — ghi kitHash vào ${KIT_JSON}\n` +
      `  2. git add ${KIT_JSON} rồi commit lại\n` +
      `  (escape thật sự: KIT_REHASH_SKIP=1 git commit ... — có ghi nhận)`
  )
  process.exit(1)
}
console.log('kit-rehash-check: kit hash khớp cây ✓')
