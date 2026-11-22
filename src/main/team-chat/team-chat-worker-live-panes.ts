// livePanes seam tách khỏi team-chat-worker-runtime.ts (max-lines 300) —
// HOI-79: list fail ≠ "không có pane", xem comment trong createLivePanes.
import type { AutonomyCliRun } from './team-chat-worker-autonomy-shared'

export function createLivePanes(deps: { cliRun: AutonomyCliRun; log: (m: string) => void }) {
  const { cliRun, log } = deps
  let aliveCache: { at: number; panes: Set<string> } = { at: 0, panes: new Set() }
  const livePanes = async (): Promise<Set<string>> => {
    if (Date.now() - aliveCache.at < 20000) {
      return aliveCache.panes
    }
    try {
      const out = await cliRun(['terminal', 'list', '--json'])
      if (!out) {
        throw new Error('terminal list trả rỗng (CLI fail)')
      }
      const panes = new Set<string>()
      for (const t of JSON.parse(out).result.terminals) {
        panes.add(t.handle)
      }
      aliveCache = { at: Date.now(), panes }
    } catch (e: unknown) {
      // list fail ≠ "không có pane": giữ cache cũ (tối đa 20s stale) thay vì
      // cache set rỗng 20s — trước đây 1 lần list fail làm mọi adopt trong
      // 20s bị từ chối sai lý do "terminal đã đóng" (HOI-79).
      log(
        `[livePanes] terminal list fail — giữ cache cũ (${aliveCache.panes.size} pane): ${
          (e as { message?: string })?.message || e
        }`
      )
    }
    return aliveCache.panes
  }
  const invalidateAliveCache = () => {
    aliveCache = { at: 0, panes: new Set() }
  }
  return { livePanes, invalidateAliveCache }
}
