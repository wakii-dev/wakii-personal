// wakii-team-chat-config — parser subset + collector (feature wakii.yaml team-chat).
// Chạy: node --test tests/wakii-team-chat-config.test.mjs (hoặc orca plugin test).
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  collectTeamChatFromRooms,
  normalizeTeamChat,
  parseTeamChatYaml,
  readWorktreeTeamChat,
} from '../lib/wakii-team-chat-config.mjs'

const VALID = `# comment
team-chat:
  agents:
    captain-rai:
      brief: .claude/agents/captain-rai.md   # agent-def project scope
      role: captain
  rooms:
    orca-rai:
      captain: captain-rai
`

test('parseTeamChatYaml: parse đúng shape chuẩn (comment + giá trị)', () => {
  assert.deepEqual(parseTeamChatYaml(VALID), {
    agents: { 'captain-rai': { brief: '.claude/agents/captain-rai.md', role: 'captain' } },
    rooms: { 'orca-rai': { captain: 'captain-rai' } },
  })
})

test('parseTeamChatYaml: giá trị quote đơn/kép được bỏ quote', () => {
  assert.deepEqual(parseTeamChatYaml(`team-chat:\n  agents:\n    a:\n      brief: 'x.md'\n      role: "cap"\n  rooms:\n    r:\n      captain: a\n`), {
    agents: { a: { brief: 'x.md', role: 'cap' } },
    rooms: { r: { captain: 'a' } },
  })
})

test('parseTeamChatYaml: section vắng / yaml hỏng / sai shape → null', () => {
  assert.equal(parseTeamChatYaml('rules:\n  declaration: x.json\n'), null)
  assert.equal(parseTeamChatYaml(''), null)
  assert.equal(parseTeamChatYaml('team-chat: [broken\n'), null)
  assert.equal(parseTeamChatYaml('team-chat:\n  agents: 5\n'), null)
  // agent thiếu role → null (fallback)
  assert.equal(parseTeamChatYaml('team-chat:\n  agents:\n    a:\n      brief: x.md\n  rooms: {}\n'), null)
  // room thiếu captain → null
  assert.equal(parseTeamChatYaml('team-chat:\n  agents: {}\n  rooms:\n    r:\n      x: 1\n'), null)
  // list → null
  assert.equal(parseTeamChatYaml('team-chat:\n  agents:\n    - a\n'), null)
})

test('parseTeamChatYaml: quote + comment cuối vẫn bỏ quote đúng (review P2)', () => {
  assert.deepEqual(
    parseTeamChatYaml(`team-chat:\n  agents:\n    a:\n      brief: 'x.md' # ghi chú\n      role: "cap" # ghi chú kép\n  rooms:\n    r:\n      captain: a\n`),
    { agents: { a: { brief: 'x.md', role: 'cap' } }, rooms: { r: { captain: 'a' } } },
  )
  // "#" bên trong quote không bị coi là comment
  assert.deepEqual(
    parseTeamChatYaml(`team-chat:\n  agents:\n    a:\n      brief: "x # y.md"\n      role: cap\n  rooms:\n    r:\n      captain: a\n`),
    { agents: { a: { brief: 'x # y.md', role: 'cap' } }, rooms: { r: { captain: 'a' } } },
  )
})

test('normalizeTeamChat: cả agents lẫn rooms rỗng → null', () => {
  assert.equal(normalizeTeamChat({ agents: {}, rooms: {} }), null)
})

test('readWorktreeTeamChat: đọc wakii.yaml từ worktree; thiếu file → null', () => {
  const wt = mkdtempSync(join(tmpdir(), 'tc-config-wt-'))
  try {
    writeFileSync(join(wt, 'wakii.yaml'), VALID)
    assert.equal(readWorktreeTeamChat(wt)?.rooms['orca-rai'].captain, 'captain-rai')
  } finally {
    rmSync(wt, { recursive: true, force: true })
  }
  assert.equal(readWorktreeTeamChat(join(tmpdir(), 'tc-config-missing')), null)
  assert.equal(readWorktreeTeamChat(''), null)
  assert.equal(readWorktreeTeamChat('relative/path'), null)
})

test('collectTeamChatFromRooms: merge rooms.json → teamChat; không yaml → null', () => {
  const chatDir = mkdtempSync(join(tmpdir(), 'tc-config-chat-'))
  const wt = mkdtempSync(join(tmpdir(), 'tc-config-wt2-'))
  try {
    // chưa có rooms.json → null
    assert.equal(collectTeamChatFromRooms(chatDir), null)
    // room không worktree → null
    writeFileSync(join(chatDir, 'rooms.json'), JSON.stringify({ 'room-a': {} }))
    assert.equal(collectTeamChatFromRooms(chatDir), null)
    // room có worktree khai captain-rai → merge
    writeFileSync(join(wt, 'wakii.yaml'), VALID)
    writeFileSync(
      join(chatDir, 'rooms.json'),
      JSON.stringify({ 'orca-rai': { worktree: wt }, 'room-b': {} }),
    )
    const tc = collectTeamChatFromRooms(chatDir)
    assert.deepEqual(tc, {
      agents: { 'captain-rai': { brief: '.claude/agents/captain-rai.md', role: 'captain' } },
      rooms: { 'orca-rai': { captain: 'captain-rai' } },
    })
    // rooms.json hỏng cú pháp → null (fallback)
    writeFileSync(join(chatDir, 'rooms.json'), '{broken')
    assert.equal(collectTeamChatFromRooms(chatDir, Date.now() + 30000), null)
  } finally {
    rmSync(chatDir, { recursive: true, force: true })
    rmSync(wt, { recursive: true, force: true })
  }
})

test('collectTeamChatFromRooms: cache theo mtime — yaml đổi là data mới', () => {
  const chatDir = mkdtempSync(join(tmpdir(), 'tc-config-chat3-'))
  const wt = mkdtempSync(join(tmpdir(), 'tc-config-wt3-'))
  try {
    writeFileSync(join(wt, 'wakii.yaml'), VALID)
    writeFileSync(join(chatDir, 'rooms.json'), JSON.stringify({ 'orca-rai': { worktree: wt } }))
    const t1 = collectTeamChatFromRooms(chatDir)
    assert.equal(t1.rooms['orca-rai'].captain, 'captain-rai')
    // đổi yaml (mtime mới) → cache vỡ, captain đổi
    const t = Date.now() / 1000 + 5
    writeFileSync(join(wt, 'wakii.yaml'), VALID.replaceAll('captain-rai', 'captain-x'))
    utimesSync(join(wt, 'wakii.yaml'), t, t)
    const t2 = collectTeamChatFromRooms(chatDir, Date.now() + 1000)
    assert.equal(t2.rooms['orca-rai'].captain, 'captain-x')
  } finally {
    rmSync(chatDir, { recursive: true, force: true })
    rmSync(wt, { recursive: true, force: true })
  }
})
