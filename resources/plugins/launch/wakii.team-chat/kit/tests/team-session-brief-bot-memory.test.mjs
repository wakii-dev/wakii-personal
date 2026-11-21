#!/usr/bin/env node
// Worker memory 2 chiều S1 — team-session-brief inject SOUL + MEMORY của bot
// cùng tên vào brief: bot tồn tại → khối '## Bot memory (<name>)'; thiếu → skip
// sạch (không folder ma); root theo rule botsRootFolder (ORCA_APP_DATA lệch →
// <env>/bots); flag --bot-memory in đúng khối cho team-orch BRIEF fallback.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin', 'team-session-brief')
const ok = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1) } }

const callFn = (home, envAppData, name) => execFileSync('python3', ['-I', '-c', `
import importlib.util, importlib.machinery
loader = importlib.machinery.SourceFileLoader('tsb', ${JSON.stringify(BIN)})
spec = importlib.util.spec_from_loader('tsb', loader)
m = importlib.util.module_from_spec(spec)
loader.exec_module(m)
m.bot_memory_brief(${JSON.stringify(name)})
`], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, ORCA_APP_DATA: envAppData || '' } })

// 1) bot tồn tại (root mặc định darwin = ~/.orca/bots qua HOME fake) → in khối
const home1 = mkdtempSync(join(tmpdir(), 'tsb-bm-'))
mkdirSync(join(home1, '.orca', 'bots', 'smith', 'memory'), { recursive: true })
writeFileSync(join(home1, '.orca', 'bots', 'smith', 'SOUL.md'), 'TÔI LÀ SMITH BE-DEV\n')
const memLines = Array.from({ length: 45 }, (_, i) => `- fact dòng ${i + 1}`)
writeFileSync(join(home1, '.orca', 'bots', 'smith', 'MEMORY.md'), memLines.join('\n') + '\n')
let out = callFn(home1, '', 'smith')
ok(out.includes('## Bot memory (smith)'), 'in header khối bot memory')
ok(out.includes('TÔI LÀ SMITH BE-DEV'), 'SOUL.md nguyên văn')
ok(out.includes('- fact dòng 40'), 'MEMORY.md trong cap 40 dòng đầu')
ok(!out.includes('- fact dòng 41'), 'MEMORY.md vượt 40 dòng bị cắt')

// 2) không có bot cùng tên → skip sạch, không in gì
out = callFn(home1, '', 'ghost')
ok(out.trim() === '', 'bot thiếu → output rỗng (skip exit 0)')

// 3) ORCA_APP_DATA lệch profile chuẩn → root <env>/bots (dev/isolated)
const appDev = mkdtempSync(join(tmpdir(), 'tsb-bm-dev-'))
mkdirSync(join(appDev, 'bots', 'weaver', 'memory'), { recursive: true })
writeFileSync(join(appDev, 'bots', 'weaver', 'SOUL.md'), 'WEAVER FE\n')
out = callFn(mkdtempSync(join(tmpdir(), 'tsb-bm-h2-')), appDev, 'weaver')
ok(out.includes('## Bot memory (weaver)') && out.includes('WEAVER FE'), 'dev appdata → <env>/bots/weaver')

// 4) flag --bot-memory — in đúng khối (team-orch BRIEF fallback dùng chung helper)
const r = spawnSync('python3', ['-I', BIN, '--bot-memory', 'smith'],
  { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home1, ORCA_APP_DATA: '' } })
ok(r.status === 0, '--bot-memory exit 0')
ok((r.stdout || '').includes('## Bot memory (smith)'), '--bot-memory in khối')

console.log('PASS team-session-brief bot-memory 6/6')
