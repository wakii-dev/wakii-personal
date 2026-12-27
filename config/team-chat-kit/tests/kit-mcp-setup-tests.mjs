// Tests MCP team-chat per-provider setup (CEO duyệt 12/11) — chạy node trực tiếp,
// chỉ đụng temp dirs (fake home), không đụng config thật ~/.claude.json ~/.zcode.
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { agentMcpPlan, setupTeamChatMcp } = await import(new URL('../lib/kit-install.mjs', import.meta.url))

// ── agentMcpPlan: map agent → provider/role/env ──
const plan = agentMcpPlan({
  captain: {},
  zcaptain: { provider: 'zcode' },
  mason: {},
}, 'claude', '/fake/deploy')
assert.equal(plan.length, 3)
const byName = Object.fromEntries(plan.map((e) => [e.name, e]))
assert.equal(byName.captain.provider, 'claude')
assert.deepEqual(byName.captain.env, { MCP_ROLE: 'captain', MCP_FROM: 'captain' })
assert.equal(byName.zcaptain.provider, 'zcode')
assert.deepEqual(byName.zcaptain.env, { MCP_ROLE: 'captain', MCP_FROM: 'zcaptain' }, 'zcaptain là captain (thay rooms.captain)')
assert.deepEqual(byName.mason.env, { MCP_ROLE: 'worker', MCP_FROM: 'mason' })
assert.equal(byName.mason.command, join('/fake/deploy', 'bin', 'team-chat-mcp-server'))

// ── setupTeamChatMcp: merge claude + zcode config giữ nguyên phần khác ──
const home = mkdtempSync(join(tmpdir(), 'mcp-home-'))
writeFileSync(join(home, '.claude.json'), JSON.stringify({ mcpServers: { 'web-reader': { type: 'http', url: 'https://x' } }, other: 1 }))
mkdirSync(join(home, '.zcode', 'cli'), { recursive: true })
writeFileSync(join(home, '.zcode', 'cli', 'setting.json'), JSON.stringify({ features: { mcp: true }, mcp: { servers: {} } }))

const logs = []
setupTeamChatMcp(home, join(home, '.claude'), (m) => logs.push(m))
const claudeCfg = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8'))
assert.equal(claudeCfg.other, 1, 'phần khác giữ nguyên')
assert.equal(claudeCfg.mcpServers['web-reader'].type, 'http', 'server có sẵn giữ nguyên')
assert.equal(claudeCfg.mcpServers['team-chat'].env.MCP_ROLE, 'captain', 'captain → tên canonical team-chat, role captain')
assert.equal(claudeCfg.mcpServers['team-chat'].command, join(home, '.claude', 'bin', 'team-chat-mcp-server'))
assert.equal(claudeCfg.mcpServers['team-chat-mason'].env.MCP_FROM, 'mason', 'worker → team-chat-<agent>')
const zcodeCfg = JSON.parse(readFileSync(join(home, '.zcode', 'cli', 'setting.json'), 'utf8'))
assert.equal(zcodeCfg.features.mcp, true)
assert.equal(zcodeCfg.mcp.servers['team-chat'].env.MCP_ROLE, 'captain', 'zcaptain vào config zcode')

// ── Idempotent: chạy lần 2 — không trùng, không update (up-to-date) ──
const logs2 = []
setupTeamChatMcp(home, join(home, '.claude'), (m) => logs2.push(m))
const claudeCfg2 = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8'))
assert.deepEqual(claudeCfg2, claudeCfg, 'chạy lại không đổi file')
assert.ok(logs2.some((m) => m.includes('up-to-date')))
assert.equal(logs2.filter((m) => m.includes('thêm') || m.includes('update')).length, 0, 'không thêm/update lần 2')

// ── Update env khi khác: đổi role captain entry → chạy lại sửa lại đúng ──
claudeCfg2.mcpServers['team-chat'].env = { MCP_ROLE: 'worker', MCP_FROM: 'captain' }
writeFileSync(join(home, '.claude.json'), JSON.stringify(claudeCfg2))
const logs3 = []
setupTeamChatMcp(home, join(home, '.claude'), (m) => logs3.push(m))
const claudeCfg3 = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8'))
assert.deepEqual(claudeCfg3.mcpServers['team-chat'].env, { MCP_ROLE: 'captain', MCP_FROM: 'captain' }, 'env sai → update lại')
assert.ok(logs3.some((m) => m.includes('update')))

