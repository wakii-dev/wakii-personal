// HOI-40 — Nhớ kỹ thuật theo project: khối PROJECT-TECH cho brief worker mới
// + captain mới. Nguồn: docs/knowledge/*-tech.md của cwd (worktree/repo — file
// tracked, mọi worktree có). Pure lib, không deps; missing dir/file → ''.
// Dedupe là việc biên tập ở file nguồn, loader in nguyên văn.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const TECH_DIR = join('docs', 'knowledge')

export function projectTechBlock(cwd = process.cwd()) {
  let names = []
  try {
    names = readdirSync(join(cwd, TECH_DIR))
      .filter((n) => n.endsWith('-tech.md'))
      .sort()
  } catch {
    return ''
  }
  const bodies = []
  for (const n of names) {
    try {
      const body = readFileSync(join(cwd, TECH_DIR, n), 'utf8').trim()
      if (body) {
        bodies.push(body)
      }
    } catch {
      /* file biến mất giữa chừng → bỏ qua */
    }
  }
  if (!bodies.length) {
    return ''
  }
  return `PROJECT-TECH (trạng thái kỹ thuật dài hạn theo project — nạp hết, KHÔNG tra lại):\n${bodies.join('\n\n')}`
}
