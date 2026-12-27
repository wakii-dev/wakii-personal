// HOI-46 TASK B2 — test quality gate: (a) test file/lý do bỏ qua, (b) file rác,
// (c) ngưỡng diff. Pure — KHÔNG gọi gh/network.
import { describe, expect, it } from 'vitest'
import { parseDiffFiles, isTestFile, findJunkFiles, runQualityGate, buildGateFailText } from './autonomy-quality-gate.mjs'

const DIFF_WITH_TEST = [
  'diff --git a/src/x.mjs b/src/x.mjs',
  '--- a/src/x.mjs',
  '+++ b/src/x.mjs',
  '@@ -1,2 +1,3 @@',
  'diff --git a/src/x.test.mjs b/src/x.test.mjs',
  '--- /dev/null',
  '+++ b/src/x.test.mjs',
  '+export {}',
].join('\n')

const DIFF_NO_TEST = [
  'diff --git a/src/x.mjs b/src/x.mjs',
  '--- a/src/x.mjs',
  '+++ b/src/x.mjs',
  '@@ -1,2 +1,3 @@',
  '+export {}',
].join('\n')

describe('parseDiffFiles — tên file từ unified diff', () => {
  it('lấy +++ b/<path>, bỏ /dev/null, dedupe', () => {
    expect(parseDiffFiles(DIFF_WITH_TEST)).toEqual(['src/x.mjs', 'src/x.test.mjs'])
  })

  it('diff rỗng → []', () => {
    expect(parseDiffFiles('')).toEqual([])
    expect(parseDiffFiles(null)).toEqual([])
  })
})

describe('isTestFile — nhận diện test file', () => {
  it('.test.mjs/.spec.ts + __tests__/ + tests/ dir', () => {
    expect(isTestFile('src/x.test.mjs')).toBe(true)
    expect(isTestFile('src/x.spec.ts')).toBe(true)
    expect(isTestFile('src/__tests__/x.mjs')).toBe(true)
    expect(isTestFile('kit/tests/x.test.sh')).toBe(true)
  })

  it('file thường → false', () => {
    expect(isTestFile('src/x.mjs')).toBe(false)
    expect(isTestFile('tests-fixtures.md')).toBe(false)
  })
})

describe('findJunkFiles — file rác', () => {
  it('bắt __pycache__/, .pyc, .DS_Store', () => {
    expect(findJunkFiles(['a/__pycache__/m.pyc', 'b.pyc', '.DS_Store', 'src/x.mjs', 'deep/.DS_Store']))
      .toEqual(['a/__pycache__/m.pyc', 'b.pyc', '.DS_Store', 'deep/.DS_Store'])
  })
})

describe('runQualityGate — 3 check', () => {
  it('diff có test file + sạch + nhỏ → pass', () => {
    const r = runQualityGate({ diffText: DIFF_WITH_TEST })
    expect(r.pass).toBe(true)
    expect(r.failures).toEqual([])
  })

  it('(a) không test file + không lý do → fail check test-file', () => {
    const r = runQualityGate({ diffText: DIFF_NO_TEST })
    expect(r.pass).toBe(false)
    expect(r.failures.map((f) => f.check)).toEqual(['test-file'])
  })

  it('(a) lý do bỏ qua → pass dù không test file', () => {
    const r = runQualityGate({ diffText: DIFF_NO_TEST, skipTestReason: 'docs-only change' })
    expect(r.pass).toBe(true)
  })

  it('(b) file rác → fail check junk-files', () => {
    const diff = `${DIFF_WITH_TEST  }\n+++ b/.DS_Store`
    const r = runQualityGate({ diffText: diff })
    expect(r.pass).toBe(false)
    expect(r.failures.map((f) => f.check)).toEqual(['junk-files'])
  })

  it('(c) diff vượt ngưỡng → fail check diff-size; dưới ngưỡng → pass', () => {
    const big = Array.from({ length: 11 }, () => '+x').join('\n')
    expect(runQualityGate({ diffText: big, maxChangedLines: 10 }).failures.map((f) => f.check)).toEqual(['test-file', 'diff-size'])
    expect(runQualityGate({ diffText: big, maxChangedLines: 12, skipTestReason: 'x' }).pass).toBe(true)
  })
})

describe('buildGateFailText — tin ⚠️ nêu đủ mục fail', () => {
  it('liệt kê check + detail', () => {
    const text = buildGateFailText({ identifier: 'WAK-101' }, [
      { check: 'test-file', detail: 'không có test' },
      { check: 'junk-files', detail: '.DS_Store' },
    ])
    expect(text).toContain('⚠️')
    expect(text).toContain('WAK-101')
    expect(text).toContain('test-file: không có test')
    expect(text).toContain('junk-files: .DS_Store')
  })
})