// ── Roster thiếu → fallback 7 agent mặc định; zcode file vắng → skip ──
const home2 = mkdtempSync(join(tmpdir(), 'mcp-home2-'))
writeFileSync(join(home2, '.claude.json'), JSON.stringify({}))
const logs4 = []
// rosterFile fake KHÔNG tồn tại → fallback (không đọc nhầm roster thật ~/.claude/chat)
setupTeamChatMcp(home2, join(home2, '.claude'), (m) => logs4.push(m), join(home2, 'chat', 'roster.json'))
const cfg4 = JSON.parse(readFileSync(join(home2, '.claude.json'), 'utf8'))
assert.equal(Object.keys(cfg4.mcpServers).length, 7, 'fallback 7 agent claude')
assert.ok(logs4.some((m) => m.includes('fallback')), 'log rõ fallback')
assert.ok(logs4.some((m) => m.includes('mcp zcode skip')), 'zcode file vắng → skip + log')

// ── Provider lạ trong roster → skip, không đoán config ──
const home3 = mkdtempSync(join(tmpdir(), 'mcp-home3-'))
writeFileSync(join(home3, '.claude.json'), JSON.stringify({}))
const logs5 = []
setupTeamChatMcp(home3, join(home3, '.claude'), (m) => logs5.push(m)) // roster thật có applier; fake roster qua plan test:
const planX = agentMcpPlan({ scout: { provider: 'codex' } }, 'claude', '/x')
assert.equal(planX[0].provider, 'codex', 'provider từ roster giữ nguyên — applier lạ skip ở setup (log)')

// ── Windows: Windows không thực thi trực tiếp file node-script (shebang) →
// entry phải là {command:'node', args:[<bin>]} — applyClaudeMcp và applyZcodeMcp
// cùng dùng plan command nên cả 2 provider được vá chung. ──
const homeW = mkdtempSync(join(tmpdir(), 'mcp-home-win-'))
const planW = agentMcpPlan({ captain: {} }, 'claude', join(homeW, '.claude'), 'win32')
assert.equal(planW[0].command, 'node', 'win32 → command là node')
assert.equal(planW[0].args[0], join(homeW, '.claude', 'bin', 'team-chat-mcp-server'), 'win32 → args trỏ bin mcp-server')
const planM = agentMcpPlan({ captain: {} }, 'claude', join(homeW, '.claude'), 'darwin')
assert.equal(planM[0].command, join(homeW, '.claude', 'bin', 'team-chat-mcp-server'), 'non-win32 giữ nguyên command trực tiếp')
assert.equal(planM[0].args[0], undefined, 'non-win32 không có args')

// ── ~/.claude.json CHƯA TỒN TẠI (máy cài mới) → tạo file + merge entry ──
const home4 = mkdtempSync(join(tmpdir(), 'mcp-home4-'))
setupTeamChatMcp(home4, join(home4, '.claude'), () => {}, join(home4, 'chat', 'roster.json'))
const cfg5 = JSON.parse(readFileSync(join(home4, '.claude.json'), 'utf8'))
assert.equal(cfg5.mcpServers['team-chat'].env.MCP_ROLE, 'captain', 'file vắng → tạo + entry captain vào được')

// ── ~/.claude.json tồn tại nhưng JSON hỏng → skip nhưng log LOUD (không im lặng) ──
const home5 = mkdtempSync(join(tmpdir(), 'mcp-home5-'))
writeFileSync(join(home5, '.claude.json'), '{ broken json')
const logs6 = []
setupTeamChatMcp(home5, join(home5, '.claude'), (m) => logs6.push(m), join(home5, 'chat', 'roster.json'))
assert.ok(logs6.some((m) => m.includes('không đọc được')), 'JSON hỏng → log loud có lý do')
assert.ok(!existsSync(`${join(home5, '.claude.json')  }.tmp`), 'không ghi đè file hỏng')

for (const p of [home, home2, home3, homeW, home4, home5]) {rmSync(p, { recursive: true, force: true })}
console.log('kit-mcp-setup-tests: PASS')
