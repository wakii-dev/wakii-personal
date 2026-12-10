import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRecipeRunStore } from './recipe-run-store'

describe('RecipeRunStore', () => {
  let dir: string
  let dbPath: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'recipe-run-store-'))
    dbPath = join(dir, 'team-chat.db')
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('createRun/getRun roundtrip giữ nguyên snapshot manifest + inputs', () => {
    const store = createRecipeRunStore(dbPath)
    store.createRun({
      runId: 'run-1',
      recipeId: 'development.quick-fix',
      contentHash: 'abc',
      manifestJson: '{"id":"development.quick-fix"}',
      inputsJson: '{"task":"fix login"}',
      room: 'orca'
    })
    expect(store.getRun('run-1')).toEqual({
      runId: 'run-1',
      recipeId: 'development.quick-fix',
      contentHash: 'abc',
      manifestJson: '{"id":"development.quick-fix"}',
      inputsJson: '{"task":"fix login"}',
      room: 'orca',
      status: 'running',
      reason: null,
      finishedAt: null
    })
    store.close()
  })

  it('từ chối runId trùng — kể cả run đã kết thúc', () => {
    const store = createRecipeRunStore(dbPath)
    store.createRun({
      runId: 'run-1',
      recipeId: 'r',
      contentHash: 'h',
      manifestJson: '{}',
      inputsJson: '{}',
      room: 'orca'
    })
    expect(() =>
      store.createRun({
        runId: 'run-1',
        recipeId: 'r',
        contentHash: 'h',
        manifestJson: '{}',
        inputsJson: '{}',
        room: 'orca'
      })
    ).toThrow(/run-1/)
    store.finishRun('run-1', 'done')
    expect(() =>
      store.createRun({
        runId: 'run-1',
        recipeId: 'r',
        contentHash: 'h',
        manifestJson: '{}',
        inputsJson: '{}',
        room: 'orca'
      })
    ).toThrow(/run-1/)
    store.close()
  })

  it('checkpointStep upsert theo (runId, stepId, iteration) — ghi lại thắng', () => {
    const store = createRecipeRunStore(dbPath)
    store.createRun({
      runId: 'run-1',
      recipeId: 'r',
      contentHash: 'h',
      manifestJson: '{}',
      inputsJson: '{}',
      room: 'orca'
    })
    store.checkpointStep({
      runId: 'run-1',
      stepId: 'inspect',
      iteration: 1,
      status: 'done',
      dispatchId: 'd1',
      output: 'v1'
    })
    store.checkpointStep({
      runId: 'run-1',
      stepId: 'inspect',
      iteration: 1,
      status: 'done',
      dispatchId: 'd1',
      output: 'v2'
    })
    const done = store.listDoneSteps('run-1')
    expect(done).toHaveLength(1)
    expect(done[0]).toMatchObject({ stepId: 'inspect', iteration: 1, output: 'v2' })
    store.close()
  })

  it('listDoneSteps chỉ trả step done, sắp theo settledAt rồi stepId', () => {
    const store = createRecipeRunStore(dbPath, { now: () => 1000 })
    store.createRun({
      runId: 'run-1',
      recipeId: 'r',
      contentHash: 'h',
      manifestJson: '{}',
      inputsJson: '{}',
      room: 'orca'
    })
    store.checkpointStep({ runId: 'run-1', stepId: 'b-step', iteration: 1, status: 'done' })
    store.checkpointStep({ runId: 'run-1', stepId: 'a-step', iteration: 1, status: 'done' })
    store.checkpointStep({ runId: 'run-1', stepId: 'c-step', iteration: 1, status: 'failed' })
    expect(store.listDoneSteps('run-1').map((step) => step.stepId)).toEqual(['a-step', 'b-step'])
    store.close()
  })

  it('finishRun ghi status + reason một lần; chạy lại trên run kết thúc thì lỗi', () => {
    const store = createRecipeRunStore(dbPath)
    store.createRun({
      runId: 'run-1',
      recipeId: 'r',
      contentHash: 'h',
      manifestJson: '{}',
      inputsJson: '{}',
      room: 'orca'
    })
    store.finishRun('run-1', 'blocked', 'seat rỗng')
    expect(store.getRun('run-1')).toMatchObject({ status: 'blocked', reason: 'seat rỗng' })
    expect(() => store.finishRun('run-1', 'done')).toThrow(/run-1/)
    expect(() => store.finishRun('run-không-tồn-tại', 'done')).toThrow()
    store.close()
  })

  it('charter upsert theo (room, role); thiếu vai → undefined', () => {
    const store = createRecipeRunStore(dbPath)
    store.setCharter({ room: 'orca', role: 'engineering.implementer', seats: ['dev', 'dev2'] })
    store.setCharter({ room: 'orca', role: 'engineering.implementer', seats: ['dev'] })
    expect(store.getCharter('orca', 'engineering.implementer')).toMatchObject({ seats: ['dev'] })
    expect(store.getCharter('orca', 'verify.gate')).toBeUndefined()
    store.setCharter({ room: 'orca', role: 'verify.gate', seats: ['warden'] })
    expect(store.listCharterSeats('orca').map((c) => c.role)).toEqual([
      'engineering.implementer',
      'verify.gate'
    ])
    expect(store.listCharterSeats('room-trống')).toEqual([])
    store.close()
  })

  it('schema idempotent qua lần mở lại cùng file', () => {
    const store = createRecipeRunStore(dbPath)
    store.createRun({
      runId: 'run-1',
      recipeId: 'r',
      contentHash: 'h',
      manifestJson: '{}',
      inputsJson: '{}',
      room: 'orca'
    })
    store.close()
    const reopened = createRecipeRunStore(dbPath)
    expect(reopened.getRun('run-1')?.status).toBe('running')
    reopened.checkpointStep({ runId: 'run-1', stepId: 's', iteration: 1, status: 'done' })
    reopened.close()
  })
})
