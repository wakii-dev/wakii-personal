#!/usr/bin/env node
// Map changed files (or argv paths) → suggested fast test commands.
// Companion of rules/team-ops/targeted-testing.md. Prints commands; does not run them.

import { execSync } from 'node:child_process'

const GROUPS = [
  {
    name: 'bots',
    match: /^src\/main\/bots\//,
    cmd: 'npx vitest run --config config/vitest.config.ts src/main/bots',
    time: '~6-7 phút'
  },
  {
    name: 'team-chat',
    match: /^src\/main\/team-chat\//,
    cmd: 'npx vitest run --config config/vitest.config.ts src/main/team-chat',
    time: '~vài phút'
  },
  {
    name: 'renderer',
    match: /^src\/renderer\//,
    cmd: 'npx vitest run --config config/vitest.config.ts src/renderer/<dir>',
    time: 'tuỳ dir'
  },
  {
    name: 'i18n',
    match: /(^|\/)(en|vi)\.json$|\/locales?\//,
    cmd: 'pnpm verify:localization-catalogs',
    time: 'giây'
  },
  {
    name: 'kit',
    match: /kit\.json$/,
    cmd: 'pnpm kit:rehash-check',
    time: 'giây'
  },
  {
    name: 'golden-e2e (renderer/runtime lớn)',
    match: /^(src\/renderer|src\/main\/(runtime|pty|terminal|window))/,
    cmd: 'npx electron-vite build --mode e2e && SKIP_BUILD=1 npx playwright test <golden-spec> --config tests/playwright.config.ts --project electron-headless --workers=1',
    time: 'build ~10-20 phút 1 lần + ~36s/3 suite'
  }
]

function changedFiles() {
  try {
    const out = execSync('git diff --name-only HEAD', { encoding: 'utf8' })
    return out.split('\n').filter(Boolean)
  } catch {
    return []
  }
}

const args = process.argv.slice(2)
const files = args.length ? args : changedFiles()
if (!files.length) {
  console.log(
    'Không thấy file đổi (git diff HEAD rỗng). Dùng: node scripts/test-targeted.mjs <path...>'
  )
  process.exit(0)
}

const hits = new Set()
for (const f of files) {
  for (const g of GROUPS) {
    if (g.match.test(f)) {
      hits.add(g)
    }
  }
}

console.log('== Targeted test đề xuất (rules/team-ops/targeted-testing.md) ==')
if (!hits.size) {
  console.log(
    'Không khớp path-group cụ thể → chạy chung: pnpm lint && pnpm test:changed (1-3 phút), rồi pnpm typecheck.'
  )
} else {
  for (const g of hits) {
    console.log(`[${g.name}] ${g.cmd}   (${g.time})`)
  }
  console.log('Sau đó: pnpm lint && pnpm test:changed → pnpm typecheck.')
}
