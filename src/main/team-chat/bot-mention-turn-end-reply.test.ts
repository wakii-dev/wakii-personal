// Acceptance tests Feature C — bridge turn-end bot → reply room (chặng cuối,
// design 2026-11-21-design-feature-c.md §2.5). Seam turn-end = watchBotTurnEnds
// upstream (bot-run-turn-watch): watch tạo TRƯỚC sendTurn, next(send) trả
// BotTurnEnd của đúng turn send đó. Watch là callback-prop seam (fake ở test).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { setTeamKv, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'
import type { BotTurnEnd, BotTurnWatch } from '../bots/bot-run-turn-watch'
import type { BotRunFields } from '../bots/bot-chat-session'
import { makeTestBot } from '../bots/bot.test-fixture'
import {
  appendBotRoomReply,
  createBotMentionHandoffHost,
  turnEndRoomReply
} from './bot-mention-handoff-host'

const ROOM = 'orca'
const OTHER_ROOM = 'forge'
const NONCE = Math.random().toString(36).slice(2, 8)
const SEAT_ID = `seat-${NONCE}-scout`
const BOT_ID = `bot-${NONCE}-scout`
const CHIP = '(từ #orca · chờ @Scout để gọi lại)'
const SUCCESS_END: BotTurnEnd = { outcome: 'success', message: 'Xong rồi' }
const SEND = { sessionId: `sess-${NONCE}`, clientMessageId: `c1-${NONCE}`, fingerprint: 'fp1' }

type Row = { sender: string; role: string | null; payload: string }

const chatBot = makeTestBot({ id: BOT_ID, name: 'Scout', chatSessionId: `sess-${NONCE}` })

async function seed(): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  for (const id of [ROOM, OTHER_ROOM]) {
    teamDb.withTeamDb((db: TeamDb) => {
      teamDb.upsertRoom(db, { id, worktree: `/tmp/wt/${id}`, status: 'open' })
    })
  }
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, `team.chat.botseat.${ROOM}.${SEAT_ID}`, BOT_ID)
    return true
  }, null)
}

async function systemMessages(room: string): Promise<string[]> {
  const teamDb = await import('./lib/team-db.mjs')
  return teamDb.withTeamDbVal(
    (db: TeamDb) =>
      (
        db
          .prepare('SELECT payload FROM messages WHERE room = ? AND role = ?')
          .all(room, 'system') as Row[]
      ).map((row) => String((JSON.parse(row.payload) as { text?: unknown }).text ?? '')),
    [] as string[]
  )
}

function handoffInput() {
  return {
    room: ROOM,
    seatId: SEAT_ID,
    botId: BOT_ID,
    botName: 'Scout',
    from: 'ceo',
    text: 'dò repo xong báo lại',
    messageId: `msg-${NONCE}`
  }
}

async function botMessages(room: string): Promise<string[]> {
  const teamDb = await import('./lib/team-db.mjs')
  return teamDb.withTeamDbVal(
    (db: TeamDb) =>
      (
        db
          .prepare('SELECT payload FROM messages WHERE room = ? AND role = ?')
          .all(room, 'bot') as Row[]
      ).map((row) => String((JSON.parse(row.payload) as { text?: unknown }).text ?? '')),
    [] as string[]
  )
}

function fakeWatch(ended: BotTurnEnd) {
  const next = vi.fn(async () => ended)
  const dispose = vi.fn()
  const watch: BotTurnWatch = { next, dispose }
  return { watch, next, dispose }
}

type RunOpts = {
  ended?: BotTurnEnd
  send?: typeof SEND | void
  wired?: boolean
}

type Harness = {
  run: (opts?: RunOpts) => Promise<ReturnType<typeof fakeWatch>>
}

