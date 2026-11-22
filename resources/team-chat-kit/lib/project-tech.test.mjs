// HOI-40 — project-tech block loader. Pure fs trên tmpdir + test DoD đọc file
// wakii-ade-tech.md thật của repo (tracked → có ở mọi checkout/worktree).
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { projectTechBlock } from './project-tech.mjs'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..')

function makeProject(files) {
  const root = mkdtempSync(join(tmpdir(), 'proj-tech-'))
  for (const [rel, body] of Object.entries(files)) {
    const p = join(root, rel)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, body)
  }
  return root
}

describe('projectTechBlock — khối PROJECT-TECH cho brief', () => {
  it('ghép các file *-tech.md theo thứ tự alphabet, có tiêu đề khối', () => {
    const root = makeProject({
      'docs/knowledge/b-tech.md': 'QUIRK B\n',
      'docs/knowledge/a-tech.md': 'PATH A',
      'docs/knowledge/notes.md': 'không phải tech',
      'docs/knowledge/c-tech.md': '',
    })
    const block = projectTechBlock(root)
    expect(block).toMatch(/^PROJECT-TECH/)
    const ai = block.indexOf('PATH A')
    const bi = block.indexOf('QUIRK B')
    expect(ai).toBeGreaterThan(-1)
    expect(bi).toBeGreaterThan(ai)
    expect(block).not.toContain('không phải tech')
    rmSync(root, { recursive: true, force: true })
  })

  it('thư mục docs/knowledge thiếu hoặc rỗng → chuỗi rỗng (không nổ)', () => {
    expect(projectTechBlock(makeProject({}))).toBe('')
    expect(projectTechBlock(join(tmpdir(), 'proj-tech-khong-ton-tai-xyz'))).toBe('')
  })
})

describe('DoD HOI-40 — file wakii-ade-tech khởi tạo ≥10 mục, trả lời đúng 3 câu test', () => {
  const body = projectTechBlock(REPO_ROOT)

  it('file tồn tại (tracked) và có ≥10 mục bullet trong khối PROJECT-TECH', () => {
    expect(body).not.toBe('')
    const entries = body.split('\n').filter((l) => l.trim().startsWith('- '))
    expect(entries.length).toBeGreaterThanOrEqual(10)
  })

  it('câu 1 — team-chat.db nằm ở đâu: $ORCA_APP_DATA/team-chat/team-chat.db (đường dẫn chuẩn)', () => {
    expect(body).toContain('$ORCA_APP_DATA/team-chat/team-chat.db')
    expect(body).toContain('mode=ro')
  })

  it('câu 2 — commit wakii có đính Co-Authored-By AI không: KHÔNG', () => {
    expect(body).toMatch(/KHÔNG đính `?Co-Authored-By/)
  })

  it('câu 3 — gh pr cần flag gì: -R wakii-dev/wakii, base wakii-dev', () => {
    expect(body).toContain('-R wakii-dev/wakii')
  })
})
