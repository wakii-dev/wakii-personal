// BO-002B — decideDispatch policy tests: mock DependencyResult object literal
// (không gọi reader thật — policy thuần, contract từ BO-002A dependency-contract.mjs).
import { describe, expect, it } from 'vitest'
// @ts-expect-error .mjs không có type — pattern test khác trong lib
import { decideDispatch } from './dependency-policy.mjs'

const NOT_REQUIRED = { state: 'not_required' }
const KNOWN_CLEAN = { state: 'known', blockers: [], checkedAt: 1000 }
const KNOWN_BLOCKED = { state: 'known', blockers: ['HOI-40', 'HOI-42'], checkedAt: 1000 }
const UNKNOWN = { state: 'unknown', reason: 'linear unreadable for HOI-50', checkedAt: 1000 }

describe('decideDispatch — company_strict (default, fail-closed)', () => {
  it('not_required → allow', () => {
    expect(decideDispatch(NOT_REQUIRED)).toEqual({
      allow: true,
      reason: 'company_strict allow: not_required'
    })
  })

  it('known không blocker → allow', () => {
    expect(decideDispatch(KNOWN_CLEAN)).toEqual({
      allow: true,
      reason: 'company_strict allow: known, no active blockers'
    })
  })

  it('known có blocker → deny, reason liệt kê blocker id', () => {
    const d = decideDispatch(KNOWN_BLOCKED)
    expect(d.allow).toBe(false)
    expect(d.reason).toContain('HOI-40')
    expect(d.reason).toContain('HOI-42')
    expect(d.reason).toContain('company_strict deny')
  })

  it('unknown → DENY (AC: unknown không dispatch ở Company strict)', () => {
    const d = decideDispatch(UNKNOWN)
    expect(d.allow).toBe(false)
    expect(d.reason).toContain('linear unreadable for HOI-50')
  })

  it('shape lạ (thiếu state / state lạ / known thiếu blockers / unknown thiếu reason) → deny fail-closed', () => {
    expect(decideDispatch(null).allow).toBe(false)
    expect(decideDispatch(undefined).allow).toBe(false)
    expect(decideDispatch('not_required').allow).toBe(false)
    expect(decideDispatch({ state: 'weird' }).allow).toBe(false)
    expect(decideDispatch({ state: 'known', checkedAt: 1 }).allow).toBe(false)
    expect(decideDispatch({ state: 'unknown', checkedAt: 1 }).allow).toBe(false)
    expect(decideDispatch({ state: 'known', blockers: 'HOI-40', checkedAt: 1 }).allow).toBe(false)
  })

  it('mode rõ ràng company_strict hành xử như default', () => {
    expect(decideDispatch(UNKNOWN, { mode: 'company_strict' }).allow).toBe(false)
    expect(decideDispatch(KNOWN_BLOCKED, { mode: 'company_strict' }).allow).toBe(false)
  })
})

describe('decideDispatch — legacy (fail-open nguyên trạng §18.4)', () => {
  it('unknown vẫn allow (fail-open), reason ghi legacy + nguyên nhân', () => {
    const d = decideDispatch(UNKNOWN, { mode: 'legacy' })
    expect(d.allow).toBe(true)
    expect(d.reason).toContain('legacy fail-open')
    expect(d.reason).toContain('linear unreadable for HOI-50')
  })

  it('known có blocker vẫn allow (legacy không chặn)', () => {
    const d = decideDispatch(KNOWN_BLOCKED, { mode: 'legacy' })
    expect(d.allow).toBe(true)
    expect(d.reason).toContain('HOI-40')
    expect(d.reason).toContain('legacy fail-open')
  })

  it('shape lạ vẫn allow (fail-open không đoán shape)', () => {
    expect(decideDispatch(null, { mode: 'legacy' }).allow).toBe(true)
    expect(decideDispatch(undefined, { mode: 'legacy' }).allow).toBe(true)
    expect(decideDispatch({ state: 'weird' }, { mode: 'legacy' }).allow).toBe(true)
    expect(decideDispatch('garbage', { mode: 'legacy' }).allow).toBe(true)
  })

  it('not_required / known sạch allow như thường', () => {
    expect(decideDispatch(NOT_REQUIRED, { mode: 'legacy' }).allow).toBe(true)
    expect(decideDispatch(KNOWN_CLEAN, { mode: 'legacy' }).allow).toBe(true)
  })
})
