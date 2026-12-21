import { describe, expect, it } from 'vitest'
import { forbiddenStagedPaths, isForbiddenChatScope } from './commit-guard-chat-scope.mjs'

describe('commit-guard-chat-scope', () => {
  it('chặn .claude/chat/** ở mọi depth và suffix', () => {
    expect(isForbiddenChatScope('.claude/chat')).toBe(true)
    expect(isForbiddenChatScope('.claude/chat/')).toBe(true)
    expect(isForbiddenChatScope('.claude/chat/team_overview.db')).toBe(true)
    expect(isForbiddenChatScope('sub/dir/.claude/chat/storage.json')).toBe(true)
    // Fail-safe: path lạ chứa `.claude/chat/` vẫn chặn (git đã normalize trước khi stage).
    expect(isForbiddenChatScope('.claude/chat/./x.db')).toBe(true)
  })

  it('chặn *.team-chat.db ở bất kỳ depth, không nhầm file khác', () => {
    expect(isForbiddenChatScope('orca.team-chat.db')).toBe(true)
    expect(isForbiddenChatScope('/home/x/state/orca.team-chat.db')).toBe(true)
    expect(isForbiddenChatScope('a\\b\\c.team-chat.db')).toBe(true)
    expect(isForbiddenChatScope('team-chat.db.backup')).toBe(false)
    expect(isForbiddenChatScope('src/team-chat/db/schema.ts')).toBe(false)
    expect(isForbiddenChatScope('package.json')).toBe(false)
  })

  it('forbiddenStagedPaths giữ nguyên thứ tự các file vi phạm, bỏ file sạch', () => {
    expect(
      forbiddenStagedPaths(['package.json', '.claude/chat/events.db', 'x.team-chat.db'])
    ).toEqual(['.claude/chat/events.db', 'x.team-chat.db'])
    expect(forbiddenStagedPaths(['package.json', 'src/main/index.ts'])).toEqual([])
  })
})
