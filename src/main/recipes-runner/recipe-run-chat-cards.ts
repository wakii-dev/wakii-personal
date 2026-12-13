import type { AgentJournalWorkflowRunItem } from '../../shared/agent-journal-orca-card-items'
import type { RecipeRunCardView } from '../../shared/recipes/recipe-wire'

// R2.1a — scheduler card workflow trong chat: poll view runs (caller cấp hàm
// đọc), run mới → neo 1 card (creation-fact write-once, id xác định theo runId
// nên restart/khởi động lại không đúp). Trạng thái live renderer tự fetch
// per-run (RPC recipes.runView), journal không cần revision.

/** Trường scheduler cần ở mỗi run để quyết định neo card. */
export type RecipeRunCardPin = Pick<
  RecipeRunCardView,
  'runId' | 'room' | 'status' | 'recipeId' | 'recipeName' | 'task' | 'startedAt'
>

export type RecipeRunChatCardsDeps = {
  /** Đọc các run đang có; lỗi/DB vắng = mảng rỗng. */
  readViews: () => RecipeRunCardPin[]
  /** Room → chat sẽ neo card; null = chưa biết đích (thử lại lần poll sau). */
  resolveChat: (room: string) => string | null | Promise<string | null>
  /** Ghi card vào journal chat; false = ghi không thành công (thử lại sau). */
  appendCard: (sessionId: string, item: AgentJournalWorkflowRunItem) => Promise<boolean>
  /** Interval: ms khi có run đang chạy/blocked; ms quét nhánh khi yên tĩnh. */
  activeIntervalMs?: number
  idleIntervalMs?: number
<<<<<<< HEAD
  /** Đồng hồ/test: hẹn giờ không giữ event-loop. */
  setTimer?: (ms: number, run: () => void) => { clear: () => void }
=======
  /** Chỉ neo run mới hơn (ms) — run lịch sử không cần card theo dõi. */
  maxAgeMs?: number
  /** Đồng hồ/test: hẹn giờ không giữ event-loop. */
  setTimer?: (ms: number, run: () => void) => { clear: () => void }
  /** Đồng hồ/test: mốc "bây giờ". */
  now?: () => number
>>>>>>> features/embedded-recipe-r0
}

const DEFAULT_ACTIVE_MS = 4_000
const DEFAULT_IDLE_MS = 20_000
<<<<<<< HEAD
=======
const DEFAULT_MAX_AGE_MS = 10 * 60_000
>>>>>>> features/embedded-recipe-r0

/** Runs đã neo card; runId key nên restart-app chỉ neo run CHƯA có card (id
// write-once vẫn bảo hiểm ghi trùng). */
export function createRecipeRunChatCards(deps: RecipeRunChatCardsDeps) {
  const activeIntervalMs = deps.activeIntervalMs ?? DEFAULT_ACTIVE_MS
  const idleIntervalMs = deps.idleIntervalMs ?? DEFAULT_IDLE_MS
<<<<<<< HEAD
=======
  const maxAgeMs = deps.maxAgeMs ?? DEFAULT_MAX_AGE_MS
  const now = deps.now ?? Date.now
>>>>>>> features/embedded-recipe-r0
  const setTimer =
    deps.setTimer ??
    ((ms: number, run: () => void) => {
      const timer = setTimeout(run, ms)
      timer.unref?.()
      return { clear: () => clearTimeout(timer) }
    })
  const pinned = new Set<string>()
  let stopped = false
  let pending: { clear: () => void } | null = null

  const cardItemOf = (view: RecipeRunCardPin): AgentJournalWorkflowRunItem => ({
    kind: 'workflow-run',
    runId: view.runId,
    room: view.room,
    recipeId: view.recipeId,
    recipeName: view.recipeName,
    task: view.task,
    startedAt: view.startedAt
  })

  const tick = async (): Promise<void> => {
    let views: RecipeRunCardPin[] = []
    try {
      views = deps.readViews()
    } catch {
      views = []
    }
    const active = views.some((view) => view.status === 'running' || view.status === 'blocked')
<<<<<<< HEAD
    for (const view of views) {
=======
    const fresh = now() - maxAgeMs
    for (const view of views) {
      if (view.startedAt < fresh) {
        continue
      }
>>>>>>> features/embedded-recipe-r0
      if (pinned.has(view.runId)) {
        continue
      }
      const sessionId = await deps.resolveChat(view.room)
      if (!sessionId) {
        continue
      }
      const wrote = await deps.appendCard(sessionId, cardItemOf(view))
      if (wrote) {
        pinned.add(view.runId)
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
    /** Poll ngay (ví dụ sau khi append thành công 1 run mới ở nơi khác). */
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
