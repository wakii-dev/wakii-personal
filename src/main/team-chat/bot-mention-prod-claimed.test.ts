// Bug 29/11 — prod claimed gate mất row captain qua đổi userData (rebrand
// orca→wakii: DB mới sinh, pane captain cũ không được adopt lại) → tick skip
// MỌI room, mention @bot không handoff. Fallback captainSessionLive (kv
// captain.session.<room> + transcript jsonl mtime <24h) phải mở gate; ghế
// captain tắt thật (transcript nguội) phải đóng lại. Full-chain test chạy prod
// deps thật (claimRoom/seenAt/botSeats qua kv + bots root) — chỉ handoff là spy.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { setTeamKv, upsertRoom, withTeamDb, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'
import { botMentionTick, captainSessionLive, claimedForBotMention } from './bot-mention-prod'

const ROOM = 'orca'
const NONCE = Math.random().toString(36).slice(2, 8)
const SEAT_ID = `seat-${NONCE}-warden`
const BOT_ID = `bot-${NONCE}-warden`
const SESSION_ID = `sess-${NONCE}`
const CWD = '/tmp/wt/orca'

let cfgDir = ''

function transcriptPath(): string {
  // encodeCwdProject parity captain-respawn: '/' và '.' → '-'.
  return join(
    cfgDir,
    'projects',
    CWD.split('/')
      .map((s) => s.replaceAll('.', '-'))
      .join('-'),
    `${SESSION_ID}.jsonl`
  )
}

function seedSessionKv(): void {
  withTeamDbVal((db: TeamDb) => {
    // Ghi RAW như hook kit (captain-session-reg.py: json.dumps 1 lớp) — không
    // qua setTeamKv (nó stringify thêm 1 lớp, lệch shape prod).
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
      `captain.session.${ROOM}`,
      JSON.stringify({ sessionId: SESSION_ID, cwd: CWD }),
      Date.now()
    )
    return true
  }, null)
}

function seedFreshTranscript(): void {
  const p = transcriptPath()
  mkdirSync(join(p, '..'), { recursive: true })
  writeFileSync(p, '{}\n')
}

function seedSeat(): void {
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, `team.chat.botseat.${ROOM}.${SEAT_ID}`, BOT_ID)
    return true
  }, null)
}

function seedBotDir(): void {
  const dir = join(process.env.ORCA_APP_DATA ?? '', 'bots', `${BOT_ID}-dir`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'bot.json'), JSON.stringify({ id: BOT_ID, name: 'Warden' }))
}

function seedRoom(): void {
  withTeamDb((db: TeamDb) => {
    upsertRoom(db, { id: ROOM, worktree: CWD, status: 'open' })
  })
}

beforeEach(() => {
  // DB fresh per test qua FRESH_DB_PER_TEST_FILES (team-chat-worker-test-env) —
  // ở đây chỉ cần CLAUDE_CONFIG_DIR riêng để transcript check không dính ~/.claude thật.
  rmSync(cfgDir, { recursive: true, force: true })
  cfgDir = join(mkdtempSync(join(tmpdir(), 'bot-mention-claimed-cfg-')), '.claude-config')
  process.env.CLAUDE_CONFIG_DIR = cfgDir
})

afterAll(() => {
  delete process.env.CLAUDE_CONFIG_DIR
  cleanupTeamChatWorkerTestEnv()
})

describe('captainSessionLive — kv session + transcript jsonl', () => {
  it('không có kv captain.session → false', async () => {
    expect(await captainSessionLive(ROOM)).toBe(false)
  })

  it('kv có nhưng transcript thiếu → false', async () => {
    seedSessionKv()
    expect(await captainSessionLive(ROOM)).toBe(false)
  })

  it('kv + transcript mới ghi (mtime bây giờ) → true', async () => {
    seedSessionKv()
    seedFreshTranscript()
    expect(await captainSessionLive(ROOM)).toBe(true)
    expect(await claimedForBotMention(ROOM)).toBe(true)
  })
})

describe('claimedForBotMention — row captain vẫn được nhận như cũ', () => {
  it('row workers captain live (không cần session kv) → true', async () => {
    withTeamDb((db: TeamDb) => {
      db.prepare(
        "INSERT INTO workers (pane, name, room, provider, hired_at) VALUES ('term_x', 'captain', ?, 'claude', ?)"
      ).run(ROOM, Date.now())
    })
    expect(await claimedForBotMention(ROOM)).toBe(true)
  })
})

describe('full chain — mention @warden route qua prod deps khi chỉ có captain session', () => {
  it('tick handoff seat Warden (claimed fallback mở gate)', async () => {
    seedRoom()
    seedSeat()
    seedBotDir()
    seedSessionKv()
    seedFreshTranscript()
    const handoffs: { room: string; botId: string; botName: string; seatId: string }[] = []
    // Emit seam thật của worker bị ghi đè bằng spy — phần trước emit (gate →
    // claim → seats → anti-loop → marker) chạy prod deps không mock.
    const { setBotMentionHandoffEmit } = await import('./bot-mention-prod')
    setBotMentionHandoffEmit((input) => {
      handoffs.push(input)
    })
    await botMentionTick.maybeTick(
      [
        JSON.stringify({
          at: Date.now(),
          from: 'captain',
          role: 'captain',
          channel: ROOM,
          text: '@warden nhận việc review: src/main/team-chat'
        })
      ],
      () => {}
    )
    expect(handoffs).toHaveLength(1)
    expect(handoffs[0]).toMatchObject({
      room: ROOM,
      botId: BOT_ID,
      botName: 'Warden',
      seatId: SEAT_ID
    })
  })

  it('captain tắt thật (transcript nguội quá 24h) → gate đóng, 0 handoff', async () => {
    seedRoom()
    seedSeat()
    seedBotDir()
    seedSessionKv()
    seedFreshTranscript()
    // Transcript mtime 25h trước — captain session nguội (utimesSync nhận Date).
    const { utimesSync } = await import('node:fs')
    const stale = new Date(Date.now() - 25 * 60 * 60_000)
    utimesSync(transcriptPath(), stale, stale)
    expect(await claimedForBotMention(ROOM)).toBe(false)
    let calls = 0
    const { setBotMentionHandoffEmit } = await import('./bot-mention-prod')
    setBotMentionHandoffEmit(() => {
      calls += 1
    })
    await botMentionTick.maybeTick(
      [
        JSON.stringify({
          at: Date.now(),
          from: 'captain',
          role: 'captain',
          channel: ROOM,
          text: '@warden việc cũ chưa xong'
        })
      ],
      () => {}
    )
    expect(calls).toBe(0)
  })
})
