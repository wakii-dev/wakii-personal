#!/usr/bin/env node
// context-bundle — MASTER-ORG-SPEC v1.2 §9.2 (BỔ SUNG V1): startup pack 1 call
// cho worker mới: room + dag + checkpoint + lessons + docs, JSON ra stdout.
// Thuần đọc (readOnly) — KHÔNG mutation DB. DB path qua lib clientDbPath
// (fence layering G3.4 — bin mở DatabaseSync như team-digest.mjs precedent).
// Multi-client (storage amend v1.2): --client <id> → team-chat-<client>.db.
//
// Usage:
//   context-bundle <room> [--client <id>] [--docs <dir>] [--last <N>]
//   context-bundle                # room trống = room duy nhất đang open
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { clientDbPath, gatherBundle } from '../../lib/context-bundle.mjs'

function usage() {
  console.error('usage: context-bundle <room> [--client <id>] [--docs <dir>] [--last <N>]')
  process.exit(2)
}

function uniqueOpenRoom(db) {
  const rows = db.prepare("SELECT id FROM rooms WHERE status = 'open' ORDER BY created_at").all()
  if (rows.length === 1) {return rows[0].id}
  console.error(rows.length === 0
    ? 'không có room open nào'
    : `nhiều room open (${rows.length}) — chỉ định room: ${rows.map((r) => r.id).join(', ')}`)
  process.exit(1)
}

export function main(argv = []) {
  const args = { client: '', docs: '', last: 10, room: '' }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--client') {args.client = argv[++i] ?? usage()}
    else if (a === '--docs') {args.docs = argv[++i] ?? usage()}
    else if (a === '--last') {args.last = Number(argv[++i] ?? usage())}
    else if (a === '-h' || a === '--help') {usage()}
    else if (!a.startsWith('-') && !args.room) {args.room = a}
    else {usage()}
  }
  const dbPath = clientDbPath(args.client)
  let db
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
  } catch (e) {
    console.error(`không mở được DB readOnly: ${dbPath} — ${e.message}`)
    process.exit(1)
  }
  const room = args.room || uniqueOpenRoom(db)
  const docsRoot = args.docs || 'docs'
  const bundle = gatherBundle(db, { room, docsRoot, lastMessages: args.last })
  console.log(JSON.stringify(bundle, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2))
}
