import { describe, expect, it } from 'vitest'
import type { RecipeDefinition, RecipeNode } from '../recipes'
import { preflightRecipeRun, runRecipe, type RecipeRunSeams } from './recipe-run-engine'

const step = (
  id: string,
  extra: Partial<Extract<RecipeNode, { type: 'step' }>> = {}
): RecipeNode => ({
  type: 'step',
  id,
  agentRef: 'engineering.implementer',
  ...extra
})
const gate = (id: string): RecipeNode => ({
  type: 'human_gate',
  id,
  authorityRef: 'owner',
  prompt: 'Duyệt?'
})

function recipe(steps: RecipeNode[], outputs?: RecipeDefinition['outputs']): RecipeDefinition {
  return {
    schemaVersion: 1,
    id: 'engine-probe',
    name: 'Probe',
    description: 'Probe.',
    steps,
    outputs
  }
}

function fakeSeams() {
  const calls: {
    dispatched: string[]
    lines: string[]
    saved: { stepId: string; dispatchId: string; output: string }[]
    escalated: string[]
    gates: string[]
  } = { dispatched: [], lines: [], saved: [], escalated: [], gates: [] }
  let counter = 0
  const outputs = new Map<string, string>()
  const seams: RecipeRunSeams = {
    async dispatchStep({ node, renderedPrompt }) {
      calls.dispatched.push(node.id)
      counter += 1
      const dispatchId = `d${counter}`
      const output = outputs.get(node.id) ?? `out:${node.id}`
      void renderedPrompt
      return { dispatchId, output }
    },
    humanGate({ node }) {
      calls.gates.push(node.id)
      return Promise.resolve('approved')
    },
    roomLine({ id }) {
      calls.lines.push(id)
    },
    escalateBlocked({ stepId, reason }) {
      calls.escalated.push(`${stepId}:${reason}`)
    },
    saveStepRun(record) {
      calls.saved.push({
        stepId: record.stepId,
        dispatchId: record.dispatchId,
        output: record.output
      })
    }
  }
  return { calls, seams, outputs }
}

const charter = new Map([['engineering.implementer', ['dev']]])
const liveSeats = new Set(['dev'])

describe('preflightRecipeRun', () => {
  it('node chưa hỗ trợ → UNSUPPORTED_AT_RUNTIME trước step đầu, liệt kê đủ nodeId+type', () => {
    const tree = recipe([
      step('a'),
      {
        type: 'sequence',
        id: 'seq',
        steps: [
          step('b'),
          { type: 'parallel', id: 'par', joinPolicy: 'all', branches: [step('c')] }
        ]
      },
      { type: 'watch', id: 'w', sourceRef: 'x', event: 'y' }
    ])
    expect(() => preflightRecipeRun({ recipe: tree, charter, liveSeats })).toThrow(
      /UNSUPPORTED_AT_RUNTIME/
    )
    expect(() => preflightRecipeRun({ recipe: tree, charter, liveSeats })).toThrow(
      /par.*parallel.*w.*watch/s
    )
  })

  it('vai không có seat trong charter → fail-loud liệt kê vai thiếu', () => {
    const tree = recipe([step('a'), step('b2', { agentRef: 'research.scout' })])
    expect(() => preflightRecipeRun({ recipe: tree, charter, liveSeats })).toThrow(
      /research\.scout/
    )
  })

  it('seat không sống → fail-loud; còn ≥1 seat sống thì qua', () => {
    const twoSeats = new Map([['engineering.implementer', ['dev', 'dev2']]])
    const live = new Set(['dev2'])
    expect(() =>
      preflightRecipeRun({ recipe: recipe([step('a')]), charter: twoSeats, liveSeats: live })
    ).not.toThrow()
    expect(() =>
      preflightRecipeRun({
        recipe: recipe([step('a')]),
        charter: twoSeats,
        liveSeats: new Set(['x'])
      })
    ).toThrow(/engineering\.implementer.*dev/)
  })

  it('human_gate authorityRef khác owner → fail-loud (owner không map bot)', () => {
    const tree = recipe([{ type: 'human_gate', id: 'g', authorityRef: 'pm-bot', prompt: 'Duyệt?' }])
    expect(() => preflightRecipeRun({ recipe: tree, charter, liveSeats })).toThrow(/pm-bot/)
  })

  it('đủ điều kiện → không throw', () => {
    expect(() =>
      preflightRecipeRun({
        recipe: recipe([step('a'), gate('g1'), step('b', { agentRef: 'engineering.reviewer' })]),
        charter: new Map([
          ['engineering.implementer', ['dev']],
          ['engineering.reviewer', ['reviewer']]
        ]),
        liveSeats: new Set(['dev', 'reviewer'])
      })
    ).not.toThrow()
  })
})

