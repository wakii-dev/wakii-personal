// GH#233 — fail-loud alerts + claim-silent counter + headless dispatch marker.
// Helpers thuần test bằng fake kv; wiring runCaptainBotHandoff test qua seam
// postRoom inject (vitest runner nhoed module 2 instance team-db — appendLine
// cross-instance rớt im, thấy 22/11 — dùng seam để test không phụ thuộc).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import type { TeamDbRow } from './team-chat-worker-autonomy-shared'
import { createCronSection } from './team-chat-worker-cron'
import {
  ALERT_TTL_MS,
  CLAIM_SILENT_TICKS,
  HEADLESS_DISPATCH_PREFIX,
  announceAlertOnce,
  bumpClaimSilentTicks,
  buildHeadlessDispatchId,
  resetClaimSilentTicks
} from './team-chat-worker-cron-alerts'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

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

const ROOM = 'orca'
const NOW = 1_800_000_000_000

describe('GH#233 — announceAlertOnce (dedupe TTL pattern shouldAnnounce)', () => {
  it('lần đầu true, lần 2 trong TTL false — đúng 1 tin', async () => {
    const kv = fakeKv()
    expect(await announceAlertOnce(kv, ROOM, 'headless-fallback', NOW)).toBe(true)
    expect(await announceAlertOnce(kv, ROOM, 'headless-fallback', NOW + 1000)).toBe(false)
  })

  it('hết TTL → true lại (alert kế hợp lệ)', async () => {
    const kv = fakeKv()
    expect(await announceAlertOnce(kv, ROOM, 'claim-silent', NOW)).toBe(true)
    expect(await announceAlertOnce(kv, ROOM, 'claim-silent', NOW + ALERT_TTL_MS - 1)).toBe(false)
    expect(await announceAlertOnce(kv, ROOM, 'claim-silent', NOW + ALERT_TTL_MS)).toBe(true)
  })

  it('mốc kv hỏng (không parse được) → coi hết hạn, alert lại', async () => {
    const kv = fakeKv()
    kv.store.set(`team.chat.autonomy.alert.${ROOM}.headless-fallback`, 'garbage')
    expect(await announceAlertOnce(kv, ROOM, 'headless-fallback', NOW)).toBe(true)
  })
})

describe('GH#233 — bumpClaimSilentTicks (claim-rate 0 qua tick liên tiếp)', () => {
  it('đếm 1→2→3; đủ CLAIM_SILENT_TICKS tại tick thứ 3', async () => {
    const kv = fakeKv()
    expect(await bumpClaimSilentTicks(kv, ROOM, NOW)).toBe(1)
    expect(await bumpClaimSilentTicks(kv, ROOM, NOW + 60_000)).toBe(2)
    expect(await bumpClaimSilentTicks(kv, ROOM, NOW + 120_000)).toBe(CLAIM_SILENT_TICKS)
  })

  it('reset về 0 → tick kế đếm lại từ 1', async () => {
    const kv = fakeKv()
    await bumpClaimSilentTicks(kv, ROOM, NOW)
    await bumpClaimSilentTicks(kv, ROOM, NOW)
    await resetClaimSilentTicks(kv, ROOM)
    expect(await bumpClaimSilentTicks(kv, ROOM, NOW)).toBe(1)
  })

  it('streak cũ quá window → không còn liên tiếp, đếm lại từ 1', async () => {
    const kv = fakeKv()
    await bumpClaimSilentTicks(kv, ROOM, NOW)
    await bumpClaimSilentTicks(kv, ROOM, NOW + 60_000)
    expect(await bumpClaimSilentTicks(kv, ROOM, NOW + ALERT_TTL_MS + 60_000)).toBe(1)
  })
})

describe('GH#233 — headless dispatch marker', () => {
  it('buildHeadlessDispatchId format headless:cron:<room>:<ticketId>:<at>', () => {
    expect(HEADLESS_DISPATCH_PREFIX).toBe('headless:cron:')
    expect(buildHeadlessDispatchId(ROOM, 101, 1_800_000_000_000)).toBe(
      'headless:cron:orca:101:1800000000000'
    )
  })
})

describe('GH#233 — runCaptainBotHandoff fail-loud wiring (seam postRoom)', () => {
  const ticket = {
    id: 101,
    identifier: 'HOI-101',
    status: 'queued',
    attempts: 0,
    updated_at: NOW
  } as TeamDbRow

  function section(kvStore: Map<string, string>, posted: string[]) {
    return createCronSection({
      log: () => {},
      execCli: async () => '',
      roomWorktreeOf: async () => '',
      cronKvClaimSync: () => false,
      cronKvGet: async (key: string) => kvStore.get(key) ?? null,
      cronKvSet: async (key: string, value: unknown) => {
        kvStore.set(key, String(value))
      },
      cronInFlightRead: async () => null,
      cronInFlightClear: async () => {},
      cronKvDel: async () => {},
      cronKvClaim: async () => true,
      postRoom: async (_room: string, text: string) => {
        posted.push(text)
      }
    } as unknown as Parameters<typeof createCronSection>[0])
  }

  it('fallback headless (không ghế bot): 2 lần gọi sinh đúng 1 tin ⚠️ (dedupe)', async () => {
    const kvStore = new Map<string, string>()
    const posted: string[] = []
    const sec = section(kvStore, posted)
    await sec.runCaptainBotHandoff(ROOM, ticket, 123)
    await sec.runCaptainBotHandoff(ROOM, ticket, 456)
    const fallbackAlerts = posted.filter((t) =>
      t.includes('không có ghế bot hợp lệ — fallback spawn headless')
    )
    expect(fallbackAlerts).toHaveLength(1)
    expect(fallbackAlerts[0]).toContain('HOI-101')
  })

  it('hand-off đã gửi mà ticket vẫn eligible: tick thứ 3 sinh đúng 1 tin ⚠️ claim-silent, tick 4 không lặp', async () => {
    // Cần botName non-null để vào nhánh hand-off (không rơi fallback): ghế raw
    // trỏ botId thật trong names index (GH#233 harden — raw dùng được).
    const { setBotSeat } = await import('./bot-seat-map')
    const { botNamesIndex } = await import('./bot-names-index')
    const botId = [...botNamesIndex().keys()][0]
    setBotSeat(ROOM, 'seat-1', botId)
    const kvStore = new Map<string, string>()
    const handoffKey = `team.chat.autonomy.handoff.${ROOM}.${ticket.id}:${ticket.status}`
    kvStore.set(handoffKey, '1')
    const posted: string[] = []
    const sec = section(kvStore, posted)
    await sec.runCaptainBotHandoff(ROOM, ticket, 1)
    await sec.runCaptainBotHandoff(ROOM, ticket, 2)
    expect(posted.filter((t) => t.includes('0 claim qua'))).toHaveLength(0)
    await sec.runCaptainBotHandoff(ROOM, ticket, 3)
    const silentAlerts = posted.filter((t) => t.includes('0 claim qua'))
    expect(silentAlerts).toHaveLength(1)
    expect(silentAlerts[0]).toContain('HOI-101')
    await sec.runCaptainBotHandoff(ROOM, ticket, 4)
    expect(posted.filter((t) => t.includes('0 claim qua'))).toHaveLength(1)
  })
})
