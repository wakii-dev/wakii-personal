// Bug 18/11 — uncheck Autonomy trên panel không persist: contract hành vi của
// store builtin trên DB tạm THẬT (không mock kv). Panel toggle → save patch
// {enabled:false} → kv teamChat.builtin.autonomy.<room> phải ghi enabled=false,
// không phải chỉ merged in-memory. Bootstrap env là FIRST static import (xem
// team-chat-worker-test-env.ts — ORCA_APP_DATA phải sẵn trước module eval).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import {
  BUILTIN_AUTONOMY_KEY_PREFIX,
  builtinAutonomyKey,
  getBuiltinAutonomySettings,
  hasBuiltinAutonomySettings,
  setBuiltinAutonomySettings
} from './builtin-autonomy-settings'

type KvRow = { enabled?: unknown } | null

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

async function readRawKv(room: string): Promise<KvRow> {
  const teamDb = (await import('./lib/team-db.mjs')) as {
    getTeamKv: (db: unknown, key: string) => unknown
    withTeamDbVal: (fn: (db: unknown) => unknown, fallback: unknown) => unknown
  }
  return withTeamDbValNull(teamDb, builtinAutonomyKey(room))
}

function withTeamDbValNull(
  teamDb: {
    getTeamKv: (db: unknown, key: string) => unknown
    withTeamDbVal: (fn: (db: unknown) => unknown, fallback: unknown) => unknown
  },
  key: string
): KvRow {
  return (teamDb.withTeamDbVal((db: unknown) => teamDb.getTeamKv(db, key), null) as KvRow) ?? null
}

describe('builtin autonomy settings persist (uncheck → kv)', () => {
  it('set {enabled:true} rồi uncheck {enabled:false} → kv ghi enabled=false', async () => {
    const room = 'orca-persist'
    setBuiltinAutonomySettings(room, {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'p1', stateIds: ['Todo'] }
    })
    expect(getBuiltinAutonomySettings(room).enabled).toBe(true)

    // Hành vi uncheck trên panel: save patch chỉ mang enabled:false —
    // phần còn lại giữ từ prev, kv phải phản ánh enabled=false.
    const saved = setBuiltinAutonomySettings(room, { enabled: false })
    expect(saved.enabled).toBe(false)
    expect(getBuiltinAutonomySettings(room).enabled).toBe(false)
    expect(hasBuiltinAutonomySettings(room)).toBe(true)

    // Sự thật nằm trong kv row — không phải chỉ giá trị trả về in-memory.
    const raw = await readRawKv(room)
    expect(raw).toBeTruthy()
    expect(raw?.enabled).toBe(false)
    expect(builtinAutonomyKey(room)).toBe(BUILTIN_AUTONOMY_KEY_PREFIX + room)
  })

  it('patch {enabled:false} giữ nguyên taskSource + lastSeenIssueAt từ prev', () => {
    const room = 'orca-persist-merge'
    setBuiltinAutonomySettings(room, {
      enabled: true,
      taskSource: { kind: 'linear', projectId: 'proj-9', stateIds: ['Todo', 'In Progress'] },
      lastSeenIssueAt: '2026-11-15T13:21:38.272Z'
    })
    const saved = setBuiltinAutonomySettings(room, { enabled: false })
    expect(saved.enabled).toBe(false)
    expect(saved.taskSource.projectId).toBe('proj-9')
    expect(saved.taskSource.stateIds).toEqual(['Todo', 'In Progress'])
    expect(saved.lastSeenIssueAt).toBe('2026-11-15T13:21:38.272Z')
    expect(getBuiltinAutonomySettings(room).enabled).toBe(false)
  })
})
