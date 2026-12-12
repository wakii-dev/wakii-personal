// BO-001C — seam ORCA_CHAT_PERMISSION_MODE cho captain respawn: full-access →
// `claude --resume <sid>` kèm --dangerously-skip-permissions; mode khác/absent
// → KHÔNG flag (fail-closed). Drive checkTick với DB test thật (ORCA_APP_DATA
// tmp), session jsonl fake + cliRun capture.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { withTeamDb, upsertRoom } from './lib/team-db.mjs'
import { insertTicket } from './lib/team-db-tickets.mjs'
import { encodeCwdProject } from './lib/captain-respawn.mjs'
import { createCaptainRespawnSection } from './team-chat-worker-captain-respawn-section'
import type { WatchdogSectionCtx } from './team-chat-worker-watchdog'

const ROOM = 'orca'
const SESSION_ID = 'sess-bo001c-respawn'
const CWD = tmpdir()
const CAPTAIN_PANE = 'term_dead1' // pane trong workers DB nhưng KHÔNG live

const cliCalls: { args: string[] }[] = []
let PREV_PERM_MODE: string | undefined

function seedSessionFile() {
  // session transcript fake: <cfg>/projects/<enc-cwd>/<sid>.jsonl — sessionValid
  // chỉ existsSync, nội dung không cần parse
  const sessDir = join(
    process.env.WAKII_CLAUDE_HOME!,
    'projects',
    encodeCwdProject(CWD)
  )
  mkdirSync(sessDir, { recursive: true })
  writeFileSync(join(sessDir, `${SESSION_ID}.jsonl`), '[]\n')
}

function seedDb() {
  withTeamDb((db) => {
    upsertRoom(db, { id: ROOM, worktree: CWD })
    insertTicket(db, {
      id: 't-bo001c-respawn',
      room: ROOM,
      issueId: 'BO-001C-R',
      identifier: 'BO-001C-R',
      title: 'seed respawn'
    })
    db.prepare(
      "INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)"
    ).run(
      `captain.session.${ROOM}`,
      JSON.stringify({ sessionId: SESSION_ID, cwd: CWD, at: Date.now() }),
      Date.now()
    )
    db.prepare(
      "INSERT OR REPLACE INTO workers (pane, name, room, provider, worktree, hired_at) VALUES (?, 'captain', ?, 'claude', ?, ?)"
    ).run(CAPTAIN_PANE, ROOM, CWD, Date.now())
  })
}

function makeSection() {
  // claudeProjectsDir tính lúc createCaptainRespawnSection → set CLAUDE_CONFIG_DIR
  // về home test-env TRƯỚC khi gọi (sessionValid đọc theo nó)
  process.env.CLAUDE_CONFIG_DIR = process.env.WAKII_CLAUDE_HOME!
  const ctx = {
    log: () => {},
    cliRun: async (args: string[]) => {
      cliCalls.push({ args })
      if (args[0] === 'terminal' && args[1] === 'create') {
        return JSON.stringify({ result: { handle: 'term_respawn1' } })
      }
      if (args[0] === 'terminal' && args[1] === 'read') {
        return '╭╮ Claude Code v2' // TUI_RE match → IIFE thoát sau 1 read (không sleep)
      }
      return ''
    },
    livePanes: async () => new Set<string>(['term_other_room']), // captain pane KHÔNG live
    roomWorktreeOf: async () => CWD,
    cronKvClaim: async () => true,
    wakeCaptainFor: async () => null
  } as unknown as WatchdogSectionCtx
  return createCaptainRespawnSection(ctx)
}

afterAll(() => {
  const prevConfig = process.env.CLAUDE_CONFIG_DIR
  cleanupTeamChatWorkerTestEnv()
  if (prevConfig === undefined) {
    delete process.env.CLAUDE_CONFIG_DIR
  } else {
    process.env.CLAUDE_CONFIG_DIR = prevConfig
  }
  if (PREV_PERM_MODE === undefined) {
    delete process.env.ORCA_CHAT_PERMISSION_MODE
  } else {
    process.env.ORCA_CHAT_PERMISSION_MODE = PREV_PERM_MODE
  }
})

describe('BO-001C — captain respawn theo seam ORCA_CHAT_PERMISSION_MODE', () => {
  it.each([
    ['absent', undefined],
    ['ask', 'ask']
  ])('mode %s → claude --resume KHÔNG bypass flag', async (_label, mode) => {
    PREV_PERM_MODE = process.env.ORCA_CHAT_PERMISSION_MODE
    seedSessionFile()
    if (mode === undefined) {
      delete process.env.ORCA_CHAT_PERMISSION_MODE
    } else {
      process.env.ORCA_CHAT_PERMISSION_MODE = mode as string
    }
    try {
      seedDb()
      cliCalls.length = 0
      const respawn = makeSection()
      const out = await respawn.checkTick(ROOM)
      expect(out.action).toBe('respawn')
      expect(out.mode).toBe('resume')
      const create = cliCalls.find((c) => c.args[1] === 'create')!
      const cmd = create.args[create.args.indexOf('--command') + 1]!
      expect(cmd).toBe(`claude --resume ${SESSION_ID}`)
      expect(cmd).not.toContain('--dangerously-skip-permissions')
    } finally {
      if (PREV_PERM_MODE === undefined) {
        delete process.env.ORCA_CHAT_PERMISSION_MODE
      } else {
        process.env.ORCA_CHAT_PERMISSION_MODE = PREV_PERM_MODE
      }
    }
  })

  it('mode full-access → claude --resume CÓ bypass flag', async () => {
    PREV_PERM_MODE = process.env.ORCA_CHAT_PERMISSION_MODE
    seedSessionFile()
    process.env.ORCA_CHAT_PERMISSION_MODE = 'full-access'
    try {
      seedDb()
      cliCalls.length = 0
      const respawn = makeSection()
      const out = await respawn.checkTick(ROOM)
      expect(out.action).toBe('respawn')
      expect(out.mode).toBe('resume')
      const create = cliCalls.find((c) => c.args[1] === 'create')!
      const cmd = create.args[create.args.indexOf('--command') + 1]!
      expect(cmd).toBe(
        `claude --resume ${SESSION_ID} --dangerously-skip-permissions`
      )
    } finally {
      if (PREV_PERM_MODE === undefined) {
        delete process.env.ORCA_CHAT_PERMISSION_MODE
      } else {
        process.env.ORCA_CHAT_PERMISSION_MODE = PREV_PERM_MODE
      }
    }
  })
})
