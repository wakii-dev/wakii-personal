import { beforeEach, describe, expect, it, vi } from 'vitest'

const promptProbeHandlers: (() => void)[] = []
const disposedProbes: number[] = []
let probeInstance = 0

vi.mock('../../pty/shell-startup/shell-prompt-readiness-probe', () => ({
  createShellPromptReadinessProbe: (options: { onPromptReady: () => void }) => {
    const id = ++probeInstance
    promptProbeHandlers.push(options.onPromptReady)
    return {
      notifyOutput: () => {},
      dispose: () => {
        disposedProbes.push(id)
      }
    }
  }
}))

import { SessionShellReadyBarrier } from './session-shell-ready-barrier'
import type { SessionShellReadyBarrierDeps } from './session-shell-ready-barrier'
import type { SubprocessHandle } from './session-subprocess-handle'

const createBarrierDeps = (overrides: Partial<SessionShellReadyBarrierDeps> = {}) => {
  const written: string[] = []
  const deps = {
    sessionId: 'session-1',
    subprocess: {
      pid: 4242,
      shellPath: '/bin/zsh',
      shellPathEnv: '/usr/bin:/bin',
      slavePath: '/dev/ttys001',
      write: (data: string) => {
        written.push(data)
      },
      resize: () => {},
      getForegroundProcess: () => null
    } as unknown as SubprocessHandle,
    responderParser: {
      registerCsiHandler: () => ({ dispose: () => {} })
    } as never,
    shellReadySupported: true,
    shellReadyTimeoutMs: undefined,
    installDeviceAttributesFilter: () => {},
    releaseDeviceAttributesFilter: () => {},
    acceptStartupIngress: () => {},
    reportReadinessEvent: vi.fn(),
    ...overrides
  } satisfies SessionShellReadyBarrierDeps
  return {
    deps: deps as SessionShellReadyBarrierDeps,
    written
  }
}

describe('SessionShellReadyBarrier relay prompt probe', () => {
  beforeEach(() => {
    promptProbeHandlers.length = 0
    disposedProbes.length = 0
    probeInstance = 0
    vi.useFakeTimers()
  })

  it('releases a queued startup command when the relayed shell reaches its prompt', () => {
    const { deps, written } = createBarrierDeps()
    const barrier = new SessionShellReadyBarrier(deps)
    expect(barrier.state).toBe('pending')

    expect(barrier.tryEnqueue('claude --continue\n')).toBe(true)

    // The probe fires well before the 15s barrier timeout.
    vi.advanceTimersByTime(5_000)
    promptProbeHandlers[0]()

    expect(barrier.state).toBe('ready')
    expect(written).toEqual(['claude --continue\n'])
    expect(deps.reportReadinessEvent).toHaveBeenCalledWith(
      'shell-ready-relayed-prompt',
      expect.anything()
    )
  })

  it('keeps the barrier pending while the probe has not fired and times out otherwise', () => {
    const { deps, written } = createBarrierDeps()
    const barrier = new SessionShellReadyBarrier(deps)
    barrier.tryEnqueue('cmd\n')

    vi.advanceTimersByTime(5_000)
    expect(barrier.state).toBe('pending')
    expect(written).toEqual([])

    vi.advanceTimersByTime(10_000)
    expect(barrier.state).toBe('timed_out')
    expect(written).toEqual(['cmd\n'])
    expect(deps.reportReadinessEvent).toHaveBeenCalledWith('shell-ready-timeout', expect.anything())
  })

  it('ignores a late probe fire after the marker path already released the barrier', () => {
    const { deps, written } = createBarrierDeps()
    const barrier = new SessionShellReadyBarrier(deps)
    barrier.tryEnqueue('cmd\n')

    // Marker path wins first (as the raw scan would through ingestSubprocessData).
    barrier['transitionToReady'](true)
    promptProbeHandlers[0]()

    expect(barrier.state).toBe('ready')
    expect(written).toEqual(['cmd\n'])
    expect(deps.reportReadinessEvent).not.toHaveBeenCalledWith(
      'shell-ready-relayed-prompt',
      expect.anything()
    )
    barrier.dispose()
  })

  it('disposes the probe on dispose', () => {
    const { deps } = createBarrierDeps()
    const barrier = new SessionShellReadyBarrier(deps)
    barrier.dispose()
    expect(disposedProbes).toEqual([1])
  })
})
