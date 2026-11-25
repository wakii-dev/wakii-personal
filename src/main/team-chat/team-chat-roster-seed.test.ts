// Roster mặc định + mirror roster.json (plugin retire 2.3.26 để trống): seed
// chỉ khi slot chưa từng có, [] chủ động xóa được tôn trọng; mirror port
// trung thành mirrorRoster (defaults, skip-write khi không đổi). Real
// PluginKvStore trên temp dir — module không đụng electron.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PluginKvStore } from '../plugins/storage/plugin-storage-store'
import { unwrapStoredValue } from '../ipc/team-chat-utils'
import {
  defaultRosterMembers,
  ensureDefaultTeamChatRoster,
  resolveTeamChatRosterMirrorPath,
  writeTeamChatRosterMirror
} from './team-chat-roster-seed'

const EXPECTED_ORDER = ['captain', 'smith', 'weaver', 'forge', 'mason', 'scout', 'warden']

describe('team-chat-roster-seed — default roster + mirror', () => {
  let profileDir: string
  let store: PluginKvStore
  let rosterPath: string
  let prevClaudeHome: string | undefined

  beforeEach(() => {
    profileDir = mkdtempSync(join(tmpdir(), 'orca-roster-seed-profile-'))
    store = new PluginKvStore(profileDir, 'wakii.team-chat', 'storage.json')
    rosterPath = join(profileDir, 'chat', 'roster.json')
    prevClaudeHome = process.env.WAKII_CLAUDE_HOME
    delete process.env.WAKII_CLAUDE_HOME
  })

  afterEach(() => {
    if (prevClaudeHome === undefined) {
      delete process.env.WAKII_CLAUDE_HOME
    } else {
      process.env.WAKII_CLAUDE_HOME = prevClaudeHome
    }
    rmSync(profileDir, { recursive: true, force: true })
  })

  it('defaultRosterMembers: 7 agent đúng thứ tự DEFAULT_ROSTER_AGENTS, id unique, kind đúng', () => {
    const members = defaultRosterMembers()
    expect(members.map((m) => m.nm)).toEqual(EXPECTED_ORDER)
    expect(new Set(members.map((m) => m.id)).size).toBe(7)
    expect(members.map((m) => m.id).every((id) => id.length > 0)).toBe(true)
    expect(members.every((m) => m.av.length > 0 && m.ti.length > 0)).toBe(true)
    expect(members.find((m) => m.nm === 'captain')?.kind).toBe('captain')
    expect(members.filter((m) => m.nm !== 'captain').every((m) => m.kind === 'worker')).toBe(true)
    // Id sinh mới mỗi lần gọi — caller persist 1 lần rồi thôi.
    expect(defaultRosterMembers()[0]?.id).not.toBe(members[0]?.id)
  })

  it('ensureDefaultTeamChatRoster: store trống → seeded, slot giữ 7 agent', () => {
    const result = ensureDefaultTeamChatRoster(store)
    expect(result).toEqual({ seeded: true })
    const slot = unwrapStoredValue(store.get('team.chat.roster')) as { nm: string }[]
    expect(slot.map((m) => m.nm)).toEqual(EXPECTED_ORDER)
  })

  it('ensureDefaultTeamChatRoster: [] chủ động xóa → KHÔNG re-seed (deliberate-empty contract)', () => {
    store.set('team.chat.roster', [])
    expect(ensureDefaultTeamChatRoster(store)).toEqual({ seeded: false })
    expect(unwrapStoredValue(store.get('team.chat.roster'))).toEqual([])
  })

  it('ensureDefaultTeamChatRoster: roster có sẵn (raw + envelope) → không đụng', () => {
    store.set('team.chat.roster', [{ nm: 'custom', ti: 'X' }])
    expect(ensureDefaultTeamChatRoster(store)).toEqual({ seeded: false })
    expect(unwrapStoredValue(store.get('team.chat.roster'))).toEqual([{ nm: 'custom', ti: 'X' }])
    // Envelope chuẩn {value: [...]} — unwrap path.
    store.set('team.chat.roster', { value: [{ nm: 'env', ti: 'Y' }] })
    expect(ensureDefaultTeamChatRoster(store)).toEqual({ seeded: false })
    expect(unwrapStoredValue(store.get('team.chat.roster'))).toEqual([{ nm: 'env', ti: 'Y' }])
  })

  it('ensureDefaultTeamChatRoster: envelope {value: null} coi như chưa có → seed', () => {
    store.set('team.chat.roster', { value: null })
    expect(ensureDefaultTeamChatRoster(store)).toEqual({ seeded: true })
    expect((unwrapStoredValue(store.get('team.chat.roster')) as { nm: string }[]).length).toBe(7)
  })

  it('ensureDefaultTeamChatRoster: set fail → {seeded:false, reason}', () => {
    const failing = {
      get: () => undefined,
      set: () => ({ ok: false, error: 'disk full' })
    }
    expect(ensureDefaultTeamChatRoster(failing)).toEqual({ seeded: false, reason: 'disk full' })
  })

  it('writeTeamChatRosterMirror: không slot, không file → defaults + trailing newline, mkdir chat/', () => {
    expect(writeTeamChatRosterMirror({ storage: store, rosterPath })).toBe(true)
    expect(readFileSync(rosterPath, 'utf8')).toBe(
      `${JSON.stringify({ ceo: 'CEO', concurrency: 3, defaultProvider: 'claude', members: [] })}\n`
    )
  })

  it('writeTeamChatRosterMirror: slot đầy đủ → mirror đủ name/settings/roster verbatim', () => {
    store.set('team.chat.name', 'Alice')
    store.set('team.chat.settings', { concurrency: 5, defaultProvider: 'codex' })
    const members = [{ av: '🔨', nm: 'smith', ti: 'BE', id: 's1', kind: 'worker' }]
    store.set('team.chat.roster', members)
    expect(writeTeamChatRosterMirror({ storage: store, rosterPath })).toBe(true)
    expect(JSON.parse(readFileSync(rosterPath, 'utf8'))).toEqual({
      ceo: 'Alice',
      concurrency: 5,
      defaultProvider: 'codex',
      members
    })
  })

  it('writeTeamChatRosterMirror: nội dung không đổi → false, không ghi lại', () => {
    writeTeamChatRosterMirror({ storage: store, rosterPath })
    const before = readFileSync(rosterPath, 'utf8')
    expect(writeTeamChatRosterMirror({ storage: store, rosterPath })).toBe(false)
    expect(readFileSync(rosterPath, 'utf8')).toBe(before)
  })

  it('writeTeamChatRosterMirror: settings dạng envelope {value:X} → mirror như raw', () => {
    store.set('team.chat.name', { value: 'Alice' })
    store.set('team.chat.settings', { value: { concurrency: 5, defaultProvider: 'codex' } })
    writeTeamChatRosterMirror({ storage: store, rosterPath })
    expect(JSON.parse(readFileSync(rosterPath, 'utf8'))).toEqual({
      ceo: 'Alice',
      concurrency: 5,
      defaultProvider: 'codex',
      members: []
    })
  })

  it('writeTeamChatRosterMirror: slot đổi → rewrite theo slot mới', () => {
    writeTeamChatRosterMirror({ storage: store, rosterPath })
    store.set('team.chat.name', 'Bob')
    expect(writeTeamChatRosterMirror({ storage: store, rosterPath })).toBe(true)
    expect((JSON.parse(readFileSync(rosterPath, 'utf8')) as { ceo: string }).ceo).toBe('Bob')
  })

  it('writeTeamChatRosterMirror: rác slot → fallback (members [], concurrency 0 → 3)', () => {
    store.set('team.chat.roster', 'nope')
    store.set('team.chat.settings', { concurrency: 0 })
    writeTeamChatRosterMirror({ storage: store, rosterPath })
    expect(JSON.parse(readFileSync(rosterPath, 'utf8'))).toEqual({
      ceo: 'CEO',
      concurrency: 3,
      defaultProvider: 'claude',
      members: []
    })
  })

  it('combined flow theo thứ tự startup: seed → mirror → file chứa 7 members cho ensureWorkerBots', () => {
    ensureDefaultTeamChatRoster(store)
    writeTeamChatRosterMirror({ storage: store, rosterPath })
    const mirror = JSON.parse(readFileSync(rosterPath, 'utf8')) as {
      members: { nm: string }[]
    }
    expect(mirror.members.map((m) => m.nm)).toEqual(EXPECTED_ORDER)
  })

  it('resolveTeamChatRosterMirrorPath: WAKII_CLAUDE_HOME thắng; thiếu thì <home>/.claude', () => {
    process.env.WAKII_CLAUDE_HOME = '/tmp/wch'
    expect(resolveTeamChatRosterMirrorPath('/Users/x')).toBe(
      join('/tmp/wch', 'chat', 'roster.json')
    )
    delete process.env.WAKII_CLAUDE_HOME
    expect(resolveTeamChatRosterMirrorPath('/Users/x')).toBe(
      join('/Users/x', '.claude', 'chat', 'roster.json')
    )
  })
})
