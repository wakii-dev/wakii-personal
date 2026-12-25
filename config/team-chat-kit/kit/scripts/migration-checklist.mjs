#!/usr/bin/env node
// (tk_d465e8149f / P2) CLI mỏng cho migration checklist — delta gates chạy:
// `node config/team-chat-kit/scripts/migration-checklist.mjs` — exit 1 khi fail.
import { migrationChecklist } from '../../lib/migration-checklist.mjs'

const { ok, issues, latest } = migrationChecklist()
if (!ok) {
  console.error('✗ migration checklist FAIL:')
  for (const i of issues) {
    console.error(`  - ${i}`)
  }
  process.exit(1)
}
console.log(`✓ migration checklist PASS — ${latest} migrations, user_version đồng bộ, cột portal đủ`)
