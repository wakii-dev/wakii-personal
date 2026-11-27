// Acceptance tests RED cho Feature C SF-4 phone approval trong room (adapter
// mirror, cloud authoritative) — design
// docs/superpowers/specs/2026-11-21-design-feature-c.md §4.3 + §5.
// Module impl chưa tồn tại → RED "Cannot find module './room-access-request-adapter'"
// là RED ĐÚNG. Intentionally RED until SF-4 lands — file trong
// PENDING_FEATURE_C_SF_TESTS.
// postCard/decide là callback-prop seam (không mock module); dedupe kv thật qua
// team-chat.db (tmp ORCA_APP_DATA). Cloud decide FAKE trả result — contract:
// room KHÔNG giữ state quyết, chỉ mirror + gọi (design §5 trade-off 7).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { getTeamKv, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'
import {
  accessRequestDedupeKey,
  decideRoomAccessRequest,
  maybePostRoomAccessCard
} from './room-access-request-adapter'

const ROOM = 'orca'
const BOT_ID = 'bot-scout-1'

type Row = { sender: string; role: string | null; payload: string }

function readKv(key: string): unknown {
  return withTeamDbVal((db: TeamDb) => getTeamKv(db, key), null)
}

async function seedRooms(specs: { id: string }[]): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db: TeamDb) => {
    for (const s of specs) {
      teamDb.upsertRoom(db, { id: s.id, worktree: `/tmp/wt/${s.id}`, status: 'open' })
    }
  })
}

async function roomSystemTexts(room: string): Promise<string[]> {
  const teamDb = await import('./lib/team-db.mjs')
  return teamDb.withTeamDbVal(
    (db: TeamDb) =>
      (db.prepare('SELECT sender, role, payload FROM messages WHERE room = ?').all(room) as Row[])
        .filter((m) => m.role === 'system')
        .map((m) => {
          try {
            return String((JSON.parse(m.payload) as { text?: unknown }).text ?? '')
          } catch {
            return m.payload
          }
        }),
    [] as string[]
  )
}

function request(overrides: Partial<Record<string, unknown>> = {}): {
  requestId: string
  botId: string
  source: string
  workspaceName: string
} {
  return {
    requestId: 'req-1',
    botId: BOT_ID,
    source: 'slack',
    workspaceName: 'Wakii HQ',
    ...overrides
  }
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('C SF-4/§5 — access request thành card trong room bot đang ghế', () => {
  it('bot có ghế room open → card [ACCESS-REQUEST] post đúng room, dedupe kv set', async () => {
    await seedRooms([{ id: ROOM }])
    const posted: { room: string; text: string }[] = []
    await maybePostRoomAccessCard(request(), {
      roomsForBot: (botId: string) => (botId === BOT_ID ? [ROOM] : []),
      postCard: (room: string, text: string) => {
        posted.push({ room, text })
      }
    })

    expect(posted).toHaveLength(1)
    expect(posted[0].room).toBe(ROOM)
    expect(posted[0].text).toContain('[ACCESS-REQUEST]')
    expect(posted[0].text).toContain('req-1')
    expect(posted[0].text).toContain(BOT_ID)
    expect(readKv(accessRequestDedupeKey('req-1'))).not.toBeNull()
  })

  it('poll 2 lần cùng requestId → chỉ 1 card (dedupe kv INSERT OR IGNORE)', async () => {
    await seedRooms([{ id: ROOM }])
    const posted: { room: string; text: string }[] = []
    const deps = {
      roomsForBot: () => [ROOM],
      postCard: (room: string, text: string) => {
        posted.push({ room, text })
      }
    }
    await maybePostRoomAccessCard(request(), deps)
    await maybePostRoomAccessCard(request(), deps)
    expect(posted).toHaveLength(1)
  })

  it('bot không ghế room nào → 0 card, dedupe kv chưa set (room mở sau vẫn nhận được)', async () => {
    await seedRooms([{ id: ROOM }])
    let posts = 0
    await maybePostRoomAccessCard(request({ botId: 'bot-khong-ghế' }), {
      roomsForBot: () => [],
      postCard: () => {
        posts += 1
      }
    })
    expect(posts).toBe(0)
    expect(readKv(accessRequestDedupeKey('req-1'))).toBeNull()
  })
})

describe('C SF-4/§4.3 — quyết access qua room: mirror, cloud authoritative', () => {
  it('quyết duyệt ok → system ✅ kèm người quyết + room', async () => {
    await seedRooms([{ id: ROOM }])
    const decided: { requestId: string; decision: string }[] = []
    await decideRoomAccessRequest(
      { requestId: 'req-1', roomId: ROOM, decision: 'grant', decidedBy: 'ceo' },
      {
        decide: async (requestId: string, decision: 'grant' | 'deny') => {
          decided.push({ requestId, decision })
          return { ok: true }
        }
      }
    )
    expect(decided).toEqual([{ requestId: 'req-1', decision: 'grant' }])
    const texts = await roomSystemTexts(ROOM)
    expect(texts.some((t) => t.includes('✅') && t.includes('ceo') && t.includes('đã duyệt'))).toBe(
      true
    )
  })

  it('quyết từ chối ok → system ❌ từ chối', async () => {
    await seedRooms([{ id: ROOM }])
    await decideRoomAccessRequest(
      { requestId: 'req-2', roomId: ROOM, decision: 'deny', decidedBy: 'ceo' },
      { decide: async () => ({ ok: true }) }
    )
    const texts = await roomSystemTexts(ROOM)
    expect(texts.some((t) => t.includes('❌') && t.includes('đã từ chối'))).toBe(true)
  })

  it('cloud báo hết hạn (notWaiting) → system hết hạn/đã quyết nơi khác, không crash', async () => {
    await seedRooms([{ id: ROOM }])
    await decideRoomAccessRequest(
      { requestId: 'req-3', roomId: ROOM, decision: 'grant', decidedBy: 'ceo' },
      { decide: async () => ({ ok: false, error: 'expired' }) }
    )
    const texts = await roomSystemTexts(ROOM)
    expect(texts.some((t) => t.includes('hết hạn') || t.includes('đã quyết nơi khác'))).toBe(true)
  })

  it('dev instance signedOut → lỗi signedOut hiện đúng, không crash', async () => {
    await seedRooms([{ id: ROOM }])
    await decideRoomAccessRequest(
      { requestId: 'req-4', roomId: ROOM, decision: 'grant', decidedBy: 'ceo' },
      { decide: async () => ({ ok: false, error: 'signedOut' }) }
    )
    const texts = await roomSystemTexts(ROOM)
    expect(texts.some((t) => t.includes('signedOut'))).toBe(true)
  })
})
