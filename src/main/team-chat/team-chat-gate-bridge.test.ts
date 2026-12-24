// Task 6 spec 2026-12-24 — seam test gate bridge: gateStatus đọc gates db thật
// (sqlite tmp — pattern team-chat-worker-test-env), gateResolve validate +
// seam-mock portalResolveGate (không test UI hành vi).
import './team-chat-worker-test-env'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type * as GateBridge from './team-chat-gate-bridge'

const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()

vi.mock('electron', () => ({
  ipcMain: {
    removeHandler: vi.fn((channel: string) => handlers.delete(channel)),
    handle: vi.fn((channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) =>
      handlers.set(channel, handler)
    )
  }
}))

type PortalResolve = (
  gateId: string,
  resolution: string
) => Promise<{ ok: boolean; wakeBotId?: string | null }>
const portalResolveGate = vi.hoisted(() =>
  vi.fn<PortalResolve>(async (_gateId, _resolution) => ({ ok: true, wakeBotId: 'bot-1' }))
)

vi.mock('./portal-session', () => ({ portalResolveGate }))

let mod: typeof GateBridge

beforeAll(async () => {
  mod = await import('./team-chat-gate-bridge')
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('teamChat:gateStatus — đọc gates db (sqlite tmp)', () => {
  it('gate pending trong db → {status:"pending"}; id lạ → {status:"unknown"}', async () => {
    const { withTeamDbVal } = await import('./lib/team-db.mjs')
    const { createPlanGate } = await import('./lib/team-db-gates.mjs')
    mod.registerTeamChatGateBridge()
    const gate = withTeamDbVal((db) => createPlanGate(db, { worktree: '/wt/gate-bridge' }), null)
    expect(gate).not.toBeNull()

    const handler = handlers.get('teamChat:gateStatus') as (e: unknown, id: string) => unknown
    expect(handler(undefined, (gate as { id: string }).id)).toEqual({ status: 'pending' })
    expect(handler(undefined, 'pg-khong-ton-tai')).toEqual({ status: 'unknown' })
  })

  it('gate đã approve → {status:"approved"} (card ẩn, không render nút)', async () => {
    const { withTeamDbVal } = await import('./lib/team-db.mjs')
    const { createPlanGate, approvePlanGate } = await import('./lib/team-db-gates.mjs')
    const gate = withTeamDbVal((db) => {
      const row = createPlanGate(db, { worktree: '/wt/gate-bridge-approved' })
      approvePlanGate(db, row.id)
      return row
    }, null)
    const handler = handlers.get('teamChat:gateStatus') as (e: unknown, id: string) => unknown
    expect(handler(undefined, (gate as { id: string }).id)).toEqual({ status: 'approved' })
  })
})

describe('teamChat:gateResolve — validate + relay portal', () => {
  it('resolution lạ → {ok:false}, không gọi portal', async () => {
    const handler = handlers.get('teamChat:gateResolve') as (
      e: unknown,
      id: string,
      resolution: string
    ) => Promise<{ ok: boolean }>
    await expect(handler(undefined, 'pg-1', 'Chấp nhận')).resolves.toEqual({ ok: false })
    await expect(handler(undefined, 'pg-1', '')).resolves.toEqual({ ok: false })
    expect(portalResolveGate).not.toHaveBeenCalled()
  })

  it('"Duyệt" → portalResolveGate(gateId, "Duyệt"), trả wakeBotId qua', async () => {
    const handler = handlers.get('teamChat:gateResolve') as (
      e: unknown,
      id: string,
      resolution: string
    ) => Promise<{ ok: boolean; wakeBotId?: string | null }>
    await expect(handler(undefined, 'pg-duyet', 'Duyệt')).resolves.toEqual({
      ok: true,
      wakeBotId: 'bot-1'
    })
    expect(portalResolveGate).toHaveBeenCalledWith('pg-duyet', 'Duyệt')
  })

  it('"Từ chối" → relay đúng tham số', async () => {
    const handler = handlers.get('teamChat:gateResolve') as (
      e: unknown,
      id: string,
      resolution: string
    ) => Promise<{ ok: boolean }>
    portalResolveGate.mockResolvedValueOnce({ ok: true, wakeBotId: null })
    await expect(handler(undefined, 'pg-tu-choi', 'Từ chối')).resolves.toEqual({
      ok: true,
      wakeBotId: null
    })
    expect(portalResolveGate).toHaveBeenCalledWith('pg-tu-choi', 'Từ chối')
  })
})
