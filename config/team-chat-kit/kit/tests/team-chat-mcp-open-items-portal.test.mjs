#!/usr/bin/env node
// task-2 — UNACK classifier bỏ qua sender 'portal': seat portal = machine sender,
// không phải tin Wakii cần ack → openItemsDb (cat-3) không được flag "UNACK tin Wakii portal";
// sender khác role owner cùng room vẫn bị flag (không bỏ rộng tay).
// Path thật: spawn team-chat-mcp-server (JSON-RPC stdio) → tools/call team_overview
// (consumer trực tiếp của openItemsDb; chat_open_items thì shell ra bin — classifier
// Python riêng, ngoài scope task này).
// Chạy: node kit/tests/team-chat-mcp-open-items-portal.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const HERE = import.meta.dirname
// Bin parse là CommonJS (extensionless) nhưng config/package.json "type": "module"
// ép ESM khi chạy tại chỗ — copy sang tmp (layout như bản cài ~/.claude/bin) rồi chạy.
const root = mkdtempSync(join(tmpdir(), 'tc-mcp-portal-'))
const MCP = join(root, 'team-chat-mcp-server')
copyFileSync(join(HERE, '..', 'bin', 'team-chat-mcp-server'), MCP)
const appData = join(root, 'appdata')
const dbPath = join(appData, 'team-chat', 'team-chat.db')
const { initTeamDb } = await import(join(HERE, '..', '..', 'lib', 'team-db.mjs'))

const now = Date.now()
const T = (minAgo) => now - minAgo * 60000

// Seed: room pre-create có worktree (luật task-1 — room phải tồn tại), 2 tin owner
// không ai trả lời sau: 'portal' (machine) + 'wakii' (thật).
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
db.prepare("INSERT INTO rooms (id, worktree, status, created_at) VALUES (?, ?, 'open', ?)").run('alpha', root, T(60))
for (const [sender, text, at] of [
  ['portal', 'deploy xong rồi nhé', T(10)],
  ['wakii', 'chạy lại test đi', T(9)],
]) {
  db.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES ('alpha', ?, 'owner', 'text', ?, ?)")
    .run(sender, JSON.stringify({ text }), at)
}
db.close()

const req = `${JSON.stringify({
  jsonrpc: '2.0', id: 1, method: 'tools/call',
  params: { name: 'team_overview', arguments: { room: 'alpha' } },
})}\n`
const r = spawnSync('node', [MCP], {
  input: req,
  encoding: 'utf8',
  env: { ...process.env, ORCA_APP_DATA: appData },
})
rmSync(root, { recursive: true, force: true })
if (r.status !== 0) { console.error(`mcp-server exit ≠ 0: ${r.stderr}`); process.exit(1) }
const respLines = r.stdout.trim().split('\n').map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
const resp = respLines.find((m) => m.id === 1)
if (!resp || !resp.result || resp.result.isError) {
  console.error(`tools/call team_overview fail: ${r.stdout}${r.stderr}`); process.exit(1)
}
const overview = JSON.parse(resp.result.content[0].text)
const items = (overview.open_items || []).map((i) => i.line || '')

// 1) portal KHÔNG bị flag UNACK
if (items.some((l) => l.includes('UNACK tin Wakii portal'))) {
  console.error(`1) portal bị đếm UNACK (machine sender phải bỏ qua):\n${items.join('\n')}`); process.exit(1)
}
// 2) sender 'wakii' role owner KHÁC vẫn bị flag — không bỏ rộng tay
if (!items.some((l) => l.includes('UNACK tin Wakii wakii'))) {
  console.error(`2) mất UNACK tin owner sender=wakii — skip quá rộng:\n${items.join('\n')}`); process.exit(1)
}

console.log('PASS team-chat-mcp open-items portal: sender portal (machine) khỏi UNACK; sender khác role owner vẫn UNACK')
