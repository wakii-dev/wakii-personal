import { describe, expect, it, vi } from 'vitest'
import type { RecipeCardGate, RecipeCardStep } from '../../shared/recipes/recipe-wire'
import type { RecipeRunCardPin } from './recipe-run-chat-cards'
import { createRecipeRunItems, type RecipeRunItemsDeps } from './recipe-run-items-service'

const NOW = 1_000_000
const WHY = 'recipe run run-a'

const view = (over: Partial<RecipeRunCardPin> = {}): RecipeRunCardPin => ({
  runId: 'run-a',
  room: 'wakii-hq',
  status: 'running',
  recipeId: 'development-quick-fix',
  recipeName: 'Development Quick Fix',
  task: 'Đếm file test',
  startedAt: NOW - 60_000,
  ...over
})

const step = (over: Partial<RecipeCardStep> = {}): RecipeCardStep => ({
  stepId: 's1',
  type: 'step',
  agent: 'worker',
  iteration: 1,
  status: 'done',
  ...over
})

const runViewOf = (over: {
  steps?: RecipeCardStep[]
  gate?: RecipeCardGate | null
  status?: RecipeRunCardPin['status']
}) => ({
  runId: 'run-a',
  recipeId: 'development-quick-fix',
  recipeName: 'Development Quick Fix',
  room: 'wakii-hq',
  worktree: null,
  task: 'Đếm file test',
  status: over.status ?? 'running',
  reason: null,
  startedAt: NOW - 60_000,
  finishedAt: null,
  steps: over.steps ?? [],
  gate: over.gate ?? null
})

