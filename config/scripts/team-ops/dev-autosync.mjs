#!/usr/bin/env node
// Dev auto-sync (vòng 6, item 15) — delta-only prod → orca-dev, mỗi 30' (Orca automation gọi).
// Copy: bot_group_messages mới (INSERT OR IGNORE theo id) · bot_group_sidebar (latest) · roster kv team-chat.
// Đúng quy trình seed hash-check của forge; không đụng bot_groups record (session thuộc engine).
// Không đăng room khi delta nhỏ. In JSON tóm tắt để automation log.
import { execFileSync } from 'node:child_process'

const PROD_MSG = '/Users/hoivu/Library/Application Support/Wakii/orchestration.db'
const DEV_MSG = '/Users/hoivu/Library/Application Support/orca-dev/orchestration.db'
const PROD_TC = '/Users/hoivu/Library/Application Support/wakii/team-chat/team-chat.db'
const DEV_TC = '/Users/hoivu/Library/Application Support/orca-dev/team-chat/team-chat.db'

const sqlite = (db, sql) => execFileSync('sqlite3', [db, sql], { encoding: 'utf8' })

const before = Number(sqlite(DEV_MSG, 'SELECT count(*) FROM bot_group_messages;').trim())
sqlite(
  DEV_MSG,
  `ATTACH '${PROD_MSG}' AS prod;
INSERT OR IGNORE INTO bot_group_messages (id, group_id, record) SELECT id, group_id, record FROM prod.bot_group_messages;
INSERT OR REPLACE INTO bot_group_sidebar (group_id, latest) SELECT group_id, latest FROM prod.bot_group_sidebar;
DETACH prod;`
)
const after = Number(sqlite(DEV_MSG, 'SELECT count(*) FROM bot_group_messages;').trim())

const rosterBefore = Number(
  sqlite(DEV_TC, "SELECT count(*) FROM kv WHERE key LIKE 'company.roster.member.%';").trim()
)
sqlite(
  DEV_TC,
  `ATTACH '${PROD_TC}' AS prod;
INSERT OR REPLACE INTO kv (key, value, updated_at) SELECT key, value, updated_at FROM prod.kv WHERE key LIKE 'company.roster.member.%';
DETACH prod;`
)
const rosterAfter = Number(
  sqlite(DEV_TC, "SELECT count(*) FROM kv WHERE key LIKE 'company.roster.member.%';").trim()
)

const delta = { messagesAdded: after - before, messagesTotal: after, roster: rosterAfter }
const notable = delta.messagesAdded > 0 || rosterAfter !== rosterBefore
console.log(JSON.stringify({ ...delta, notable }))
