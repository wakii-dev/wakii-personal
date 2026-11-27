// Bug 18/11 — room bật Autonomy trên panel nhưng cron tick bỏ qua: room từng
// disband đặt marker sleep kv `team.chat.autonomy.cron.respawn`/`cron.sleep`
// (HOI-57 seam 2,_kv prod orca: respawn 1794984920000 < sleep 1794984920209 →
// cronTick trả 'sleep' im lặng, không decideTick). Save settings flip
// enabled false→true là hành động owner — phải bump respawn để cron thức
// (bumpAt > sleepAt → cronTick tự clearSleep + force tick). DB tạm THẬT.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { setBuiltinAutonomySettings } from './builtin-autonomy-settings'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

async function readRespawnAt(room: string): Promise<number> {
  const teamDb = (await import('./lib/team-db-tickets.mjs')) as {
    readCronRespawnAt: (db: unknown, room: string) => number
  }
  const teamDbMain = (await import('./lib/team-db.mjs')) as {
    withTeamDbVal: (fn: (db: unknown) => unknown, fallback: unknown) => unknown
  }
  return teamDbMain.withTeamDbVal((db: unknown) => teamDb.readCronRespawnAt(db, room), 0) as number
}

describe('setBuiltinAutonomySettings flip enabled → bump respawn (thức cron)', () => {
  it('enable false→true → kv cron.respawn.<room> được bump (cron thoát sleep)', async () => {
    const room = 'orca-wake-enable'
    const before = await readRespawnAt(room)
    expect(before).toBe(0)

    setBuiltinAutonomySettings(room, {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'p1', stateIds: ['Todo'] }
    })
    const after = await readRespawnAt(room)
    expect(after).toBeGreaterThan(0)
    expect(after).toBeGreaterThanOrEqual(Date.now() - 60_000)
  })

  it('save không flip (vẫn enabled:false → false) → KHÔNG bump respawn', async () => {
    const room = 'orca-wake-noflip'
    setBuiltinAutonomySettings(room, { enabled: false })
    expect(await readRespawnAt(room)).toBe(0)
    // save lại vẫn tắt — respawn giữ nguyên
    setBuiltinAutonomySettings(room, { maxConcurrent: 4 })
    expect(await readRespawnAt(room)).toBe(0)
  })
})
