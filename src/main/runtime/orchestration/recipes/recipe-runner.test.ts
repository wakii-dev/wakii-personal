// P1-3 tests — state machine sequence/repeat với fake seams (AC4 repeat cap, AC: interpolation).
import { describe, expect, it } from 'vitest'
import { interpolate, runRecipe, type RunnerSeams } from './recipe-runner'
import type { RecipeGraph, RecipeNode, RecipeStepNode } from './recipe-parser'

const step = (id: string, agent: string, input?: string): RecipeStepNode => ({
  id,
  type: 'step',
  agent,
  description: `step ${id}`,
  ...(input ? { input } : {}),
  outputs: []
})

const repeat = (id: string, steps: RecipeStepNode[], maxIterations = 3): RecipeNode => ({
  id,
  type: 'repeat',
  maxIterations,
  onMaxIterations: 'escalate-blocked',
  steps,
  exitCondition: { containsText: 'APPROVED' }
})

const graph = (nodes: RecipeNode[]): RecipeGraph => ({
  name: 'test',
  description: 'test recipe',
  inputs: ['bug'],
  nodes,
  totalSteps: nodes.length
})

type Call = { stepId: string; iteration: number; renderedInput: string }

function fakeSeams(outputs: Record<string, string>) {
  const calls: Call[] = []
  const blocked: string[] = []
  const lines: string[] = []
  const seams: RunnerSeams = {
    dispatchStep: async ({ node, renderedInput, iteration }) => {
      calls.push({ stepId: node.id, iteration, renderedInput })
      return {
        dispatchId: `ctx_${node.id}_${iteration}`,
        output: outputs[`__iter:${iteration}:${node.id}`] ?? ''
      }
    },
    saveStepRun: () => {},
    escalateBlocked: ({ stepId }) => {
      blocked.push(stepId)
    },
    roomLine: ({ stage, stepId, iteration }) => {
      lines.push(`recipe:run1:${stepId}:${iteration}:${stage}`)
    }
  }
  return { seams, calls, blocked, lines }
}

describe('runRecipe — sequence/repeat (P1-3)', () => {
  it('sequence: chạy đủ step theo thứ tự, interpolate input từ output step trước', async () => {
    const { seams, calls } = fakeSeams({
      '__iter:1:investigate': 'root cause la X',
      '__iter:1:fix': 'fixed'
    })
    const result = await runRecipe(
      graph([
        step('investigate', 'smith'),
        step('fix', 'smith', '{{investigate.output}} + {{inputs.bug}}')
      ]),
      { runId: 'run1', inputs: { bug: 'BUG-1' } },
      seams
    )
    expect(result.status).toBe('done')
    expect(calls.map((c) => c.stepId)).toEqual(['investigate', 'fix'])
    // Interpolation: output step trước + input run, string-append đúng delimiter spec.
    expect(calls[1].renderedInput).toBe('root cause la X + BUG-1')
  })

  it('repeat APPROVED → thoát sớm, không chạy vòng kế (AC4 một phần)', async () => {
    const { seams, calls, blocked } = fakeSeams({
      '__iter:1:self-heal': 'fixed again',
      '__iter:1:warden': '⚙ APPROVED',
      '__iter:2:self-heal': 'không được chạy'
    })
    const result = await runRecipe(
      graph([repeat('verify', [step('self-heal', 'smith'), step('warden', 'warden')])]),
      { runId: 'run1', inputs: {} },
      seams
    )
    expect(result.status).toBe('done')
    expect(calls.filter((c) => c.stepId === 'self-heal')).toHaveLength(1)
    expect(blocked).toHaveLength(0)
  })

  it('AC4 — cạn maxIterations=3 → đúng 3 vòng rồi escalate-blocked, không vòng 4', async () => {
    const { seams, calls, blocked } = fakeSeams({
      '__iter:1:warden': 'CHANGES-REQUESTED',
      '__iter:2:warden': 'CHANGES-REQUESTED',
      '__iter:3:warden': 'CHANGES-REQUESTED',
      '__iter:4:warden': 'không được chạy'
    })
    const result = await runRecipe(
      graph([repeat('verify', [step('self-heal', 'smith'), step('warden', 'warden')])]),
      { runId: 'run1', inputs: {} },
      seams
    )
    expect(result.status).toBe('blocked')
    expect(calls.filter((c) => c.stepId === 'self-heal')).toHaveLength(3)
    expect(calls.filter((c) => c.stepId === 'warden')).toHaveLength(3)
    expect(blocked).toEqual(['verify'])
  })

  it('room line idempotent id đúng contract recipe:<runId>:<stepId>:<iter>:<stage>', async () => {
    const { seams, lines } = fakeSeams({ '__iter:1:sweep': 'findings' })
    await runRecipe(graph([step('sweep', 'mason')]), { runId: 'run1', inputs: {} }, seams)
    expect(lines).toEqual(['recipe:run1:sweep:1:started', 'recipe:run1:sweep:1:settled'])
  })
})

describe('interpolate — string-append delimiter rõ (security B-5)', () => {
  it('biết không → giữ nguyên token', () => {
    expect(interpolate('{{unknown.token}}', {})).toBe('{{unknown.token}}')
  })
})
