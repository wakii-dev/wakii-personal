import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DaemonStreamBackpressure } from '../transport/stream/daemon-stream-backpressure'
import {
  PRODUCER_PAUSE_FAILSAFE_MS,
  SessionProducerPause,
  STREAM_BACKPRESSURE_STALL_WATCHDOG_MS
} from './session-producer-pause'

const createSubprocess = () => {
  const calls: string[] = []
  return {
    calls,
    pause: vi.fn(() => calls.push('pause')),
    resume: vi.fn(() => calls.push('resume'))
  }
}

describe('SessionProducerPause stream stall watchdog', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('resumes the producer unconditionally when no stall callback was provided', () => {
    const subprocess = createSubprocess()
    const producerPause = new SessionProducerPause(subprocess)

    producerPause.pause('stream', true)
    expect(subprocess.calls).toEqual(['pause'])

    vi.advanceTimersByTime(STREAM_BACKPRESSURE_STALL_WATCHDOG_MS)
    expect(subprocess.calls).toEqual(['pause', 'resume'])
  })

  it('invokes the stall callback then resumes the producer', () => {
    const subprocess = createSubprocess()
    const producerPause = new SessionProducerPause(subprocess)
    const onStreamStall = vi.fn()

    producerPause.pause('stream', true, onStreamStall)
    vi.advanceTimersByTime(STREAM_BACKPRESSURE_STALL_WATCHDOG_MS)

    expect(onStreamStall).toHaveBeenCalledTimes(1)
    expect(subprocess.calls).toEqual(['pause', 'resume'])
  })

  it('still resumes when the stall callback throws', () => {
    const subprocess = createSubprocess()
    const producerPause = new SessionProducerPause(subprocess)

    producerPause.pause('stream', true, () => {
      throw new Error('release failed')
    })

    expect(() => vi.advanceTimersByTime(STREAM_BACKPRESSURE_STALL_WATCHDOG_MS)).not.toThrow()
    expect(subprocess.calls).toEqual(['pause', 'resume'])
  })

  it('does not fire after an explicit stream resume cancels the watchdog', () => {
    const subprocess = createSubprocess()
    const producerPause = new SessionProducerPause(subprocess)

    producerPause.pause('stream', true, vi.fn())
    producerPause.resumeClient('stream')
    vi.advanceTimersByTime(STREAM_BACKPRESSURE_STALL_WATCHDOG_MS * 2)

    expect(subprocess.calls).toEqual(['pause', 'resume'])
  })

  it('keeps the client-pause failsafe intact while the stream stall watchdog holds the pause', () => {
    const subprocess = createSubprocess()
    const producerPause = new SessionProducerPause(subprocess)

    // Client route pause: producer paused with the 5s lost-resume failsafe.
    producerPause.pause()
    expect(subprocess.calls).toEqual(['pause'])

    // Stream backpressure arrives during the client pause: only the stall watchdog may lift it.
    producerPause.pause('stream', true, vi.fn())
    vi.advanceTimersByTime(PRODUCER_PAUSE_FAILSAFE_MS)
    expect(subprocess.calls).toEqual(['pause'])

    vi.advanceTimersByTime(STREAM_BACKPRESSURE_STALL_WATCHDOG_MS)
    expect(subprocess.calls).toEqual(['pause', 'resume'])
  })
})

describe('DaemonStreamBackpressure stalls release into keep-tail dropping', () => {
  // Mirrors the daemon-server wiring: backpressure pauses flow through SessionProducerPause.
  const createWiredPair = () => {
    const subprocess = createSubprocess()
    const producerPause = new SessionProducerPause(subprocess)
    const pauseCalls: { sessionId: string; paused: boolean }[] = []
    const backpressure = new DaemonStreamBackpressure(
      (sessionId, paused, onStallTimeout) => {
        pauseCalls.push({ sessionId, paused })
        if (paused) {
          producerPause.pause('stream', true, onStallTimeout)
        } else {
          producerPause.resumeClient('stream')
        }
      },
      () => false
    )
    return { subprocess, backpressure, pauseCalls }
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('resumes a stuck session and marks it stall-released after the watchdog deadline', () => {
    const { subprocess, backpressure, pauseCalls } = createWiredPair()

    // Consumer never reads: backlog crosses both water marks and stays there.
    backpressure.setQueued('client-1', new Map([['session-1', 200_000]]))
    backpressure.write('client-1', 'session-1', { write: () => true }, 'x'.repeat(5 * 1024 * 1024))

    expect(pauseCalls).toEqual([{ sessionId: 'session-1', paused: true }])
    expect(subprocess.calls).toEqual(['pause'])
    expect(backpressure.isStallReleased('session-1')).toBe(false)

    vi.advanceTimersByTime(STREAM_BACKPRESSURE_STALL_WATCHDOG_MS)

    // Producer must be running again and the session must now shed backlog via keep-tail drops.
    expect(subprocess.calls).toEqual(['pause', 'resume'])
    expect(pauseCalls).toContainEqual({ sessionId: 'session-1', paused: false })
    expect(backpressure.isStallReleased('session-1')).toBe(true)
  })

  it('does not re-pause a stall-released session while its backlog survives', () => {
    const { subprocess, backpressure, pauseCalls } = createWiredPair()

    backpressure.setQueued('client-1', new Map([['session-1', 200_000]]))
    backpressure.write('client-1', 'session-1', { write: () => true }, 'x'.repeat(5 * 1024 * 1024))
    vi.advanceTimersByTime(STREAM_BACKPRESSURE_STALL_WATCHDOG_MS)
    expect(subprocess.calls).toEqual(['pause', 'resume'])

    // More output for the same stuck consumer must not pause the producer again.
    backpressure.setQueued('client-1', new Map([['session-1', 400_000]]))
    expect(subprocess.calls).toEqual(['pause', 'resume'])
    expect(pauseCalls.filter((call) => call.paused)).toEqual([
      { sessionId: 'session-1', paused: true }
    ])
  })
})
