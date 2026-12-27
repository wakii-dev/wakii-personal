#!/usr/bin/env node
// team-briefing — HOI-43: in card briefing room cho người mới (stdout thuần —
// KHÔNG tự gửi; captain/main tick gọi rồi appendLine). Mẫu team-digest (HOI-28).
// DB path derive từ ORCA_APP_DATA/ORCA_USER_DATA_PATH qua resolveDbPath — CẤM hardcode.
//
// Dùng: team-briefing --room <room>
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { resolveDbPath } from '../../lib/claude-root.mjs'
import { collectBriefing, renderBriefing } from '../../lib/briefing.mjs'

function main(argv) {
  let room = ''
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--room') {room = argv[++i]}
    else { console.error(`team-briefing: flag lạ '${argv[i]}' — dùng --room <room>`); process.exit(2) }
  }
  if (!room) { console.error('team-briefing: thiếu --room <room>'); process.exit(2) }
  const db = new DatabaseSync(resolveDbPath())
  db.exec('PRAGMA busy_timeout=5000')
  try {
    console.log(renderBriefing(collectBriefing(db, room)))
  } finally { db.close() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {main(process.argv.slice(2))}