/** Host có seat map hit; `wired: false` = deps chưa có watchTurnEnds (host cũ). */
function harness(): Harness {
  return {
    run: async (opts: RunOpts = {}) => {
      const { ended = SUCCESS_END, wired = true } = opts
      // `void 0` là giá trị hợp lệ (sendTurn trả void) — không để default destructure nuốt.
      const send = Object.hasOwn(opts, 'send') ? opts.send : SEND
      const fake = fakeWatch(ended)
      const host = createBotMentionHandoffHost({
        getBot: (botId) => (botId === BOT_ID ? chatBot : null),
        sendTurn: async () => send,
        ...(wired ? { watchTurnEnds: () => fake.watch } : {})
      })
      await host.handleBotMentionHandoff({
        room: ROOM,
        seatId: SEAT_ID,
        botId: BOT_ID,
        botName: 'Scout',
        from: 'ceo',
        text: 'dò repo xong báo lại',
        messageId: `msg-${NONCE}`
      })
      return fake
    }
  }
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('C — bridge turn-end bot → reply room', () => {
  it('turn-end success + provenance room → tin role bot vào đúng room, excerpt = reply', async () => {
    await seed()
    const fake = await harness().run()

    expect(fake.next).toHaveBeenCalledWith(SEND)
    expect(await botMessages(ROOM)).toEqual([`Xong rồi\n${CHIP}`])
  })

  it('reply chỉ vào room của mention — room khác 0 tin bot', async () => {
    await seed()
    await harness().run()

    expect(await botMessages(OTHER_ROOM)).toEqual([])
  })

  it('ACK system vẫn vào room trước khi chờ turn-end (hand-off cũ giữ nguyên)', async () => {
    await seed()
    let ackedBeforeTurnEnds = false
    const host = createBotMentionHandoffHost({
      getBot: (botId) => (botId === BOT_ID ? chatBot : null),
      sendTurn: async () => SEND,
      watchTurnEnds: () => ({
        next: async () => {
          ackedBeforeTurnEnds = (await systemMessages(ROOM)).some((text) =>
            text.includes('đã gọi Scout')
          )
          return SUCCESS_END
        },
        dispose: () => {}
      })
    })

    await host.handleBotMentionHandoff(handoffInput())

    expect(ackedBeforeTurnEnds).toBe(true)
  })

  it('watch tạo TRƯỚC sendTurn (contract upstream: bắt turn kết thúc trước khi biết session)', async () => {
    await seed()
    const order: string[] = []
    const fake = fakeWatch(SUCCESS_END)
    const host = createBotMentionHandoffHost({
      getBot: (botId) => (botId === BOT_ID ? chatBot : null),
      watchTurnEnds: () => {
        order.push('watch')
        return fake.watch
      },
      sendTurn: async () => {
        order.push('send')
        return SEND
      }
    })

    await host.handleBotMentionHandoff(handoffInput())

    expect(order).toEqual(['watch', 'send'])
  })

  it('turn failure → tin bot lý do ngắn (room không treo sau ACK)', async () => {
    await seed()
    await harness().run({
      ended: { outcome: 'failure', message: '', error: 'agent dừng giữa chừng' }
    })

    const replies = await botMessages(ROOM)
    expect(replies).toHaveLength(1)
    expect(replies[0]).toContain('failure')
    expect(replies[0]).toContain('agent dừng giữa chừng')
  })

  it.each(['removed', 'edited', 'shared', 'unattributed', 'unread'] as const)(
    'turn-end không đọc được (%s) → KHÔNG post (không lấy reply turn khác)',
    async (reason) => {
      await seed()
      await harness().run({ ended: { unavailable: reason } })

      expect(await botMessages(ROOM)).toEqual([])
    }
  )

  it('sendTurn không trả send (void) → dispose watch, 0 tin bot', async () => {
    await seed()
    const fake = await harness().run({ send: void 0 })

    expect(fake.dispose).toHaveBeenCalled()
    expect(fake.next).not.toHaveBeenCalled()
    expect(await botMessages(ROOM)).toEqual([])
  })

  it('watch chưa wire (deps thiếu) → hand-off như cũ: ACK có, 0 tin bot', async () => {
    await seed()
    await harness().run({ wired: false })

    expect(await botMessages(ROOM)).toEqual([])
    expect((await systemMessages(ROOM)).some((text) => text.includes('đã gọi Scout'))).toBe(true)
  })

  it('watch.next ném lỗi → bắt + log, không ném ra host', async () => {
    await seed()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const host = createBotMentionHandoffHost({
      getBot: (botId) => (botId === BOT_ID ? chatBot : null),
      sendTurn: async () => SEND,
      watchTurnEnds: () => ({
        next: async () => {
          throw new Error('host chết')
        },
        dispose: () => {}
      })
    })

    await expect(host.handleBotMentionHandoff(handoffInput())).resolves.toBeUndefined()

    expect(await botMessages(ROOM)).toEqual([])
    expect(log.mock.calls.some((call) => String(call[0]).includes('turn-end'))).toBe(true)
    log.mockRestore()
  })

  it('sendTurn ném → dispose watch + ném ra caller', async () => {
    await seed()
    const fake = fakeWatch(SUCCESS_END)
    const host = createBotMentionHandoffHost({
      getBot: (botId) => (botId === BOT_ID ? chatBot : null),
      watchTurnEnds: () => fake.watch,
      sendTurn: async () => {
        throw new Error('send nổ')
      }
    })

    await expect(host.handleBotMentionHandoff(handoffInput())).rejects.toThrow('send nổ')

    expect(fake.dispose).toHaveBeenCalled()
    expect(fake.next).not.toHaveBeenCalled()
  })
})

describe('turnEndRoomReply — chỉ turn mang provenance room mới về room', () => {
  const run: BotRunFields = {
    memorySource: 'team-chat-room',
    triggeredBy: {
      source: 'team-chat',
      event: 'team-chat-mention',
      actor: 'ceo',
      place: `#${ROOM}`
    }
  }

  it('success + provenance room → excerpt = reply trim', () => {
    expect(turnEndRoomReply(ROOM, run, { outcome: 'success', message: '  xong rồi\n' })).toBe(
      'xong rồi'
    )
  })

  it('memorySource khác (turn ngoài room) → null', () => {
    expect(
      turnEndRoomReply(
        ROOM,
        { memorySource: 'Slack #orca' },
        { outcome: 'success', message: 'xong' }
      )
    ).toBeNull()
  })

  it('thiếu triggeredBy.place → null', () => {
    expect(
      turnEndRoomReply(
        ROOM,
        { memorySource: 'team-chat-room' },
        { outcome: 'success', message: 'xong' }
      )
    ).toBeNull()
  })

  it('place khác room → null', () => {
    expect(turnEndRoomReply(OTHER_ROOM, run, { outcome: 'success', message: 'xong' })).toBeNull()
  })

  it('không có run fields → null', () => {
    expect(turnEndRoomReply(ROOM, undefined, { outcome: 'success', message: 'xong' })).toBeNull()
  })

  it('success nhưng message rỗng (quiet result) → null: không post tin rỗng', () => {
    expect(turnEndRoomReply(ROOM, run, { outcome: 'success', message: '  \n ' })).toBeNull()
  })

  it('failure → lý do = outcome + error line', () => {
    expect(
      turnEndRoomReply(ROOM, run, { outcome: 'failure', message: '', error: 'agent dừng' })
    ).toBe('⚠ turn kết thúc failure — agent dừng')
  })

  it.each(['removed', 'edited', 'shared', 'unattributed', 'unread'] as const)(
    'unavailable %s → null',
    (reason) => {
      expect(turnEndRoomReply(ROOM, run, { unavailable: reason })).toBeNull()
    }
  )
})

describe('appendBotRoomReply — contract tin reply (giữ nguyên)', () => {
  it('role bot + from = tên bot + chip dòng cuối', async () => {
    await seed()
    appendBotRoomReply({ room: ROOM, botName: 'Scout', excerpt: 'xong rồi' })

    const teamDb = await import('./lib/team-db.mjs')
    const rows = await teamDb.withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare('SELECT sender, payload FROM messages WHERE room = ? AND role = ?')
            .all(ROOM, 'bot') as Row[]
        ).map((row) => [
          row.sender,
          String((JSON.parse(row.payload) as { text?: unknown }).text ?? '')
        ]),
      [] as string[][]
    )
    expect(rows).toEqual([['Scout', `xong rồi\n${CHIP}`]])
  })
})
