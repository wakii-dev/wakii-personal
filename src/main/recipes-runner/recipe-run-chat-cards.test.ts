import { describe, expect, it, vi } from 'vitest'
import { createRecipeRunChatCards, type RecipeRunCardPin } from './recipe-run-chat-cards'

const view = (over: Partial<RecipeRunCardPin>): RecipeRunCardPin => ({
  runId: 'run-a',
  room: 'wakii-hq',
  status: 'running',
  recipeId: 'development-quick-fix',
  recipeName: 'Development Quick Fix',
  task: 'Đếm file test',
  startedAt: 100,
  ...over
})

function fakeTimer() {
  let queue: { ms: number; run: () => void }[] = []
  const fired: number[] = []
  return {
    setTimer: (ms: number, run: () => void) => {
      const entry = { ms, run }
      queue.push(entry)
      return {
        clear: () => {
          queue = queue.filter((each) => each !== entry)
        }
      }
    },
    // Bounded: scheduler tự hẹn tick kế mãi mãi, flush phải có chặn trên.
    flush: async (max = 3) => {
      for (let i = 0; i < max && queue.length > 0; i += 1) {
        const next = queue.shift()!
        fired.push(next.ms)
        next.run()
        await Promise.resolve()
        await Promise.resolve()
        await Promise.resolve()
      }
    },
    fired
  }
}

describe('createRecipeRunChatCards', () => {
  it('neo card 1 lần cho run mới; poll lại không đúp', async () => {
    const timer = fakeTimer()
    const views = [view({})]
    const appendCard = vi.fn().mockResolvedValue(true)
    const cards = createRecipeRunChatCards({
      readViews: () => views,
      resolveChat: () => 'session-1',
      appendCard,
<<<<<<< HEAD
=======
      now: () => 10_000,
>>>>>>> features/embedded-recipe-r0
      setTimer: timer.setTimer
    })
    cards.start()
    await timer.flush(1)
    expect(appendCard).toHaveBeenCalledTimes(1)
    expect(appendCard).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({ kind: 'workflow-run', runId: 'run-a', room: 'wakii-hq' })
    )
  })

  it('đích null → chưa neo, thử lại poll sau; có đích thì neo', async () => {
    const timer = fakeTimer()
    let chatAvailable = false
    const appendCard = vi.fn().mockResolvedValue(true)
    const cards = createRecipeRunChatCards({
      readViews: () => [view({})],
      resolveChat: () => (chatAvailable ? 'session-1' : null),
      appendCard,
<<<<<<< HEAD
=======
      now: () => 10_000,
>>>>>>> features/embedded-recipe-r0
      setTimer: timer.setTimer
    })
    cards.start()
    await timer.flush(1)
    expect(appendCard).not.toHaveBeenCalled()
    chatAvailable = true
    cards.poke()
    await timer.flush(1)
    expect(appendCard).toHaveBeenCalledTimes(1)
  })

  it('append thất bại → thử lại lần poll sau, không ghi nhớ run', async () => {
    const timer = fakeTimer()
    let fail = true
    const appendCard = vi.fn().mockImplementation(async () => {
      if (fail) {
        return false
      }
      return true
    })
    const cards = createRecipeRunChatCards({
      readViews: () => [view({})],
      resolveChat: () => 'session-1',
      appendCard,
<<<<<<< HEAD
=======
      now: () => 10_000,
>>>>>>> features/embedded-recipe-r0
      setTimer: timer.setTimer
    })
    cards.start()
    await timer.flush(1)
    expect(appendCard).toHaveBeenCalledTimes(1)
    fail = false
    cards.poke()
    await timer.flush(1)
    expect(appendCard).toHaveBeenCalledTimes(2)
  })

  it('run active → interval active; chỉ run done → interval idle', async () => {
    const timer = fakeTimer()
    const cards = createRecipeRunChatCards({
      readViews: () => [view({ status: 'running' })],
      resolveChat: () => 'session-1',
      appendCard: async () => true,
      setTimer: timer.setTimer,
<<<<<<< HEAD
=======
      now: () => 10_000,
>>>>>>> features/embedded-recipe-r0
      activeIntervalMs: 4_000,
      idleIntervalMs: 20_000
    })
    cards.start()
    await timer.flush(2)
    expect(timer.fired[0]).toBe(20_000)
    expect(timer.fired[1]).toBe(4_000)
  })

  it('stop dừng hẳn: không tick thêm', async () => {
    const timer = fakeTimer()
    const cards = createRecipeRunChatCards({
      readViews: () => [view({})],
      resolveChat: () => 'session-1',
      appendCard: async () => true,
<<<<<<< HEAD
      setTimer: timer.setTimer
=======
      setTimer: timer.setTimer,
      now: () => 10_000
>>>>>>> features/embedded-recipe-r0
    })
    cards.start()
    cards.stop()
    await timer.flush()
    // stop đã clear timer start — không có tick nào chạy.
    expect(timer.fired).toEqual([])
  })

  it('readViews throw → coi như rỗng, scheduler sống tiếp', async () => {
    const timer = fakeTimer()
    let calls = 0
    const cards = createRecipeRunChatCards({
      readViews: () => {
        calls += 1
        if (calls === 1) {
          throw new Error('db locked')
        }
        return []
      },
      resolveChat: () => 'session-1',
      appendCard: async () => true,
<<<<<<< HEAD
      setTimer: timer.setTimer
=======
      setTimer: timer.setTimer,
      now: () => 10_000
>>>>>>> features/embedded-recipe-r0
    })
    cards.start()
    await timer.flush(2)
    expect(calls).toBeGreaterThanOrEqual(2)
  })
})
<<<<<<< HEAD
=======

describe('createRecipeRunChatCards — tuổi run', () => {
  it('run cũ hơn maxAgeMs không neo card (tránh tràn lịch sử khi app mới mở)', async () => {
    const timer = fakeTimer()
    const appendCard = vi.fn().mockResolvedValue(true)
    const cards = createRecipeRunChatCards({
      readViews: () => [
        view({ startedAt: 100, status: 'done' }),
        view({ runId: 'run-new', startedAt: 9_999, status: 'running' })
      ],
      resolveChat: () => 'session-1',
      appendCard,
      setTimer: timer.setTimer,
      maxAgeMs: 1_000,
      now: () => 10_000
    })
    cards.start()
    await timer.flush(1)
    expect(appendCard).toHaveBeenCalledTimes(1)
    expect(appendCard).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({ runId: 'run-new' })
    )
  })
})
>>>>>>> features/embedded-recipe-r0
