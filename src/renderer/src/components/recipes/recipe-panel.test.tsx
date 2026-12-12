// @vitest-environment happy-dom

// Phase B P1 — recipe panel: plan-preview cây step (repeat + exitCondition),
// owner run action, progress pills theo state, zero-leak + zero-poll (structural).
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecipePreview, RecipeRunStatus } from '../../../../shared/recipes/recipe-wire'
import { RecipePanel } from './recipe-panel'

let container: HTMLDivElement | null = null
let root: Root | null = null

const preview: RecipePreview = {
  recipeId: 'fix-pipeline',
  name: 'fix-pipeline',
  description: 'Sửa 1 bug thật',
  steps: [
    { stepId: 'investigate', type: 'step', agent: 'smith', description: 'Root-cause' },
    {
      stepId: 'verify',
      type: 'repeat',
      agent: 'warden',
      description: 'Verify độc lập',
      maxIterations: 3,
      onMaxIterations: 'escalate-blocked',
      exitCondition: { containsText: 'APPROVED' },
      steps: [
        { stepId: 'self-heal', type: 'step', agent: 'smith', description: 'Tự heal' },
        { stepId: 'warden', type: 'step', agent: 'warden', description: 'Verify' }
      ]
    }
  ]
}

const runStatus: RecipeRunStatus = {
  runId: 'run-1',
  recipeId: 'fix-pipeline',
  status: 'running',
  steps: [
    { stepId: 'investigate', iteration: 1, status: 'done' },
    { stepId: 'fix', iteration: 1, status: 'running' },
    { stepId: 'verify', iteration: 2, status: 'blocked' }
  ]
}

const previewMock = vi.fn()
const runMock = vi.fn()
const statusMock = vi.fn()

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  previewMock.mockReset()
  runMock.mockReset()
  statusMock.mockReset()
  previewMock.mockResolvedValue({ ok: true, preview })
  statusMock.mockResolvedValue({ ok: true, run: runStatus })
  vi.stubGlobal('window', {
    ...window,
    api: {
      recipe: {
        preview: previewMock,
        run: runMock,
        status: statusMock,
        onStatusChanged: () => () => {}
      }
    }
  })
})

afterEach(() => {
  root?.unmount()
  container?.remove()
  container = null
  root = null
  vi.unstubAllGlobals()
})

async function render(element: React.ReactElement): Promise<void> {
  await act(async () => {
    root = createRoot(container!)
    root.render(element)
  })
}

describe('RecipePanel (Phase B P1)', () => {
  it('plan-preview render đủ cây trước dispatch: repeat cap + exitCondition', async () => {
    await render(<RecipePanel recipeId="fix-pipeline" />)
    const panel = document.querySelector('[data-testid="recipe-preview"]')
    expect(panel).toBeTruthy()
    expect(panel?.textContent).toContain('investigate')
    expect(panel?.textContent).toContain('warden')
    expect(panel?.textContent).toContain('×3')
    expect(panel?.textContent).toContain('escalate-blocked')
    expect(panel?.textContent).toContain('until: APPROVED')
    // Nút chạy = owner action, chỉ 1.
    expect(document.querySelectorAll('[data-testid="recipe-run-button"]')).toHaveLength(1)
  })

  it('run = owner action qua mutation IPC với confirmed; sau run vào progress', async () => {
    runMock.mockResolvedValue({ ok: true, runId: 'run-1' })
    await render(<RecipePanel recipeId="fix-pipeline" />)
    await act(async () => {
      ;(document.querySelector('[data-testid="recipe-run-button"]') as HTMLButtonElement).click()
    })
    expect(runMock).toHaveBeenCalledWith({ recipeId: 'fix-pipeline', confirmed: true, inputs: {} })
    expect(document.querySelector('[data-testid="recipe-progress"]')).toBeTruthy()
    const running = document.querySelector('[data-recipe-step-status="running"]')
    expect(running?.textContent).toContain('fix')
    const blocked = document.querySelector('[data-recipe-step-status="blocked"]')
    expect(blocked?.textContent).toContain('×2')
  })

  it('status fetch per-run sau push ping — không poll', async () => {
    runMock.mockResolvedValue({ ok: true, runId: 'run-1' })
    const listeners: (() => void)[] = []
    ;(
      window as unknown as { api: { recipe: { onStatusChanged: (cb: () => void) => () => void } } }
    ).api.recipe.onStatusChanged = (cb: () => void) => {
      listeners.push(cb)
      return () => {
        const index = listeners.indexOf(cb)
        if (index !== -1) {
          listeners.splice(index, 1)
        }
      }
    }
    await render(<RecipePanel recipeId="fix-pipeline" />)
    await act(async () => {
      ;(document.querySelector('[data-testid="recipe-run-button"]') as HTMLButtonElement).click()
    })
    expect(listeners).toHaveLength(1)
    statusMock.mockClear()
    await act(async () => {
      for (const cb of listeners) {
        cb()
      }
    })
    expect(statusMock).toHaveBeenCalledWith({ runId: 'run-1' })
    // Zero-poll: preview chỉ đọc đúng 1 lần khi mount.
    expect(previewMock).toHaveBeenCalledTimes(1)
  })

  it('required inputs: thiếu → chặn run + báo lỗi; điền đủ → run nhận inputs', async () => {
    const withInputs: RecipePreview = {
      ...preview,
      recipeId: 'development-quick-fix',
      requiredInputs: [{ name: 'task', description: 'Mô tả việc' }, { name: 'repository' }]
    }
    previewMock.mockResolvedValue({ ok: true, preview: withInputs })
    await render(<RecipePanel recipeId="development-quick-fix" />)
    // Chưa điền gì → click bị chặn, run không gọi, lỗi hiện.
    await act(async () => {
      ;(document.querySelector('[data-testid="recipe-run-button"]') as HTMLButtonElement).click()
    })
    expect(runMock).not.toHaveBeenCalled()
    expect(document.querySelector('[data-testid="recipe-input-error"]')).toBeTruthy()
    // Điền đủ 2 input → run nhận đúng inputs.
    const taskInput = document.querySelector('[data-recipe-input="task"]') as HTMLInputElement
    const repoInput = document.querySelector('[data-recipe-input="repository"]') as HTMLInputElement
    // React controlled input: set qua native value setter mới ăn (happy-dom).
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setValue.call(taskInput, 'Fix recipe panel')
      taskInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      setValue.call(repoInput, 'wakii-dev/wakii')
      repoInput.dispatchEvent(new Event('input', { bubbles: true }))
    })
    runMock.mockResolvedValue({ ok: true, runId: 'run-1' })
    await act(async () => {
      ;(document.querySelector('[data-testid="recipe-run-button"]') as HTMLButtonElement).click()
    })
    expect(runMock).toHaveBeenCalledWith({
      recipeId: 'development-quick-fix',
      confirmed: true,
      inputs: { task: 'Fix recipe panel', repository: 'wakii-dev/wakii' }
    })
  })

  it('engine vắng handler → panel trạng thái chờ, không vỡ', async () => {
    previewMock.mockRejectedValue(new Error('No handler'))
    await render(<RecipePanel recipeId="fix-pipeline" />)
    expect(container?.textContent).toContain('Recipe engine chưa sẵn sàng.')
  })
})
