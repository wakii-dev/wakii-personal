#!/usr/bin/env node
// GH#235 — worker pane DONE không emit --lesson: brief phải nhắc done kèm
// --lesson + --ticket ở CẢ 2 nhánh gate (open/closed). Hook SessionEnd chỉ
// print REMIND mà stdout không tới model — remind phải nằm trong brief.
// RED trước khi có lesson_remind.
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin', 'team-session-brief')
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1) } }

const callFn = () => execFileSync('python3', ['-I', '-c', `
import importlib.util, importlib.machinery
loader = importlib.machinery.SourceFileLoader('tsb', ${JSON.stringify(BIN)})
spec = importlib.util.spec_from_loader('tsb', loader)
m = importlib.util.module_from_spec(spec)
loader.exec_module(m)
m.lesson_remind()
`], { encoding: 'utf8' })

const out = callFn()
ok(out.includes('--lesson'), 'remind nhắc flag --lesson')
ok(out.includes('--ticket'), 'remind nhắc flag --ticket (provenance)')
ok(out.toLowerCase().includes('done'), 'remind gắn với lệnh done')

console.log('PASS team-session-brief lesson-remind 3/3')
