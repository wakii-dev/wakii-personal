// Acceptance tests Feature C SF-2 seam IPC handoff (host-side, 1
// writer) + SF-3 provenance (BotRunFields + turn-end reply) — design
// docs/superpowers/specs/2026-11-21-design-feature-c.md §2.4/§2.5 + §3.
// sendTurn là callback-prop seam (không mock module runtime bots); botMessageBody
// upstream có sẵn → pin composition qua toEqual(botMessageBody(...)).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { setTeamKv, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'
import { botMessageBody, type BotRunFields } from '../bots/bot-chat-session'
import { makeTestBot } from '../bots/bot.test-fixture'
import type { Bot } from '../../shared/bot-types'
import { appendBotRoomReply, createBotMentionHandoffHost } from './bot-mention-handoff-host'

const ROOM = 'orca'
const NONCE = Math.random().toString(36).slice(2, 8)
const SEAT_ID = `seat-${NONCE}-scout`
const BOT_ID = `bot-${NONCE}-scout`

type Row = { sender: string; role: string | null; room: string; payload: string }
type Msg = { from: string; role: string; text: string }

async function seedRooms(specs: { id: string }[]): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db: TeamDb) => {
    for (const s of specs) {
      teamDb.upsertRoom(db, { id: s.id, worktree: `/tmp/wt/${s.id}`, status: 'open' })
    }
  })
}

function seedSeat(room: string, botId: string): void {
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, `team.chat.botseat.${room}.${SEAT_ID}`, botId)
    return true
  }, null)
}

async function roomMessages(room: string): Promise<Msg[]> {
  const teamDb = await import('./lib/team-db.mjs')
  return teamDb.withTeamDbVal(
    (db: TeamDb) =>
      (
        db
          .prepare('SELECT sender, role, room, payload FROM messages WHERE room = ?')
          .all(room) as Row[]
      ).map((m) => {
        let text = ''
        try {
          text = String((JSON.parse(m.payload) as { text?: unknown }).text ?? '')
        } catch {
          text = m.payload
        }
        return { from: m.sender, role: String(m.role ?? ''), text }
      }),
    [] as Msg[]
  )
}

function handoffInput(overrides: Partial<Record<string, unknown>> = {}): {
  room: string
  seatId: string
  botId: string
  botName: string
  from: string
  text: string
  messageId: string
} {
  return {
    room: ROOM,
    seatId: SEAT_ID,
    botId: BOT_ID,
    botName: 'Scout',
    from: 'ceo',
    text: 'dò repo xong báo lại',
    messageId: `msg-${NONCE}`,
    ...overrides
  }
}

const chatBot: Bot = makeTestBot({
  id: BOT_ID,
  name: 'Scout',
  chatSessionId: `sess-${NONCE}`
})

function hostWith(bot: Bot | null, sent: { bot: Bot; body: unknown }[]) {
  return createBotMentionHandoffHost({
    getBot: (botId: string) => (bot && bot.id === botId ? bot : null),
    sendTurn: async (b: Bot, body: unknown) => {
      sent.push({ bot: b, body })
    }
  })
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('C SF-2 — hand-off host-side: mention đổi thành turn trong Chat bot', () => {
  it('handoff đọc kv seat map xác nhận ghế → gửi turn với provenance prefix + ACK system', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, BOT_ID)
    const sent: { bot: Bot; body: unknown }[] = []
    const host = hostWith(chatBot, sent)

    await host.handleBotMentionHandoff(handoffInput())

    expect(sent).toHaveLength(1)
    // Provenance đi đúng AutomationTriggeredBy upstream có sẵn (source/event/
    // actor/place) — design §2.4/§3 mapped lên type thật, không patch schema.
    const run: BotRunFields = {
      memorySource: 'team-chat-room',
      triggeredBy: {
        source: 'team-chat',
        event: 'team-chat-mention',
        actor: 'ceo',
        place: `#${ROOM}`
      }
    }
    expect(sent[0].bot).toEqual(chatBot)
    expect(sent[0].body).toEqual(botMessageBody(`[room #${ROOM} từ ceo] dò repo xong báo lại`, run))
    const msgs = await roomMessages(ROOM)
    expect(
      msgs.some(
        (m) => m.role === 'system' && m.text.includes('🤖 đã gọi Scout — trả lời trong room')
      )
    ).toBe(true)
  })

  it('bot chưa có Chat (chatSessionId null) → system note, KHÔNG tự tạo session', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, BOT_ID)
    const sent: { bot: Bot; body: unknown }[] = []
    const host = hostWith({ ...chatBot, chatSessionId: null }, sent)

    await host.handleBotMentionHandoff(handoffInput())

    expect(sent).toHaveLength(0)
    const msgs = await roomMessages(ROOM)
    expect(msgs.some((m) => m.role === 'system' && m.text.includes('chưa có Chat'))).toBe(true)
  })

  it('ghế đã gỡ (kv map miss) → no-op im: 0 sendTurn, 0 ACK', async () => {
    await seedRooms([{ id: ROOM }])
    const sent: { bot: Bot; body: unknown }[] = []
    const host = hostWith(chatBot, sent)

    await host.handleBotMentionHandoff(handoffInput())

    expect(sent).toHaveLength(0)
    expect(await roomMessages(ROOM)).toEqual([])
  })
})

