#!/usr/bin/env node
// HOI-40 — project-tech trong team-session-brief: project_tech_brief(cwd) in
// khối PROJECT-TECH từ docs/knowledge/*-tech.md; thiếu/rỗng → không in gì.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin', 'team-session-brief')
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1) } }

const call = (cwd) => execFileSync('python3', ['-I', '-c', `
import importlib.util, importlib.machinery
loader = importlib.machinery.SourceFileLoader('tsb', ${JSON.stringify(BIN)})
spec = importlib.util.spec_from_loader('tsb', loader)
m = importlib.util.module_from_spec(spec)
loader.exec_module(m)
m.project_tech_brief(${JSON.stringify(cwd)})
`], { encoding: 'utf8' })

// 1) cwd có file tech → in khối PROJECT-TECH nguyên văn
const root = mkdtempSync(join(tmpdir(), 'tsb-tech-'))
mkdirSync(join(root, 'docs', 'knowledge'), { recursive: true })
writeFileSync(join(root, 'docs', 'knowledge', 'w-tech.md'), 'QUIRK WIEN\n')
let out = call(root)
ok(out.includes('PROJECT-TECH'), 'in tiêu đề khối PROJECT-TECH')
ok(out.includes('QUIRK WIEN'), 'in nội dung file tech nguyên văn')

// 2) cwd không có docs/knowledge → không in gì (không nổ)
out = call(mkdtempSync(join(tmpdir(), 'tsb-tech-empty-')))
ok(out.trim() === '', 'thư mục thiếu docs/knowledge → output rỗng')

rmSync(root, { recursive: true, force: true })
console.log('PASS team-session-brief project-tech 3/3')
