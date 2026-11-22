#!/usr/bin/env node
// DB-only guard (CEO 10/11, task_e7c7b3b35e29): paths runtime đã convert KHÔNG còn
// reference JSON chat (rooms.json/.workers.json/team-events.jsonl/team-chat.jsonl/
// ledger/<room>.jsonl) — kể cả trong comment, để merge sau không hồi sinh path JSON.
// Ngoại lệ duy nhất: JSON cũ là nguồn import một lần (lib/team-db-import.mjs + seam
// sync*FromJson trong lib/team-db.mjs) — archive sau khi CEO duyệt.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const KIT = join(HERE, '..')
const PLUGIN = dirname(KIT)
const FORBIDDEN = [/\brooms\.json\b/, /\.workers\.json\b/, /\bteam-events\.jsonl\b/, /\bteam-chat\.jsonl\b/, /ledger\/<room>\.jsonl/]

const files = [
  // bins bash (đã convert toàn bộ heredoc python sang sqlite)
  join(KIT, 'bin', 'team-chat'),
  join(KIT, 'bin', 'team-orch'),
  join(KIT, 'bin', 'team-worker-split'),
  join(KIT, 'bin', 'team-context'),
  join(KIT, 'bin', 'team-usage'),
  join(KIT, 'bin', 'team-captain-adopt'),
  join(KIT, 'bin', 'team-captain-spawn'),
  // python + node lib runtime
  join(KIT, 'lib', 'workers-reg.py'),
  join(PLUGIN, 'lib', 'claude-root.mjs'),
  join(PLUGIN, 'lib', 'bus.mjs'),
  join(PLUGIN, 'lib', 'team-db.mjs'),
  // main.mjs đã retire (migration builtin 22/11) — khỏi danh sách scan
]

let bad = 0
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n')
  lines.forEach((line, i) => {
    if (line.includes('ARCHIVE-PATH-ONLY')) return // đường JSONL cũ chỉ cho import/archive
    if (FORBIDDEN.some((re) => re.test(line))) {
      console.error(`JSON path sống lại: ${f}:${i + 1}: ${line.trim()}`)
      bad++
    }
  })
}
if (bad) { console.error(`FAIL — ${bad} reference JSON trong paths DB-only`); process.exit(1) }
console.log('PASS no-json-paths: 0 reference JSON chat trong paths runtime đã convert')
