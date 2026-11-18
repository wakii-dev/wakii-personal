// HOI-68 — @all broadcast + bảng ACK tổng hợp (builtin router).
// Tin owner `@all <text>` trong room R → copy 📣 vào mọi room open (forward
// pane captain sống) + 1 tin bảng 📋 @all ACK trong R per-room status.
// Pattern: router describe trong team-chat-worker-tick.test.ts — tmp DB thật
// qua test-env bootstrap, routeOwnerMessages gọi trực tiếp với tail thủ công.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { rmSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tmpBase = mkdtempSync(join(tmpdir(), 'team-chat-broadcast-'))

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
  rmSync(tmpBase, { recursive: true, force: true })
})

type Row = { sender: string; role: string | null; room: string; payload: string }
type Msg = { from: string; role?: string; channel?: string; text: string }

async function seedRooms(specs: { id: string; status: string }[]): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db) => {
    for (const s of specs) {
      teamDb.upsertRoom(db, { id: s.id, worktree: `/tmp/wt/${s.id}`, status: s.status })
    }
  })
}

async function roomMessages(room: string): Promise<Msg[]> {
  const teamDb = await import('./lib/team-db.mjs')
  return teamDb.withTeamDbVal(
    (db) =>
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
        return { from: m.sender, role: m.role ?? undefined, channel: m.room, text }
      }),
    [] as Msg[]
  )
}

function ownerLine(at: number, channel: string, text: string, from = 'owner'): string {
  return JSON.stringify({ at, from, role: 'owner', channel, text })
}

describe('HOI-68 @all broadcast — tin owner lan mọi room open + bảng ACK tổng hợp', () => {
  it('owner @all → copy 📣 vào room open khác, closed bỏ qua, origin nhận bảng 📋 ACK', async () => {
    const router = await import('./team-chat-worker-router')
    await seedRooms([
      { id: 'alpha', status: 'open' },
      { id: 'beta', status: 'open' },
      { id: 'gamma', status: 'open' },
      { id: 'delta', status: 'closed' }
    ])
    router.setRouterCliRunner(async () => JSON.stringify({ result: { terminals: [] } }))
    const at = Date.now() - 5000
    const state = { captainSeenAt: at - 1000 }
    await router.routeOwnerMessages([ownerLine(at, 'alpha', '@all pause mọi lane 5 phút')], state)
    expect(state.captainSeenAt).toBe(at)
    for (const room of ['beta', 'gamma']) {
      const msgs = await roomMessages(room)
      expect(
        msgs.some(
          (m) =>
            m.from === 'captain' && m.text.includes('[CEO @all từ #alpha] owner: pause mọi lane')
        ),
        `room ${room} thiếu tin broadcast 📣`
      ).toBe(true)
    }
    // room closed: không broadcast
    expect((await roomMessages('delta')).some((m) => m.text.includes('@all từ #alpha'))).toBe(false)
    // origin: bảng ACK tổng hợp, KHÔNG copy 📣 trùng với tin gốc
    const origin = await roomMessages('alpha')
    expect(origin.some((m) => m.text.includes('[CEO @all từ #alpha] owner:'))).toBe(false)
    const table = origin.find((m) => m.from === 'captain' && m.text.includes('📋 @all ACK'))
    expect(table, 'origin thiếu bảng 📋 @all ACK').toBeTruthy()
    expect(table?.text).toContain('#beta')
    expect(table?.text).toContain('#gamma')
    // không có pane sống → feed-only
    expect(table?.text).toContain('#beta ⚠')
  })

  it('captain pane sống → forward terminal send + bảng ghi ✅', async () => {
    const teamDb = await import('./lib/team-db.mjs')
    const router = await import('./team-chat-worker-router')
    await seedRooms([
      { id: 'src1', status: 'open' },
      { id: 'live1', status: 'open' }
    ])
    teamDb.withTeamDb((db) => {
      teamDb.upsertWorker(db, { pane: 'cap-live1', name: 'captain', room: 'live1', worktree: '/w' })
    })
    const sent: string[][] = []
    router.setRouterCliRunner(async (args) => {
      sent.push(args)
      return JSON.stringify({ result: { terminals: [{ handle: 'cap-live1' }] } })
    })
    const at = Date.now() - 5000
    await router.routeOwnerMessages([ownerLine(at, 'src1', '@all they live')], {
      captainSeenAt: at - 1000
    })
    const fwd = sent.find((a) => a[0] === 'terminal' && a[1] === 'send')
    expect(fwd, 'thiếu forward terminal send').toBeTruthy()
    expect(fwd?.join(' ')).toContain('live1')
    const table = (await roomMessages('src1')).find((m) => m.text.includes('📋 @all ACK'))
    expect(table?.text).toContain('#live1 ✅')
  })

  it('non-owner @all không broadcast; @all không body chỉ advance seen; tick kế không broadcast kép', async () => {
    const router = await import('./team-chat-worker-router')
    await seedRooms([
      { id: 'src2', status: 'open' },
      { id: 'dst2', status: 'open' }
    ])
    router.setRouterCliRunner(async () => JSON.stringify({ result: { terminals: [] } }))
    const at = Date.now() - 5000
    // role worker: KHÔNG được broadcast — kể cả khi text lỡ chứa @captain
    await router.routeOwnerMessages(
      [
        JSON.stringify({
          at,
          from: 'weaver',
          role: 'worker',
          channel: 'src2',
          text: '@captain @all fake'
        })
      ],
      { captainSeenAt: at - 1000 }
    )
    expect((await roomMessages('dst2')).some((m) => m.text.includes('[CEO @all từ #src2]'))).toBe(
      false
    )
    expect((await roomMessages('src2')).some((m) => m.text.includes('📋 @all ACK'))).toBe(false)
    // @all không body: advance seen, không bảng
    const state = { captainSeenAt: at - 1000 }
    await router.routeOwnerMessages([ownerLine(at + 10, 'src2', '@all')], state)
    expect(state.captainSeenAt).toBe(at + 10)
    expect((await roomMessages('src2')).some((m) => m.text.includes('📋 @all ACK'))).toBe(false)
    // tick kế cùng state: tin đã route (≤ seenAt) → không broadcast kép
    await router.routeOwnerMessages([ownerLine(at + 20, 'src2', '@all lan lan')], {
      captainSeenAt: at + 10
    })
    const dst2 = (await roomMessages('dst2')).filter((m) =>
      m.text.includes('[CEO @all từ #src2] owner: lan lan')
    )
    expect(dst2.length).toBe(1)
  })
})
