// Recipe Run = Item pilot (item 31): auto-create a BotItem per recipe run, keep its status
// in sync with the run's lifecycle via the same poller seam as recipe-run-chat-cards.
// NO separate poll loop; NO new engine seam; reuses readRecipeRunCardSummaries + full view.

import type { RecipeRunCardPin } from './recipe-run-chat-cards'
import type { RecipeRunCardView } from '../../shared/recipes/recipe-wire'

export type RecipeRunItemsDeps = {
  readViews: () => RecipeRunCardPin[]
  readRunView: (runId: string) => RecipeRunCardView | null
  loadMapping: (runId: string) => { itemUid: string; lastStatus: string | null } | null
  saveMapping: (runId: string, itemUid: string, lastStatus: string | null, now: number) => void
  // Wiring's items store is async (db worker): promise-returning forms allowed.
  resolveTarget: (
    room: string
  ) => { botId: string; chatId: string } | null | Promise<{ botId: string; chatId: string } | null>
  addItem: (
    target: { botId: string; chatId: string },
    input: { title: string; description: string },
    why: string,
    now: number
  ) => string | Promise<string>
  comment: (uid: string, text: string, why: string, now: number) => void
  wait: (uid: string, note: string, why: string, now: number) => void
  needsYou: (uid: string, question: string, why: string, now: number) => void
  closeItem: (uid: string, note: string | undefined, why: string, now: number) => void
  lastActivity: (runId: string) => number | null
  staleMs?: number
  activeIntervalMs?: number
  idleIntervalMs?: number
  setTimer?: (ms: number, run: () => void) => { clear: () => void }
  now?: () => number
}

const DEFAULT_ACTIVE_MS = 4_000
const DEFAULT_IDLE_MS = 20_000
const DEFAULT_STALE_MS = 10 * 60 * 1000

export function createRecipeRunItems(deps: RecipeRunItemsDeps) {
  const activeIntervalMs = deps.activeIntervalMs ?? DEFAULT_ACTIVE_MS
  const idleIntervalMs = deps.idleIntervalMs ?? DEFAULT_IDLE_MS
  const staleMs = deps.staleMs ?? DEFAULT_STALE_MS
  const now = deps.now ?? (() => Date.now())
  const setTimer =
    deps.setTimer ??
    ((ms: number, run: () => void) => {
      const timer = setTimeout(run, ms)
      timer.unref?.()
      return { clear: () => clearTimeout(timer) }
    })
  const commentedSteps = new Set<string>()
  const staleMarked = new Set<string>()
  let stopped = false
  let pending: { clear: () => void } | null = null

  const why = (runId: string) => `recipe run ${runId}`

  const tick = async (): Promise<void> => {
    let views: RecipeRunCardPin[] = []
    try {
      views = deps.readViews()
    } catch {
      views = []
    }
    const active = views.some((v) => v.status === 'running' || v.status === 'blocked')
    for (const view of views) {
      const runId = view.runId
      const w = why(runId)
      let mapping = deps.loadMapping(runId)
      if (!mapping) {
        const target = await deps.resolveTarget(view.room)
        if (!target) {
          continue
        }
        const title = view.task ?? view.recipeName ?? runId
        const uid = await deps.addItem(
          target,
          { title, description: `auto-created from recipe run ${runId}` },
          w,
          now()
        )
        deps.saveMapping(runId, uid, null, now())
        mapping = { itemUid: uid, lastStatus: null }
        // seed silently: don't re-comment steps that already settled before item existed
        const runView = deps.readRunView(runId)
        for (const s of runView?.steps ?? []) {
          if (s.status === 'done' || s.status === 'failed') {
            commentedSteps.add(`${runId}:${s.stepId}:${s.iteration ?? 0}`)
          }
        }
      }
      const uid = mapping.itemUid
      const lastStatus = mapping.lastStatus
      const runView = deps.readRunView(runId)
      const status = view.status

      // step settled → silent comment (once per step/iteration)
      for (const s of runView?.steps ?? []) {
        if (s.status !== 'done' && s.status !== 'failed') {
          continue
        }
        const key = `${runId}:${s.stepId}:${s.iteration ?? 0}`
        if (commentedSteps.has(key)) {
          continue
        }
        commentedSteps.add(key)
        deps.comment(uid, `step ${s.stepId} ${s.status}`, w, now())
      }

      if (status !== lastStatus) {
        if (status === 'done') {
          deps.closeItem(uid, 'run done', w, now())
        } else if (status === 'blocked') {
          const gate = runView?.gate
          if (gate) {
            // WAITING — never needs_you (self-approve trap guard)
            deps.wait(uid, `run blocked on gate ${gate.stepId}`, w, now())
          } else {
            deps.needsYou(uid, `[HỎI] run blocked (no gate)`, w, now())
          }
        } else if (status === 'failed') {
          deps.needsYou(uid, `[HỎI] run failed`, w, now())
        } else if (status === 'running') {
          // stale check
          const la = deps.lastActivity(runId)
          if (la !== null && now() - la > staleMs && !staleMarked.has(runId)) {
            staleMarked.add(runId)
            deps.wait(uid, 'run stale', w, now())
          }
        }
        deps.saveMapping(runId, uid, status, now())
      }
    }
    if (!stopped) {
      pending = setTimer(active ? activeIntervalMs : idleIntervalMs, () => void tick())
    }
  }

  return {
    start: (): void => {
      if (pending || stopped) {
        return
      }
      pending = setTimer(idleIntervalMs, () => void tick())
    },
    poke: (): void => {
      if (stopped) {
        return
      }
      pending?.clear()
      pending = null
      pending = setTimer(0, () => void tick())
    },
    stop: (): void => {
      stopped = true
      pending?.clear()
      pending = null
    }
  }
}
