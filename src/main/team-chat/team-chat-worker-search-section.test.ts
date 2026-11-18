// HOI-64 — wiring test consumeSearchSection: searchReq có filter (sender) →
// searchRes chỉ chứa tin khớp; không filter → như cũ. DB tạm THẬT (pattern
// team-chat-worker-digest-section.test.ts).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { consumeSearchSection } from './team-chat-worker-search-section'
import type { TeamChatStorageBridge } from './team-chat-protocol'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

function fakeBridge(seed: Record<string, unknown> = {}): FakeBridge & TeamChatStorageBridge {
  const store = new Map<string, unknown>(Object.entries(seed))
  const bridge = {
    store,
    get: async (key: string) => (store.has(key) ? { value: store.get(key) } : { value: null }),
    set: async (key: string, value: unknown) => {
      store.set(key, value)
    },
    deleteKey: async (key: string) => {
      store.delete(key)
    },
    keys: async () => [...store.keys()],
    onTailChanged: () => {}
  }
  return bridge
}
type FakeBridge = { store: Map<string, unknown> }

type TeamDbModule = {
  withTeamDb: (fn: (db: never) => void) => void
  upsertRoom: (db: never, r: Record<string, unknown>) => unknown
  insertMessage: (db: never, m: Record<string, unknown>) => unknown
}
const teamDb = (await import('./lib/team-db.mjs')) as unknown as TeamDbModule

teamDb.withTeamDb((db) => {
  teamDb.upsertRoom(db, { id: 'w64', worktree: '/tmp/wt-w64', status: 'open' })
  teamDb.insertMessage(db, {
    room: 'w64',
    from: 'system',
    role: 'system',
    kind: 'system',
    text: 'x poll done',
    at: Date.now() - 3_600_000
  })
  teamDb.insertMessage(db, {
    room: 'w64',
    from: 'weaver',
    role: 'worker',
    kind: 'text',
    text: 'x tin weaver',
    at: Date.now() - 3_600_000
  })
})

function resRows(store: Map<string, unknown>): { sender: string }[] {
  const res = store.get('team.chat.searchRes') as { rows?: { sender: string }[] } | undefined
  return res?.rows ?? []
}

describe('consumeSearchSection filters (HOI-64)', () => {
  it('searchReq sender=system → searchRes chỉ tin system', async () => {
    const bridge = fakeBridge({
      'team.chat.searchReq': {
        value: { sig: 's1', channel: 'w64', query: 'x', sender: 'system' }
      }
    })
    await consumeSearchSection(bridge, { lastSearchResSig: '' })
    const rows = resRows(bridge.store)
    expect(rows.length).toBe(1)
    expect(rows[0]!.sender).toBe('system')
  })

  it('searchReq không filter → cả 2 tin (backward)', async () => {
    const bridge = fakeBridge({
      'team.chat.searchReq': { value: { sig: 's2', channel: 'w64', query: 'x' } }
    })
    await consumeSearchSection(bridge, { lastSearchResSig: '' })
    expect(resRows(bridge.store).length).toBe(2)
  })

  it('sig đã xử lý → skip (không re-run)', async () => {
    const bridge = fakeBridge({
      'team.chat.searchReq': { value: { sig: 's3', channel: 'w64', query: 'x' } }
    })
    const state = { lastSearchResSig: 's3' }
    await consumeSearchSection(bridge, state)
    expect(bridge.store.has('team.chat.searchRes')).toBe(false)
  })
})
