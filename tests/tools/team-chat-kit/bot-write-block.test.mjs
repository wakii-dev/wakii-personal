// bot-write-block guard: spawn node thật với stdin payload PreToolUse giả —
// chặn đúng tool ghi file (exit 2 + thông điệp dispatch worker), cho qua Bash,
// fail-open payload hỏng, WAKII_GUARD_OFF=1 tắt.
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const HOOK = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'config',
  'team-chat-kit',
  'kit',
  'bin',
  'bot-write-block'
)
const MSG = 'Bot không ghi file — soạn spec rồi dispatch worker'

const run = (payload, env = {}) =>
  spawnSync(process.execPath, [HOOK], {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, ...env }
  })

describe('bot-write-block', () => {
  it('Write → exit 2 + thông điệp dispatch worker', () => {
    const r = run({ tool_name: 'Write', tool_input: { file_path: '/tmp/x.ts' } })
    expect(r.status).toBe(2)
    expect(r.stderr).toContain(MSG)
  })

  it('NotebookEdit → exit 2', () => {
    const r = run({ tool_name: 'NotebookEdit', tool_input: { notebook_path: '/tmp/x.ipynb' } })
    expect(r.status).toBe(2)
    expect(r.stderr).toContain(MSG)
  })

  it('Bash → exit 0 (bot cần dispatch qua lệnh)', () => {
    const r = run({
      tool_name: 'Bash',
      tool_input: { command: 'team-orch worker-start --spec-file s.md' }
    })
    expect(r.status).toBe(0)
  })

  it('payload hỏng → fail-open exit 0', () => {
    const r = run('{không phải json')
    expect(r.status).toBe(0)
  })

  it('WAKII_GUARD_OFF=1 → exit 0 dù Write', () => {
    const r = run(
      { tool_name: 'Write', tool_input: { file_path: '/tmp/x.ts' } },
      { WAKII_GUARD_OFF: '1' }
    )
    expect(r.status).toBe(0)
  })

  it('manifest command quote {KIT_BIN} — path space (bot home "Application Support") vỡ arg nếu không quote', () => {
    const manifest = JSON.parse(
      readFileSync(
        join(
          import.meta.dirname,
          '..',
          '..',
          '..',
          'config',
          'team-chat-kit',
          'kit',
          'hooks',
          'bot-write-block.json'
        ),
        'utf8'
      )
    )
    const cmd = manifest.hooks.PreToolUse[0].hooks[0].command
    expect(cmd).toContain('"{KIT_BIN}/bot-write-block"')
  })
})
