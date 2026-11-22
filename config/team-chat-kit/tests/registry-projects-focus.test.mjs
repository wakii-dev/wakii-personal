#!/usr/bin/env node
// HOI-59 — resolveProjectsFocus: currentPath room list phải follow worktree
// CEO select qua workspace.readContext, KHÔNG fallback "terminal ồn nhất"
// khi focus worktree không có terminal (bug room load nhầm 10/11).
// Chạy: node tests/registry-projects-focus.test.mjs  (hoặc vitest — dual shim)
import assert from 'node:assert/strict'

// Dual runner: vitest cấm process.exit và không thấy suite node:test — chọn
// runner theo môi trường để cả `node` lẫn gate vitest đều chạy được.
const { test } = process.env.VITEST ? await import('vitest') : await import('node:test')
import { resolveProjectsFocus } from '../lib/projects-focus.mjs'

test('S1: ctx.path có → currentPath = path, dù KHÔNG terminal nào (không fallback ồn-nhất)', () => {
  const r = resolveProjectsFocus(
    { path: '/h/orca/workspaces/main/repo', terminals: [] },
    []
  )
  assert.equal(r.currentPath, '/h/orca/workspaces/main/repo')
  assert.equal(r.current, 'main')
})

test('S2: ctx.path thắng cả khi terminal focus nằm worktree khác', () => {
  const r = resolveProjectsFocus(
    { path: '/h/orca/workspaces/alpha/app', terminals: [{ id: 't1' }] },
    [{ handle: 't1', worktreePath: '/h/orca/workspaces/beta/app', lastOutputAt: 999 }]
  )
  assert.equal(r.currentPath, '/h/orca/workspaces/alpha/app')
  assert.equal(r.current, 'alpha')
})

test('S3: ctx.path rỗng → fallback terminal focus theo handle', () => {
  const r = resolveProjectsFocus(
    { path: '', terminals: [{ id: 'h1' }] },
    [{ handle: 'h1', worktreePath: '/h/orca/workspaces/gamma/app' }]
  )
  assert.equal(r.currentPath, '/h/orca/workspaces/gamma/app')
  assert.equal(r.current, 'gamma')
})

test('S4: ctx.path rỗng + focus không match handle/title → fallback loudest lastOutputAt', () => {
  const r = resolveProjectsFocus(
    { path: '', terminals: [{ id: 'zz' }] },
    [
      { handle: 'a', worktreePath: '/h/orca/workspaces/quiet/app', lastOutputAt: 1 },
      { handle: 'b', worktreePath: '/h/orca/workspaces/loud/app', lastOutputAt: 500 }
    ]
  )
  assert.equal(r.currentPath, '/h/orca/workspaces/loud/app')
  assert.equal(r.current, 'loud')
})

test('S5: path Windows backslash chuẩn hoá + name theo /workspaces/', () => {
  const r = resolveProjectsFocus(
    { path: 'C:\\u\\orca\\workspaces\\Main X\\repo' },
    []
  )
  assert.equal(r.currentPath, 'C:/u/orca/workspaces/Main X/repo')
  assert.equal(r.current, 'Main X')
})

test('S6: path không /workspaces/ → name = leaf cuối', () => {
  const r = resolveProjectsFocus({ path: '/h/bare-repo' }, [])
  assert.equal(r.current, 'bare-repo')
  assert.equal(r.currentPath, '/h/bare-repo')
})

test('S7: không ctx, terms rỗng → current rỗng (panel tự xử)', () => {
  const r = resolveProjectsFocus(null, [])
  assert.deepEqual(r, { current: '', currentPath: '' })
})

test('S8: ctx.path relative/kỳ dị → KHÔNG dùng, rơi fallback terminal', () => {
  const r = resolveProjectsFocus(
    { path: 'not-absolute', terminals: [{ id: 'h9' }] },
    [{ handle: 'h9', worktreePath: '/h/orca/workspaces/good/app' }]
  )
  assert.equal(r.currentPath, '/h/orca/workspaces/good/app')
})
