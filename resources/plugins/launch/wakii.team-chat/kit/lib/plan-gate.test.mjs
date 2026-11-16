// HOI-56 — plan-gate decision fn: code file chặn khi chưa approved, cho phép khi
// approved; test/docs/.wakii//tmp luôn cho phép; DB lỗi → BLOCK fail-loud.
// Pure logic sống trong plan-gate.mjs — test import trực tiếp (không spawn).
import { describe, expect, it } from 'vitest'
import { CODE_EXTENSIONS, classifyPath, decidePlanGate, isCodeFile } from './plan-gate.mjs'

const TMP = '/tmp/plan-gate-test'

describe('isCodeFile — bảng extension 1 nơi duy nhất', () => {
  it('đủ danh sách theo spec: .ts .tsx .mjs .js .cjs .json .swift .rs .py …', () => {
    for (const ext of ['.ts', '.tsx', '.mjs', '.js', '.cjs', '.json', '.swift', '.rs', '.py']) {
      expect(CODE_EXTENSIONS).toContain(ext)
    }
  })

  it('code ext → true · ext lạ/rỗng → false', () => {
    expect(isCodeFile('/repo/src/main.ts')).toBe(true)
    expect(isCodeFile('/repo/kit/bin/team-chat')).toBe(true) // extensionless bin = code (sửa được behavior)
    expect(isCodeFile('/repo/README.md')).toBe(false)
    expect(isCodeFile('/repo/docs/design.wakii')).toBe(false)
    expect(isCodeFile('/repo/assets/logo.png')).toBe(false)
  })

  it('extensionless script file (bash/python không đuôi) vẫn là code — hook payload phải tự khai', () => {
    // isCodeFile chỉ nhìn extension; file không đuôi quyết qua classifyPath ext=''
    // → KHÔNG phải exempt → rơi vào nhánh block (mặc định an toàn).
    expect(classifyPath('/repo/kit/bin/team-chat', { tmpdir: TMP })).toBe('code')
  })
})

describe('classifyPath — exempt: test/spec/docs/.wakii//tmp', () => {
  it('*.test.* và *.spec.* luôn exempt (TDD: test trước không cần gate)', () => {
    expect(classifyPath('/repo/src/foo.test.ts', { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath('/repo/src/foo.test.mjs', { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath('/repo/tests/bar.spec.tsx', { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath('/repo/e2e/x.spec.js', { tmpdir: TMP })).toBe('exempt')
  })

  it('.md docs và .wakii mindmap exempt', () => {
    expect(classifyPath('/repo/docs/superpowers/specs/design.md', { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath('/repo/docs/mindmap.wakii', { tmpdir: TMP })).toBe('exempt')
  })

  it('file trong /tmp và tmpdir hệ thống exempt (evidence + fixture)', () => {
    expect(classifyPath('/tmp/evidence/out.json', { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath(`${TMP}/x/data.json`, { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath('/var/folders/ab/T/fixture.json', { tmpdir: '/var/folders/ab/T' })).toBe('exempt')
  })

  it('code file thường → code', () => {
    expect(classifyPath('/repo/src/app.ts', { tmpdir: TMP })).toBe('code')
    expect(classifyPath('/repo/package.json', { tmpdir: TMP })).toBe('code')
    expect(classifyPath('/repo/kit/lib/team-db.mjs', { tmpdir: TMP })).toBe('code')
  })

  it('trap: *.test.* chỉ exempt đúng tên — production.test-util.ts (không đuôi test trước ext) vẫn code', () => {
    // *.test.* = tên file chứa ".test." TRƯỚC extension cuối; 'test-util' không match.
    expect(classifyPath('/repo/src/prod.test-util.ts', { tmpdir: TMP })).toBe('code')
  })

  it('P2-1: file non-code (ảnh/binary, ext ngoài bảng) → exempt — bảng extension phải sống trong decision path', () => {
    expect(classifyPath('/repo/assets/logo.png', { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath('/repo/data/blob.bin', { tmpdir: TMP })).toBe('exempt')
    expect(classifyPath('/repo/media/clip.mp4', { tmpdir: TMP })).toBe('exempt')
  })
})

describe('decidePlanGate — quyết block/allow', () => {
  it('code file + gate chưa approved (pending) → BLOCK kèm hướng dẫn team-chat plan', () => {
    const r = decidePlanGate({ filePath: '/repo/src/app.ts', gateStatus: 'pending', tmpdir: TMP })
    expect(r.decision).toBe('block')
    expect(r.reason).toContain('team-chat plan')
  })

  it('code file + không có gate nào → BLOCK (mặc định an toàn)', () => {
    const r = decidePlanGate({ filePath: '/repo/src/app.ts', gateStatus: null, tmpdir: TMP })
    expect(r.decision).toBe('block')
  })

  it('code file + gate approved → ALLOW', () => {
    const r = decidePlanGate({ filePath: '/repo/src/app.ts', gateStatus: 'approved', tmpdir: TMP })
    expect(r.decision).toBe('allow')
  })

  it('P2-4: gate approved + file NGOÀI worktree → BLOCK kèm lý do (chống ghi chéo worktree)', () => {
    const r = decidePlanGate({ filePath: '/elsewhere/other/src/app.ts', gateStatus: 'approved', worktree: '/repo', resolvedFilePath: '/elsewhere/other/src/app.ts', tmpdir: TMP })
    expect(r.decision).toBe('block')
    expect(r.reason).toContain('ngoài worktree')
    expect(r.reason).toContain('/repo')
  })

  it('P2-4: gate approved + file TRONG worktree → vẫn ALLOW', () => {
    const r = decidePlanGate({ filePath: '/repo/src/app.ts', gateStatus: 'approved', worktree: '/repo', resolvedFilePath: '/repo/src/app.ts', tmpdir: TMP })
    expect(r.decision).toBe('allow')
  })

  it('P2-4: không truyền worktree (caller cũ) → hành vi cũ giữ nguyên ALLOW', () => {
    const r = decidePlanGate({ filePath: '/anywhere/src/app.ts', gateStatus: 'approved', tmpdir: TMP })
    expect(r.decision).toBe('allow')
  })

  it('exempt file (test/docs/tmp) luôn ALLOW kể cả khi chưa approved', () => {
    for (const f of ['/repo/src/foo.test.ts', '/repo/docs/note.md', '/repo/docs/m.wakii', `${TMP}/e.json`]) {
      expect(decidePlanGate({ filePath: f, gateStatus: null, tmpdir: TMP }).decision).toBe('allow')
    }
  })

  it('DB lỗi → BLOCK fail-loud (không fail-open), reason nêu lỗi DB', () => {
    const r = decidePlanGate({ filePath: '/repo/src/app.ts', gateStatus: null, dbError: 'SQLITE_BUSY', tmpdir: TMP })
    expect(r.decision).toBe('block')
    expect(r.reason).toContain('SQLITE_BUSY')
  })

  it('DB lỗi nhưng file exempt → vẫn ALLOW (không chặn nhầm test/docs)', () => {
    const r = decidePlanGate({ filePath: '/repo/src/foo.test.ts', gateStatus: null, dbError: 'SQLITE_BUSY', tmpdir: TMP })
    expect(r.decision).toBe('allow')
  })

  it('block message kèm gate id khi có — captain đối chiếu nhanh', () => {
    const r = decidePlanGate({ filePath: '/repo/src/app.ts', gateStatus: 'pending', gateId: 'pg-1', tmpdir: TMP })
    expect(r.reason).toContain('pg-1')
  })
})
