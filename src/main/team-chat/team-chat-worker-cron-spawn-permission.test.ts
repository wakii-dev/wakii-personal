// BO-001C — seam ORCA_CHAT_PERMISSION_MODE cho spawnHeadlessCaptain:
// full-access → có --dangerously-skip-permissions + prompt mode=full-access;
// mode khác/absent → KHÔNG flag + prompt mode thật (fail-closed).
// execFile mock chặn spawn thật + bắt args; kv fake như cron-alerts test.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { tmpdir } from 'node:os'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { TeamDbRow } from './team-chat-worker-autonomy-shared'
import { createCronSection } from './team-chat-worker-cron'

vi.mock('node:child_process', () => ({
  execFile: vi.fn(
    (
      cmd: string,
      args: string[],
      _opts: unknown,
      cb?: (e: unknown, out: string) => void
    ) => {
      calls.push({ cmd, args })
      setTimeout(() => cb?.(null, ''), 0)
      return { pid: 4242, unref: vi.fn() }
    }
  ),
  spawnSync: vi.fn(),
  spawn: vi.fn()
}))

const calls: { cmd: string; args: string[] }[] = []

const PREV_CLAUDE_BIN = process.env.CLAUDE_BIN
const PREV_PERM_MODE = process.env.ORCA_CHAT_PERMISSION_MODE

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
  // resolveClaudeBin đọc CLAUDE_BIN trước — pin 'claude' cho path dự đoán được
  if (PREV_CLAUDE_BIN === undefined) {
    delete process.env.CLAUDE_BIN
  } else {
    process.env.CLAUDE_BIN = PREV_CLAUDE_BIN
  }
  if (PREV_PERM_MODE === undefined) {
    delete process.env.ORCA_CHAT_PERMISSION_MODE
  } else {
    process.env.ORCA_CHAT_PERMISSION_MODE = PREV_PERM_MODE
  }
})

const ROOM = 'orca'
const NOW = 1_800_000_000_000
const TICKET = {
  id: 't-bo001c',
  identifier: 'BO-001C',
  status: 'queued'
} as TeamDbRow

function fakeKv() {
  const store = new Map<string, string>()
  return {
    store,
    cronKvGet: async (key: string) => store.get(key) ?? null,
    cronKvSet: async (key: string, value: unknown) => {
      store.set(key, String(value))
    }
  }
}

function section() {
  process.env.CLAUDE_BIN = 'claude' // pin binary path (resolveClaudeBin ưu tiên CLAUDE_BIN)
  const kv = fakeKv()
  const ctx = {
    log: () => {},
    hostShim: { call: async () => ({}) },
    execCli: async () => '',
    roomWorktreeOf: async () => tmpdir(),
    cronKvClaimSync: () => false, // syncLinearTicketState skip → execFile chỉ claude spawn
    cronKvSet: kv.cronKvSet,
    cronInFlightRead: async () => null,
    cronInFlightClear: async () => {},
    cronKvGet: kv.cronKvGet,
    cronKvDel: async () => {},
    cronKvClaim: async () => true,
    postRoom: async () => {}
  } as unknown as Parameters<typeof createCronSection>[0]
  return createCronSection(ctx)
}

describe('BO-001C — spawnHeadlessCaptain theo seam ORCA_CHAT_PERMISSION_MODE', () => {
  it.each([
    ['absent', undefined],
    ['ask', 'ask'],
    ['accept-edits', 'accept-edits'],
    ['auto', 'auto']
  ])('mode %s → KHÔNG bypass flag + prompt mode=%s', async (_label, mode) => {
    const prev = process.env.ORCA_CHAT_PERMISSION_MODE
    if (mode === undefined) {
      delete process.env.ORCA_CHAT_PERMISSION_MODE
    } else {
      process.env.ORCA_CHAT_PERMISSION_MODE = mode as string
    }
    try {
      calls.length = 0
      const sec = section()
      await sec.spawnHeadlessCaptain(ROOM, TICKET, NOW)
      expect(calls).toHaveLength(1)
      // prompt KHÔNG phải lúc nào cũng args cuối-2 (flag có/không đổi layout)
      // → tìm theo marker text
      const prompt = calls[0]!.args.find((a) =>
        a.includes('chat permission mode')
      )!
      const promptMode =
        mode === undefined ? 'unset' : (mode as string)
      expect(prompt).toContain(`chat permission mode=${promptMode}`)
      expect(calls[0]!.args).not.toContain('--dangerously-skip-permissions')
    } finally {
      if (prev === undefined) {
        delete process.env.ORCA_CHAT_PERMISSION_MODE
      } else {
        process.env.ORCA_CHAT_PERMISSION_MODE = prev
      }
    }
  })

  it('mode full-access → CÓ bypass flag', async () => {
    const prev = process.env.ORCA_CHAT_PERMISSION_MODE
    process.env.ORCA_CHAT_PERMISSION_MODE = 'full-access'
    try {
      calls.length = 0
      const sec = section()
      await sec.spawnHeadlessCaptain(ROOM, TICKET, NOW)
      expect(calls).toHaveLength(1)
      expect(calls[0]!.args).toContain('--dangerously-skip-permissions')
      const prompt = calls[0]!.args.find((a) =>
        a.includes('chat permission mode')
      )!
      expect(prompt).toContain('chat permission mode=full-access')
    } finally {
      if (prev === undefined) {
        delete process.env.ORCA_CHAT_PERMISSION_MODE
      } else {
        process.env.ORCA_CHAT_PERMISSION_MODE = prev
      }
    }
  })
})

describe('BO-001C — claude args layout spawn headless (caffeinate darwin)', () => {
  it('args: caffeinate -is <claude> -p <prompt> [flag] — flag sau prompt', async () => {
    process.env.ORCA_CHAT_PERMISSION_MODE = 'full-access'
    try {
      calls.length = 0
      const sec = section()
      await sec.spawnHeadlessCaptain(ROOM, TICKET, NOW)
      expect(calls[0]!.cmd).toBe('caffeinate')
      expect(calls[0]!.args.slice(0, 3)).toEqual(['-is', 'claude', '-p'])
      // flag phải nằm SAU prompt (args cuối) — không lẫn vào giữa
      const { args } = calls[0]!
      expect(args.indexOf('--dangerously-skip-permissions')).toBe(args.length - 1)
      expect(typeof args.at(-2)).toBe('string') // prompt
      expect((args.at(-2) as string).length).toBeGreaterThan(100)
    } finally {
      delete process.env.ORCA_CHAT_PERMISSION_MODE
    }
  })
})

describe('BO-001C — fail-closed khi env module load', () => {
  it('unset → prompt mode=unset (KHÔNG undefined literal)', async () => {
    delete process.env.ORCA_CHAT_PERMISSION_MODE
    calls.length = 0
    const sec = section()
    await sec.spawnHeadlessCaptain(ROOM, TICKET, NOW)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.args).not.toContain('--dangerously-skip-permissions')
    const prompt = calls[0]!.args.find((a) =>
      a.includes('chat permission mode')
    )!
    expect(prompt).toContain('chat permission mode=unset')
  })
})
