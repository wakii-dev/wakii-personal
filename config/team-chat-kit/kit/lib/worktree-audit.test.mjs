import { describe, expect, it } from 'vitest'
import { auditWorktrees } from './worktree-audit.mjs'

const WT = (path, branch = `autonomy/${path.split('/').pop()}`) => ({ path, branch })

describe('auditWorktrees', () => {
  it('tên chuẩn + worker sống → keep', () => {
    const r = auditWorktrees([WT('/wt/hoi-47-discipline')], {
      workers: [{ name: 'weaver', worktree: '/wt/hoi-47-discipline', alive: true }],
    })
    expect(r.cleanup).toEqual([])
    expect(r.keep).toHaveLength(1)
    expect(r.keep[0].name).toBe('hoi-47-discipline')
  })

  it('tên không chuẩn `hoi-<id>-*` → flag ten-khong-chuan', () => {
    const r = auditWorktrees([WT('/wt/tmp'), WT('/wt/wip-fix')], {
      workers: [{ name: 'weaver', worktree: '/wt/tmp', alive: true }],
    })
    expect(r.cleanup).toHaveLength(2)
    expect(r.cleanup.every((e) => e.reason === 'ten-khong-chuan')).toBe(true)
  })

  it('tên chuẩn nhưng không worker sống → flag khong-worker-song', () => {
    const r = auditWorktrees([WT('/wt/hoi-47-discipline')], {
      workers: [{ name: 'weaver', worktree: '/wt/hoi-47-discipline', alive: false }],
    })
    expect(r.cleanup).toEqual([
      { path: '/wt/hoi-47-discipline', branch: 'autonomy/hoi-47-discipline', name: 'hoi-47-discipline', reason: 'khong-worker-song' },
    ])
  })

  it('worktree chính (mainPath) luôn keep dù tên khác pattern', () => {
    const r = auditWorktrees([WT('/repo/main', null)], { mainPath: '/repo/main', workers: [] })
    expect(r.cleanup).toEqual([])
    expect(r.keep[0].path).toBe('/repo/main')
  })

  it('worker match theo basename worktree hoặc branch', () => {
    const r = auditWorktrees([WT('/grid/ghes-2/hoi-46-group-b', 'autonomy/hoi-46-group-b')], {
      workers: [
        { name: 'smith', worktree: '/grid/ghes-2/hoi-46-group-b', alive: true },
        { name: 'other', worktree: '/grid/ghes-3/hoi-45-x', alive: true, branch: 'autonomy/hoi-46-group-b' },
      ],
    })
    expect(r.cleanup).toEqual([])
    expect(r.keep).toHaveLength(1)
  })

  it('tolerant: list rỗng / entry thiếu path / không workers → không throw', () => {
    expect(auditWorktrees([], { workers: [] })).toEqual({ cleanup: [], keep: [] })
    expect(auditWorktrees([{ head: 'abc' }, null], {})).toEqual({ cleanup: [], keep: [] })
    expect(auditWorktrees(undefined, undefined)).toEqual({ cleanup: [], keep: [] })
  })

  it('namePattern tùy chỉnh mở rộng cho nhánh story/sync', () => {
    const r = auditWorktrees([WT('/wt/local5-sf1')], {
      namePattern: /^(hoi-\d+-|local\d+-sf\d+)[\w.-]*$/,
      workers: [{ name: 'w', worktree: '/wt/local5-sf1', alive: true }],
    })
    expect(r.cleanup).toEqual([])
  })
})
