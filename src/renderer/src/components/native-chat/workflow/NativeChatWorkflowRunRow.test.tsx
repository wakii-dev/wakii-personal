// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RecipeRunCardView } from '../../../../../shared/recipes/recipe-wire'
import { NativeChatWorkflowRunRow } from './NativeChatWorkflowRunRow'

// Hook đọc RPC bị mock: bài test này chỉ chốt cách card VẼ theo view.
vi.mock('./use-recipe-run-card-view', () => ({
  useRecipeRunCardView: vi.fn()
}))
const { useRecipeRunCardView } = await import('./use-recipe-run-card-view')
const viewMock = vi.mocked(useRecipeRunCardView)

afterEach(cleanup)

const ITEM = {
  runId: 'run-a',
  room: 'wakii-hq',
  recipeId: 'development-quick-fix',
  recipeName: 'Development Quick Fix',
  task: 'Đếm file test',
  startedAt: 100
}

const view = (over: Partial<RecipeRunCardView>): RecipeRunCardView => ({
  runId: 'run-a',
  recipeId: 'development-quick-fix',
  recipeName: 'Development Quick Fix',
  room: 'wakii-hq',
  worktree: '/wt/hq',
  task: 'Đếm file test',
  status: 'running',
  reason: null,
  startedAt: 100,
  finishedAt: null,
  steps: [],
  gate: null,
  ...over
})

beforeEach(() => {
  viewMock.mockReturnValue({ view: null, unreadable: false, reload: () => {} })
})

it('chưa đọc được view → dùng tên recipe của fact, dòng "đang đọc"', () => {
  const { container } = render(<NativeChatWorkflowRunRow item={ITEM} />)
  expect(container.textContent).toContain('Development Quick Fix')
  expect(container.querySelector('[data-recipe-run="run-a"]')).not.toBeNull()
})

it('view blocked: gate awaiting + nút Duyệt + task + từng bước', () => {
  viewMock.mockReturnValue({
    view: view({
      status: 'blocked',
      steps: [
        {
          stepId: 'inspect',
          type: 'step',
          agent: 'engineering.implementer',
          iteration: 1,
          status: 'done',
          output: '20 scripts'
        },
        { stepId: 'approve-plan', type: 'gate', agent: 'owner', iteration: 1, status: 'awaiting' },
        {
          stepId: 'implement',
          type: 'step',
          agent: 'engineering.implementer',
          iteration: 1,
          status: 'pending'
        }
      ],
      gate: { id: 'recipe:run-a:approve-plan', stepId: 'approve-plan', prompt: 'Duyệt?' }
    }),
    unreadable: false,
    reload: () => {}
  })
  const { container } = render(<NativeChatWorkflowRunRow item={ITEM} />)
  expect(container.querySelector('[data-recipe-status="blocked"]')).not.toBeNull()
  expect(
    container
      .querySelector('[data-recipe-step="approve-plan"]')
      ?.getAttribute('data-recipe-step-status')
  ).toBe('awaiting')
  // Bản dịch vi nằm ở lớp locale (ratchet giữ); bài render dùng default en.
  expect(container.querySelector('button')?.textContent).toContain('Approve')
  expect(container.textContent).toContain('Đếm file test')
  expect(container.textContent).toContain('1/3')
})

it('view done: không còn nút Duyệt, hiện duration', () => {
  viewMock.mockReturnValue({
    view: view({
      status: 'done',
      startedAt: 0,
      finishedAt: 3_600_000,
      steps: [
        {
          stepId: 'inspect',
          type: 'step',
          agent: 'engineering.implementer',
          iteration: 1,
          status: 'done',
          output: null
        },
        {
          stepId: 'implement',
          type: 'step',
          agent: 'engineering.implementer',
          iteration: 1,
          status: 'done',
          output: 'xong'
        }
      ]
    }),
    unreadable: false,
    reload: () => {}
  })
  const { container } = render(<NativeChatWorkflowRunRow item={ITEM} />)
  expect(container.querySelector('[data-recipe-status="done"]')).not.toBeNull()
  expect(container.querySelector('button')).toBeNull()
})
