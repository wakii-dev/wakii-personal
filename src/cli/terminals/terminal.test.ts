import { afterEach, describe, expect, it, vi } from 'vitest'
import { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'
import type { CliStatusResult } from '../../shared/remote-runtime/session-graph/runtime-session-contracts'
import '../../shared/remote-runtime/protocol/protocol-version'
import { TERMINAL_PROMPT_DELIVERY_RUNTIME_CAPABILITY } from '../../shared/terminal/runtime-policy/terminal-runtime-capabilities'
import { TERMINAL_HANDLERS } from './terminal'

const ORIGINAL_EXIT_CODE = process.exitCode

function terminalClient(
  call: RuntimeClient['call'],
  runtime?: CliStatusResult['runtime']
): RuntimeClient {
  const client = new RuntimeClient('/tmp/orca-terminal-test', 60_000, null, null)
  vi.spyOn(client, 'call').mockImplementation(call)
  if (runtime) {
    vi.spyOn(client, 'getCliStatus').mockResolvedValue({
      id: 'status',
      ok: true,
      result: {
        app: { running: runtime.reachable, pid: runtime.reachable ? 123 : null },
        runtime,
        graph: { state: runtime.reachable ? 'ready' : 'not_running' }
      },
      _meta: { runtimeId: runtime.runtimeId ?? 'none' }
    })
  }
  return client
}

describe('terminal send CLI', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    process.exitCode = ORIGINAL_EXIT_CODE
  })

  it('fails closed when the host downgrades after the prompt capability preflight', async () => {
    const response = {
      result: { send: { handle: 'term-1', accepted: true, bytesWritten: 8 } },
      _meta: { runtimeId: 'old-runtime-after-restart' }
    }
    const call = vi
      .fn()
      .mockImplementation((method: string) =>
        method === 'terminal.list'
          ? Promise.resolve({ result: { terminals: [{ handle: 'term-1' }] } })
          : Promise.resolve(response)
      )
    const client = terminalClient(call, {
      state: 'ready',
      reachable: true,
      runtimeId: 'new-runtime-before-restart',
      capabilities: [TERMINAL_PROMPT_DELIVERY_RUNTIME_CAPABILITY]
    })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    const error = await TERMINAL_HANDLERS['terminal send']({
      flags: new Map<string, string | true>([
        ['terminal', 'term-1'],
        ['text', 'continue'],
        ['enter', true],
        ['retry-request', '11111111-1111-4111-8111-111111111111'],
        ['wait-submit', '3']
      ]),
      client,
      cwd: '/tmp/worktree',
      json: true
    })
      .then(() => undefined)
      .catch((caught: unknown) => caught)

    expect(call).toHaveBeenCalledWith(
      'terminal.send',
      expect.objectContaining({ agentPrompt: true, waitSubmitMs: 3_000 }),
      {
        terminalPromptPreflight: { runtimeId: 'new-runtime-before-restart' },
        orchestrationRequestId: '11111111-1111-4111-8111-111111111111',
        timeoutMs: 13_000
      }
    )
    expect(error).toMatchObject({
      code: 'incompatible_runtime',
      message: expect.stringContaining('cannot prove whether the prompt was delivered'),
      data: {
        deliveryOutcome: 'unknown',
        retrySafe: false,
        nextSteps: expect.arrayContaining([expect.stringContaining('Inspect the terminal output')])
      }
    })
    expect(log).not.toHaveBeenCalled()
  })

  it('fails loud before sending when the explicit handle matches no registered pane', async () => {
    const call = vi.fn().mockImplementation((method: string) =>
      method === 'terminal.list'
        ? Promise.resolve({ result: { terminals: [{ handle: 'real-pane' }] } })
        : Promise.resolve({
            result: { send: { handle: 'wrong-name', accepted: true, bytesWritten: 4 } }
          })
    )
    const client = terminalClient(call)
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    const error = await TERMINAL_HANDLERS['terminal send']({
      flags: new Map<string, string | true>([
        ['terminal', 'wrong-name'],
        ['text', 'hello']
      ]),
      client,
      cwd: '/tmp/worktree',
      json: true
    })
      .then(() => undefined)
      .catch((caught: unknown) => caught)

    expect(call).toHaveBeenCalledWith(
      'terminal.list',
      expect.objectContaining({ handles: ['wrong-name'], includePreview: false })
    )
    // Nothing was sent: the fence mismatch refuses before terminal.send is reached.
    expect(call).not.toHaveBeenCalledWith('terminal.send', expect.anything())
    expect(error).toBeInstanceOf(RuntimeClientError)
    expect((error as RuntimeClientError).message).toContain('not the pane the host registered')
    expect((error as RuntimeClientError).message).toContain('orca terminal list --json')
    log.mockRestore()
  })
})