describe('C SF-2/§2.5 — bot trả lời room: 1 tin tổng hợp role bot mỗi turn', () => {
  it('excerpt ≤2000 ký tự giữ nguyên, chip provenance dòng cuối', async () => {
    await seedRooms([{ id: ROOM }])
    const excerpt = 'x'.repeat(2000)
    await appendBotRoomReply({ room: ROOM, botName: 'Scout', excerpt })

    const msgs = await roomMessages(ROOM)
    const reply = msgs.find((m) => m.role === 'bot')
    expect(reply?.from).toBe('Scout')
    expect(reply?.text.startsWith(excerpt)).toBe(true)
    expect(reply?.text.endsWith('(từ #orca · chờ @Scout để gọi lại)')).toBe(true)
  })

  it('excerpt >2000 cắt đúng 2000 trước khi ghép chip', async () => {
    await seedRooms([{ id: ROOM }])
    await appendBotRoomReply({
      room: ROOM,
      botName: 'Scout',
      excerpt: 'y'.repeat(2500)
    })

    const msgs = await roomMessages(ROOM)
    const reply = msgs.find((m) => m.role === 'bot')
    const chip = '(từ #orca · chờ @Scout để gọi lại)'
    expect(reply?.text).toBe(`${'y'.repeat(2000)}\n${chip}`)
  })

  it('reply vào đúng room — room khác không dính tin', async () => {
    await seedRooms([{ id: ROOM }, { id: 'forge' }])
    await appendBotRoomReply({ room: ROOM, botName: 'Scout', excerpt: 'xong rồi' })

    expect((await roomMessages(ROOM)).some((m) => m.role === 'bot')).toBe(true)
    expect(await roomMessages('forge')).toEqual([])
  })
})

// Seat-heal SLICE B — hand-off tự hồi phục ghế trỏ uid bot đã chết (bot bị xoá
// rồi seed tái tạo trùng tên, uid mới) — task_eb6029dc1736. Tên bot tra từ bot.json
// ở Bots root (pattern đọc bot-mention-prod.ts botNamesIndex).
function seedSeatRaw(room: string, seatId: string, botId: string): void {
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, `team.chat.botseat.${room}.${seatId}`, botId)
    return true
  }, null)
}

function writeBotDir(botId: string, name: string): void {
  const dir = join(process.env.ORCA_APP_DATA ?? '', 'bots', botId)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'bot.json'), JSON.stringify({ id: botId, name }))
}

describe('Seat-heal SLICE B — hand-off tự hồi phục ghế trỏ uid chết', () => {
  it('ghế trỏ uid không tồn tại + bot cùng tên sống → sendTurn chạy với bot mới, ghế re-point, tin 🔁 kèm tên', async () => {
    await seedRooms([{ id: ROOM }])
    const deadUid = `bot-${NONCE}-dead`
    const newUid = `bot-${NONCE}-alive`
    seedSeatRaw(ROOM, SEAT_ID, deadUid)
    writeBotDir(newUid, 'Scout')
    const sent: { bot: Bot; body: unknown }[] = []
    const liveBot: Bot = { ...chatBot, id: newUid }
    const host = createBotMentionHandoffHost({
      getBot: (botId: string) => (botId === newUid ? liveBot : null),
      sendTurn: async (b: Bot, body: unknown) => {
        sent.push({ bot: b, body })
      }
    })

    await host.handleBotMentionHandoff(handoffInput({ botId: deadUid }))

    expect(sent).toHaveLength(1)
    expect(sent[0].bot).toEqual(liveBot)
    const { getBotSeatBotId } = await import('./bot-seat-map')
    expect(getBotSeatBotId(ROOM, SEAT_ID)).toBe(newUid)
    const msgs = await roomMessages(ROOM)
    expect(
      msgs.some((m) => m.role === 'system' && m.text.includes('🔁') && m.text.includes('Scout'))
    ).toBe(true)
  })

  it('ghế trỏ uid chết + KHÔNG bot nào cùng tên → tin ⚠️, 0 sendTurn, ghế giữ nguyên', async () => {
    await seedRooms([{ id: ROOM }])
    const deadUid = `bot-${NONCE}-vanished`
    seedSeatRaw(ROOM, SEAT_ID, deadUid)
    const sent: { bot: Bot; body: unknown }[] = []
    const host = createBotMentionHandoffHost({
      getBot: () => null,
      sendTurn: async (b: Bot, body: unknown) => {
        sent.push({ bot: b, body })
      }
    })

    await host.handleBotMentionHandoff(handoffInput({ botId: deadUid }))

    expect(sent).toHaveLength(0)
    const { getBotSeatBotId } = await import('./bot-seat-map')
    expect(getBotSeatBotId(ROOM, SEAT_ID)).toBe(deadUid)
    const msgs = await roomMessages(ROOM)
    expect(
      msgs.some((m) => m.role === 'system' && m.text.includes('⚠️') && m.text.includes('Scout'))
    ).toBe(true)
  })
})
