import { describe, it, expect } from 'vitest'
import { checkBrief } from './brief-quality.mjs'

const GOOD_BRIEF =
  'HOI-33 slice 1 — brief quality gate. Worktree /Users/hoivu/orca/workspaces/orca/hoi-33-briefgate. ' +
  'Deadline 30 phút. KHÔNG commit, KHÔNG đụng panel. DONE vào room trước khi end turn.'

describe('checkBrief', () => {
  it('brief đủ 4 mục → ok', () => {
    expect(checkBrief(GOOD_BRIEF)).toEqual({ ok: true, missing: [] })
  })

  it('thiếu worktree (không path absolute) → missing worktree', () => {
    const b = 'Deadline 30 phút. KHÔNG commit. DONE trước end turn.'
    expect(checkBrief(b)).toEqual({ ok: false, missing: ['worktree'] })
  })

  it('thiếu deadline → missing deadline', () => {
    const b = 'Worktree /Users/hoivu/x. KHÔNG commit. DONE trước end turn.'
    expect(checkBrief(b)).toEqual({ ok: false, missing: ['deadline'] })
  })

  it('thiếu phạm vi cấm (không chữ KHÔNG) → missing phamvi', () => {
    const b = 'Worktree /Users/hoivu/x. Deadline 30 phút. DONE trước end turn.'
    expect(checkBrief(b)).toEqual({ ok: false, missing: ['phamvi'] })
  })

  it('thiếu DONE-first → missing done-first', () => {
    const b = 'Worktree /Users/hoivu/x. Deadline 30 phút. KHÔNG commit.'
    expect(checkBrief(b)).toEqual({ ok: false, missing: ['done-first'] })
  })

  it('brief rỗng → đủ 4 mã', () => {
    expect(checkBrief('')).toEqual({
      ok: false,
      missing: ['worktree', 'deadline', 'phamvi', 'done-first'],
    })
    expect(checkBrief(undefined)).toEqual({
      ok: false,
      missing: ['worktree', 'deadline', 'phamvi', 'done-first'],
    })
  })

  it('2 lỗi cùng lúc → đúng 2 mã', () => {
    const b = 'Worktree /Users/hoivu/x. Làm gọn nhé.'
    expect(checkBrief(b)).toEqual({ ok: false, missing: ['deadline', 'phamvi', 'done-first'] })
  })

  it('deadline dạng số + phút không dấu cách vẫn nhận', () => {
    const b = 'Worktree /Users/hoivu/x. Deadline:45phút. KHÔNG scope creep. DONE vào room trước end turn.'
    expect(checkBrief(b).ok).toBe(true)
  })
})