describe('runRecipe', () => {
  it('sequence lồng chạy đúng thứ tự; roomLine started/settled từng step', async () => {
    const tree = recipe([step('a'), { type: 'sequence', id: 'seq', steps: [step('b'), step('c')] }])
    const { calls, seams } = fakeSeams()
    const outcome = await runRecipe(tree, { runId: 'r1', room: 'orca', inputs: {}, charter }, seams)
    expect(outcome.status).toBe('done')
    expect(calls.dispatched).toEqual(['a', 'b', 'c'])
    expect(calls.lines[0]).toBe('recipe:r1:a:1:started')
    expect(calls.lines[1]).toBe('recipe:r1:a:1:settled')
    expect(calls.lines).toHaveLength(6)
  })

  it('$node.feed: output step trước vào renderedPrompt step sau; checkpoint đủ', async () => {
    const tree = recipe([
      step('a', { outputs: { findings: { type: 'string' } } }),
      step('b', { inputs: { finding: '$node.a.findings' }, prompt: 'Làm theo finding' })
    ])
    const { calls, seams } = fakeSeams()
    seams.dispatchStep = async ({ node, renderedPrompt }) => {
      calls.dispatched.push(`${node.id}|${renderedPrompt}`)
      return { dispatchId: `d-${node.id}`, output: `out:${node.id}` }
    }
    const outcome = await runRecipe(tree, { runId: 'r1', room: 'orca', inputs: {}, charter }, seams)
    expect(outcome.status).toBe('done')
    expect(calls.dispatched[1]).toBe('b|Làm theo finding\n\nInputs:\n- finding: out:a')
    expect(calls.saved).toEqual([
      { stepId: 'a', dispatchId: 'd-a', output: 'out:a' },
      { stepId: 'b', dispatchId: 'd-b', output: 'out:b' }
    ])
  })

  it('human_gate pause chờ duyệt rồi mới chạy step sau', async () => {
    const tree = recipe([step('a'), gate('g1'), step('b')])
    const { calls, seams } = fakeSeams()
    let release: (() => void) | undefined
    seams.humanGate = ({ node }) =>
      new Promise((resolve) => {
        calls.gates.push(node.id)
        release = () => resolve('approved')
      })
    const running = runRecipe(tree, { runId: 'r1', room: 'orca', inputs: {}, charter }, seams)
    await new Promise((tick) => setTimeout(tick, 10))
    expect(calls.dispatched).toEqual(['a'])
    expect(calls.gates).toEqual(['g1'])
    release?.()
    const outcome = await running
    expect(outcome.status).toBe('done')
    expect(calls.dispatched).toEqual(['a', 'b'])
  })

  it('resume bỏ qua step done, output cũ vẫn feed cho step sau', async () => {
    const tree = recipe([
      step('a', { outputs: { findings: { type: 'string' } } }),
      step('b', { inputs: { finding: '$node.a.findings' } })
    ])
    const { calls, seams } = fakeSeams()
    const outcome = await runRecipe(
      tree,
      { runId: 'r1', room: 'orca', inputs: {}, charter },
      seams,
      [{ stepId: 'a', iteration: 1, output: 'kết quả cũ từ checkpoint' }]
    )
    expect(calls.dispatched).toEqual(['b'])
    expect(calls.dispatched.length).toBe(1)
    expect(calls.saved.map((s) => s.stepId)).toEqual(['b'])
    expect(outcome.status).toBe('done')
  })

  it('gate reject → blocked + escalate, step sau không dispatch', async () => {
    const tree = recipe([step('a'), gate('g1'), step('b')])
    const { calls, seams } = fakeSeams()
    seams.humanGate = () => Promise.reject(new Error('owner từ chối'))
    const outcome = await runRecipe(tree, { runId: 'r1', room: 'orca', inputs: {}, charter }, seams)
    expect(outcome).toMatchObject({ status: 'blocked', stepId: 'g1' })
    expect(calls.escalated).toHaveLength(1)
    expect(calls.dispatched).toEqual(['a'])
  })

  it('dispatchStep throw → blocked + escalate kèm lý do', async () => {
    const { calls, seams } = fakeSeams()
    seams.dispatchStep = ({ node }) => {
      calls.dispatched.push(node.id)
      return Promise.reject(new Error('seat rỗng'))
    }
    const outcome = await runRecipe(
      recipe([step('a'), step('b')]),
      { runId: 'r1', room: 'orca', inputs: {}, charter },
      seams
    )
    expect(outcome).toMatchObject({ status: 'blocked', stepId: 'a' })
    expect(calls.escalated[0]).toContain('a:')
    expect(calls.dispatched).toHaveLength(1)
  })

  it('output tổng theo binding from $node khi done', async () => {
    const tree = recipe([step('a', { outputs: { report: { type: 'string' } } })], {
      final: { type: 'string', from: '$node.a.report', required: true }
    })
    const { seams } = fakeSeams()
    const outcome = await runRecipe(tree, { runId: 'r1', room: 'orca', inputs: {}, charter }, seams)
    expect(outcome).toEqual({ status: 'done', outputs: { final: 'out:a' } })
  })

  it('gặp node chưa hỗ trợ giữa run (không preflight) → throw, không nuốt', async () => {
    const { seams } = fakeSeams()
    await expect(
      runRecipe(
        recipe([
          step('a'),
          {
            type: 'repeat',
            id: 'rp',
            steps: [step('x')],
            maxIterations: 2,
            stopCondition: { containsText: 'DONE' },
            onMaxIterations: 'abort'
          }
        ]),
        { runId: 'r1', room: 'orca', inputs: {}, charter },
        seams
      )
    ).rejects.toThrow(/UNSUPPORTED_AT_RUNTIME/)
  })
})
