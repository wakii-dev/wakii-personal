// HOI-64 — search section cho builtin tick (tick.ts sát trần max-lines 300 →
// tách khỏi tick.ts, pattern snooze/digest-section). HOI-59 SF-2b consumeSearchReq
// + filter tùy chọn sender/kind/since/until backward-compatible (field cũ không
// có = mọi giá trị). Panel viết searchReq; worker trả searchRes qua DB.
import { searchMessages } from './lib/team-db-search.mjs'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamChatStorageBridge } from './team-chat-protocol'
import { unwrapStoredValue } from './team-chat-worker-autonomy-shared'

type SearchFilters = { sender?: unknown; kind?: unknown; since?: unknown; until?: unknown }

type SearchRow = {
  id: number
  sender: string
  role: string | null
  kind: string | null
  text: string
  ts: number
}

export async function consumeSearchSection(
  bridge: TeamChatStorageBridge,
  state: { lastSearchResSig: string }
): Promise<void> {
  const req = unwrapStoredValue(await bridge.get('team.chat.searchReq'))
  if (!req || typeof req !== 'object') {
    return
  }
  const search = req as { sig?: unknown; channel?: unknown; query?: unknown } & SearchFilters
  if (typeof search.sig !== 'string' || search.sig === state.lastSearchResSig) {
    return
  }
  state.lastSearchResSig = search.sig
  let res: Record<string, unknown>
  try {
    const rows = withTeamDbVal(
      (db) =>
        searchMessages(db, String(search.channel || 'general'), String(search.query || ''), {
          sender: search.sender as string | undefined,
          kind: search.kind as string | undefined,
          since: search.since as number | undefined,
          until: search.until as number | undefined
        }),
      [] as SearchRow[]
    )
    res = { sig: search.sig, channel: search.channel, rows }
  } catch (error) {
    res = {
      sig: search.sig,
      channel: search.channel,
      error: (error as Error)?.message || String(error)
    }
  }
  await bridge.set('team.chat.searchRes', res).catch(() => {})
}
