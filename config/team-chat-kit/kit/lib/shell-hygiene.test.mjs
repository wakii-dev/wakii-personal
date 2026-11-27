import { describe, expect, it } from 'vitest'
import { auditShells } from './shell-hygiene.mjs'

describe('auditShells', () => {
  it('caffeinate trần (không -t) → kill; caffeinate -t N → keep', () => {
    const r = auditShells([
      { pid: 1, command: 'caffeinate -is npm run build' },
      { pid: 2, command: 'caffeinate -t 1800 npm run build' },
    ])
    expect(r[0]).toMatchObject({ kind: 'caffeinate', capped: false, action: 'kill', reason: 'caffeinate khong han' })
    expect(r[1]).toMatchObject({ kind: 'caffeinate', capped: true, action: 'keep' })
  })

  it('watcher bọc timeout N → keep', () => {
    const r = auditShells([{ pid: 3, command: 'timeout 2700 bash -c \'until grep -q DONE; do sleep 60; done\'' }])
    expect(r[0]).toMatchObject({ kind: 'watcher', capped: true, action: 'keep' })
  })

  it('loop while/until + sleep không cap → kill', () => {
    const r = auditShells([{ pid: 4, command: 'bash -c \'until test -f lock; do sleep 30; done\'' }])
    expect(r[0]).toMatchObject({ kind: 'loop', capped: false, action: 'kill', reason: 'loop khong cap' })
  })

  it('watcher --timeout=N dạng flag → keep', () => {
    const r = auditShells([{ pid: 5, command: 'watcher --timeout=900 --path /x' }])
    expect(r[0]).toMatchObject({ kind: 'watcher', capped: true, action: 'keep' })
  })

  it('command lạ → unknown, KHÔNG đề xuất kill', () => {
    const r = auditShells([{ pid: 6, command: 'vim notes.md' }])
    expect(r[0]).toMatchObject({ kind: 'unknown', action: 'keep', reason: 'khong nhan dien' })
  })

  it('tolerant: input rỗng / entry méo → không throw', () => {
    expect(auditShells([])).toEqual([])
    expect(auditShells(undefined)).toEqual([])
    expect(auditShells([{ pid: 7 }])[0]).toMatchObject({ kind: 'unknown', reason: 'khong-co-command' })
  })
})
