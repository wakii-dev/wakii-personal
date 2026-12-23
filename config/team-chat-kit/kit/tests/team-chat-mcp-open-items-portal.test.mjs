#!/usr/bin/env node
// task-2 — UNACK/chip classifier bỏ qua sender 'portal': seat portal = machine sender,
// không phải tin Wakii cần ack → openItemsDb không flag portal ở CẢ cat-3 (UNACK
// owner message) lẫn cat-2 (chip HỎI/BLOCKED); sender khác vẫn bị flag (không bỏ rộng tay).
// Path thật: spawn team-chat-mcp-server (JSON-RPC stdio) → tools/call team_overview
// (consumer trực tiếp của openItemsDb). Classifier python song song trong bin
// team-chat (phục vụ open-items CLI + chat_open_items) được cover ở
// team-open-items.test.mjs case 7–8.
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

// Seed 2 room pre-create có worktree (luật task-1 — room phải tồn tại):
// - alpha: 2 tin owner không ai trả lời — 'portal' (machine) + 'wakii' (thật) → cat-3
// - beta: 2 chip worker-role [HỎI] chưa có captain/owner trả lời sau — portal + bee → cat-2
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
for (const id of ['alpha', 'beta']) {
  db.prepare("INSERT INTO rooms (id, worktree, status, created_at) VALUES (?, ?, 'open', ?)").run(id, root, T(60))
}
for (const [room, sender, role, text, at] of [
  ['alpha', 'portal', 'owner', 'deploy xong rồi nhé', T(10)],
  ['alpha', 'wakii', 'owner', 'chạy lại test đi', T(9)],
  ['beta', 'portal', 'worker', '[HỎI] chip portal cần trả lời', T(10)], // machine drift — chip phải bỏ qua
  ['beta', 'bee', 'worker', '[HỎI] chip bee chưa trả lời', T(9)], // chip thật — vẫn flag
]) {
  db.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, 'text', ?, ?)")
    .run(room, sender, role, JSON.stringify({ text }), at)
}
db.close()

const call = (id, room) => `${JSON.stringify({
  jsonrpc: '2.0', id, method: 'tools/call',
  params: { name: 'team_overview', arguments: { room } },
})}\n`
const r = spawnSync('node', [MCP], {
  input: call(1, 'alpha') + call(2, 'beta'),
  encoding: 'utf8',
  env: { ...process.env, ORCA_APP_DATA: appData },
})
rmSync(root, { recursive: true, force: true })
if (r.status !== 0) { console.error(`mcp-server exit ≠ 0: ${r.stderr}`); process.exit(1) }
const respLines = r.stdout.trim().split('\n').map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
const itemsOf = (id) => {
  const resp = respLines.find((m) => m.id === id)
  if (!resp || !resp.result || resp.result.isError) {
    console.error(`tools/call team_overview id=${id} fail: ${r.stdout}${r.stderr}`); process.exit(1)
  }
  return (JSON.parse(resp.result.content[0].text).open_items || []).map((i) => i.line || '')
}
const owner = itemsOf(1)
const chips = itemsOf(2)

// 1) cat-3: portal KHÔNG bị flag UNACK
if (owner.some((l) => l.includes('UNACK tin Wakii portal'))) {
  console.error(`1) portal bị đếm UNACK (machine sender phải bỏ qua):\n${owner.join('\n')}`); process.exit(1)
}
// 2) cat-3: sender 'wakii' role owner KHÁC vẫn bị flag — không bỏ rộng tay
if (!owner.some((l) => l.includes('UNACK tin Wakii wakii'))) {
  console.error(`2) mất UNACK tin owner sender=wakii — skip quá rộng:\n${owner.join('\n')}`); process.exit(1)
}
// 3) cat-2: chip HỎI worker-role của portal KHÔNG thành item; sender khác vẫn chip
if (chips.some((l) => l.includes('HỎI từ portal'))) {
  console.error(`3) chip portal bị đếm HỎI (machine sender phải bỏ qua):\n${chips.join('\n')}`); process.exit(1)
}
if (!chips.some((l) => l.includes('HỎI từ bee'))) {
  console.error(`3) mất chip HỎI sender=bee — skip quá rộng:\n${chips.join('\n')}`); process.exit(1)
}

console.log('PASS team-chat-mcp open-items portal: sender portal (machine) khỏi UNACK + khỏi chip HỎI; sender khác vẫn flag')
