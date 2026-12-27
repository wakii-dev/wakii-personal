#!/usr/bin/env node
// kit-rehash-check — fence cho failure mode "rehash sót" (04-10/10: 3 lần/tuần —
// kit/bin hay kit/skills staged mà kitHash (kit.json) không đổi cùng commit →
// mọi consumer chết parse/khớp-sai).
// Era builtin-only (2.3.26, commit e08ec19d): kit ở config/team-chat-kit/kit —
// không còn plugin packaging/fingerprint.
// Repo-specific: wakii repo (husky pre-commit gọi). Không staged file kit → exit 0.
// Skip có chủ đích: KIT_REHASH_SKIP=1 (escape có ghi nhận — pattern WAKII_GUARD_OFF).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const kitBins = pathToFileURL(path.resolve('config/team-chat-kit/lib/kit-bins.mjs'))
const { computeKitHash } = await import(kitBins)

const KIT_DIR = 'config/team-chat-kit/kit'
const KIT_JSON = `${KIT_DIR}/kit.json`
const KIT_ROOT = 'config/team-chat-kit'

const staged = execFileSync('git', ['diff', '--cached', '--name-only'], { encoding: 'utf8' })
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
const touchesKit = staged.some((f) => f.startsWith(`${KIT_ROOT}/`))
if (!touchesKit) {
  process.exit(0)
}
if (process.env.KIT_REHASH_SKIP === '1') {
  console.log('kit-rehash-check: KIT_REHASH_SKIP=1 — bỏ qua (escape có ghi nhận)')
  process.exit(0)
}

// bash -n fence (08/11: merge kit sót conflict marker trong bins — bash vỡ mà
// manifest không bắt): mọi bin staged có shebang bash/sh phải parse pass.
// Staged deletions appear in the list with no file on disk — skip them.
const stagedBins = staged.filter((f) => f.startsWith(`${KIT_DIR}/bin/`) && fs.existsSync(f))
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

const hints = []
const actualKitHash = computeKitHash(KIT_DIR)
if (kitJson.kitHash !== actualKitHash) {
  hints.push(
    `kitHash stale: kit.json=${kitJson.kitHash.slice(0, 8)} ≠ tree ${actualKitHash.slice(0, 8)}`
  )
}
if (hints.length) {
  console.error(
    `kit-rehash-check FAIL — kit staged mà kitHash không khớp cây:\n${hints.join('\n')}` +
      '\n\nfix:\n' +
      `  1. node config/scripts/rehash-kit.mjs\n` +
      `  2. git add lại ${KIT_JSON} rồi commit lại\n` +
      `  (escape thật sự: KIT_REHASH_SKIP=1 git commit ... — có ghi nhận)`
  )
  process.exit(1)
}
console.log('kit-rehash-check: kit hash khớp cây ✓')
