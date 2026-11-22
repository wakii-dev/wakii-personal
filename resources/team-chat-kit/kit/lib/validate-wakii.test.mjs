import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateWakiiFile, validateWakiiMindmap } from './validate-wakii.mjs'

const SCHEMA_FILE = resolve(
  fileURLToPath(new URL('../../../../../../docs/superpowers/mindmaps/team-chat-db-schema.wakii', import.meta.url)),
)

const VALID = {
  wakiiMindmap: 1,
  meta: { story: 's', generatedAt: '2026-11-10T00:00:00Z', generator: 'test' },
  nodes: [
    { id: 'epic', kind: 'epic', title: 'root' },
    { id: 'a', kind: 'sf', title: 'A', state: 'done' },
    { id: 'f', kind: 'file', title: 'F', path: 'src/x.ts' },
    { id: 'st', kind: 'step', title: 'S', detail: 'một câu cơ chế' },
  ],
  edges: [
    { from: 'epic', to: 'a', rel: 'contains' },
    { from: 'a', to: 'f', rel: 'writes' },
  ],
  evidence: [{ node: 'a', summary: 'x', ref: 'report-1' }],
}

describe('validateWakiiMindmap', () => {
  it('PASS schema đúng', () => {
    expect(validateWakiiMindmap(VALID)).toEqual({ ok: true, errors: [] })
  })

  it('PASS file team-chat-db-schema.wakii hiện hành (fixture thật)', () => {
    const res = validateWakiiFile(SCHEMA_FILE)
    expect(res.errors).toEqual([])
    expect(res.ok).toBe(true)
  })

  it('FAIL thiếu edge rel', () => {
    const bad = { ...VALID, edges: [{ from: 'epic', to: 'a' }] }
    const res = validateWakiiMindmap(bad)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('rel'))).toBe(true)
  })

  it('FAIL root id sai (thiếu epic)', () => {
    const bad = {
      ...VALID,
      nodes: VALID.nodes.filter((n) => n.id !== 'epic').map((n, i) => (i === 0 ? { ...n, id: 'root-x' } : n)),
      edges: VALID.edges.map((e) => ({ ...e, from: e.from === 'epic' ? 'root-x' : e.from })),
    }
    const res = validateWakiiMindmap(bad)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes("id='epic'"))).toBe(true)
  })

  it('FAIL edge trỏ id không tồn tại', () => {
    const bad = { ...VALID, edges: [...VALID.edges, { from: 'ghost', to: 'a', rel: 'contains' }] }
    const res = validateWakiiMindmap(bad)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes("'ghost'"))).toBe(true)
  })

  it('FAIL state sai enum', () => {
    const bad = { ...VALID, nodes: VALID.nodes.map((n) => (n.id === 'a' ? { ...n, state: 'finished' } : n)) }
    const res = validateWakiiMindmap(bad)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes("state 'finished'"))).toBe(true)
  })

  it('FAIL trùng node id', () => {
    const bad = { ...VALID, nodes: [...VALID.nodes, { id: 'a', kind: 'task', title: 'dup' }] }
    const res = validateWakiiMindmap(bad)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes("trùng: 'a'"))).toBe(true)
  })

  it('FAIL kind=file thiếu path', () => {
    const bad = { ...VALID, nodes: VALID.nodes.map((n) => (n.id === 'f' ? { ...n, path: undefined } : n)) }
    const res = validateWakiiMindmap(bad)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('kind=file cần path'))).toBe(true)
  })

  it('FAIL meta thiếu generator', () => {
    const bad = { ...VALID, meta: { story: 's', generatedAt: 'x' } }
    const res = validateWakiiMindmap(bad)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('meta.generator'))).toBe(true)
  })
})

describe('validateWakiiFile', () => {
  it('FAIL JSON lỗi / file thiếu', () => {
    expect(validateWakiiFile('/nonexistent/x.wakii').ok).toBe(false)
    const dir = mkdtempSync(join(tmpdir(), 'validate-wakii-'))
    const p = join(dir, 'bad.wakii')
    writeFileSync(p, '{not json')
    expect(validateWakiiFile(p).errors[0]).toContain('parse JSON fail')
    rmSync(dir, { recursive: true, force: true })
  })
})