/** Đồng hồ/test: hẹn giờ vào queue, flush chạy tuần tự như event-loop thật. */
function fakeTimer() {
  let queue: { ms: number; run: () => void }[] = []
  const fired: number[] = []
  return {
    setTimer: (ms: number, run: () => void) => {
      const entry = { ms, run }
      queue.push(entry)
      return { clear: () => void (queue = queue.filter((each) => each !== entry)) }
    },
    flush: async (max = 3) => {
      for (let i = 0; i < max && queue.length > 0; i += 1) {
        const next = queue.shift()!
        fired.push(next.ms)
        next.run()
        // tick đợi chuỗi await trong tick() (resolveTarget/addItem có thể async) xếp lại
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    },
    fired
  }
}

/** Mapping thật trong Map: loadMapping/saveMapping một nguồn, test idempotency không giả. */
function mappingStore() {
  const map = new Map<string, { itemUid: string; lastStatus: string | null }>()
  return {
    loadMapping: vi.fn((runId: string) => map.get(runId) ?? null),
    saveMapping: vi.fn((runId: string, uid: string, lastStatus: string | null) => {
      map.set(runId, { itemUid: uid, lastStatus })
    })
  }
}

function serviceOf(
  views: RecipeRunCardPin[],
  over: Partial<RecipeRunItemsDeps> = {},
  readRunView?: RecipeRunItemsDeps['readRunView']
) {
  const timer = fakeTimer()
  const mapping = mappingStore()
  const deps: RecipeRunItemsDeps = {
    readViews: () => views,
    readRunView: readRunView ?? vi.fn().mockReturnValue(runViewOf({})),
    ...mapping,
    resolveTarget: vi.fn().mockReturnValue({ botId: 'bot-1', chatId: 'chat-1' }),
    addItem: vi.fn().mockReturnValue('item-1'),
    comment: vi.fn(),
    wait: vi.fn(),
    needsYou: vi.fn(),
    closeItem: vi.fn(),
    lastActivity: vi.fn().mockReturnValue(NOW - 1_000),
    ...over,
    setTimer: timer.setTimer,
    now: () => NOW,
    staleMs: 10 * 60 * 1000,
    activeIntervalMs: 4_000,
    idleIntervalMs: 20_000
  }
  const svc = createRecipeRunItems(deps)
  return { svc, timer, deps }
}

describe('createRecipeRunItems', () => {
  it('run mới → tạo item 1 lần với tiêu đề từ task; poll lại không đúp', async () => {
    const { svc, timer, deps } = serviceOf([view()])
    svc.start()
    await timer.flush(2)
    expect(deps.addItem).toHaveBeenCalledTimes(1)
    expect(deps.addItem).toHaveBeenCalledWith(
      { botId: 'bot-1', chatId: 'chat-1' },
      { title: 'Đếm file test', description: 'auto-created from recipe run run-a' },
      WHY,
      NOW
    )
    expect(deps.saveMapping).toHaveBeenCalledWith('run-a', 'item-1', 'running', NOW)
  })

  it('room chưa resolve được → chưa tạo, poll sau tạo đúng 1 lần', async () => {
    let resolvable = false
    const { svc, timer, deps } = serviceOf([view()], {
      resolveTarget: vi
        .fn()
        .mockImplementation(() => (resolvable ? { botId: 'bot-1', chatId: 'chat-1' } : null))
    })
    svc.start()
    await timer.flush(1)
    expect(deps.addItem).not.toHaveBeenCalled()
    resolvable = true
    svc.poke()
    await timer.flush(1)
    expect(deps.addItem).toHaveBeenCalledTimes(1)
  })

  it('bước settle giữa hai poll → comment im lặng đúng 1 lần; poll nữa không đúp', async () => {
    let settled = false
    const readRunView: RecipeRunItemsDeps['readRunView'] = vi
      .fn()
      .mockImplementation(() => runViewOf({ steps: settled ? [step()] : [] }))
    const { svc, timer, deps } = serviceOf([view()], {}, readRunView)
    svc.start()
    await timer.flush(1)
    expect(deps.comment).not.toHaveBeenCalled()
    settled = true
    await timer.flush(2)
    expect(deps.comment).toHaveBeenCalledTimes(1)
    expect(deps.comment).toHaveBeenCalledWith('item-1', 'step s1 done', WHY, NOW)
  })

  it('bước đã settled trước khi có item → không comment hồi tố', async () => {
    const readRunView: RecipeRunItemsDeps['readRunView'] = vi
      .fn()
      .mockReturnValue(runViewOf({ steps: [step()] }))
    const { svc, timer, deps } = serviceOf([view()], {}, readRunView)
    svc.start()
    await timer.flush(2)
    expect(deps.comment).not.toHaveBeenCalled()
  })

  it('run blocked có gate pending → WAITING, KHÔNG needs_you (chặn self-approve)', async () => {
    const gate: RecipeCardGate = { id: 'recipe:run-a:s1', stepId: 's1', prompt: 'plan' }
    const readRunView: RecipeRunItemsDeps['readRunView'] = vi
      .fn()
      .mockReturnValue(runViewOf({ status: 'blocked', gate }))
    const { svc, timer, deps } = serviceOf([view({ status: 'blocked' })], {}, readRunView)
    svc.start()
    await timer.flush(2)
    expect(deps.wait).toHaveBeenCalledTimes(1)
    expect(deps.wait).toHaveBeenCalledWith('item-1', 'run blocked on gate s1', WHY, NOW)
    expect(deps.needsYou).not.toHaveBeenCalled()
  })

  it('run blocked không gate → needs_you kèm câu hỏi [HỎI], không WAITING', async () => {
    const { svc, timer, deps } = serviceOf(
      [view({ status: 'blocked' })],
      {},
      vi.fn().mockReturnValue(runViewOf({ status: 'blocked', gate: null, steps: [] }))
    )
    svc.start()
    await timer.flush(2)
    expect(deps.needsYou).toHaveBeenCalledTimes(1)
    expect(deps.needsYou).toHaveBeenCalledWith('item-1', expect.stringContaining('[HỎI]'), WHY, NOW)
    expect(deps.wait).not.toHaveBeenCalled()
  })

  it('run failed → needs_you đúng 1 lần', async () => {
    const { svc, timer, deps } = serviceOf(
      [view({ status: 'failed' })],
      {},
      vi.fn().mockReturnValue(runViewOf({ status: 'failed' }))
    )
    svc.start()
    await timer.flush(2)
    expect(deps.needsYou).toHaveBeenCalledTimes(1)
    expect(deps.needsYou).toHaveBeenCalledWith('item-1', expect.stringContaining('[HỎI]'), WHY, NOW)
  })

  it('run done → đóng item đúng 1 lần; poll lại không đúp', async () => {
    const { svc, timer, deps } = serviceOf(
      [view({ status: 'done' })],
      {},
      vi.fn().mockReturnValue(runViewOf({ status: 'done' }))
    )
    svc.start()
    await timer.flush(2)
    expect(deps.closeItem).toHaveBeenCalledTimes(1)
    expect(deps.closeItem).toHaveBeenCalledWith('item-1', 'run done', WHY, NOW)
  })

  it('run running quá staleMs → WAITING "run stale" đúng 1 lần, không needs_you', async () => {
    const { svc, timer, deps } = serviceOf([view()], {
      lastActivity: vi.fn().mockReturnValue(NOW - 11 * 60 * 1000)
    })
    svc.start()
    await timer.flush(2)
    expect(deps.wait).toHaveBeenCalledTimes(1)
    expect(deps.wait).toHaveBeenCalledWith('item-1', 'run stale', WHY, NOW)
    expect(deps.needsYou).not.toHaveBeenCalled()
  })

  it('run running còn hoạt động gần đây → không stale', async () => {
    const { svc, timer, deps } = serviceOf([view()])
    svc.start()
    await timer.flush(2)
    expect(deps.wait).not.toHaveBeenCalled()
  })

  it('readViews throw → coi như rỗng, scheduler sống tiếp các poll sau', async () => {
    let calls = 0
    const { svc, timer, deps } = serviceOf([], {
      readViews: () => {
        calls += 1
        if (calls === 1) {
          throw new Error('db locked')
        }
        return []
      }
    })
    svc.start()
    await timer.flush(2)
    expect(deps.addItem).not.toHaveBeenCalled()
    expect(calls).toBe(2)
  })

  it('còn run active → poll interval active; chỉ run done → interval idle', async () => {
    const { svc, timer } = serviceOf([view()])
    svc.start()
    await timer.flush(2)
    expect(timer.fired[0]).toBe(20_000)
    expect(timer.fired[1]).toBe(4_000)
  })
})
