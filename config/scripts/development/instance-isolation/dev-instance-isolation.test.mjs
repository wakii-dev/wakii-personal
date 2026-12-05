import { describe, expect, it, vi } from 'vitest'
import { canReachDevCdpEndpoint, verifyAnnouncedCdpPort } from './dev-instance-isolation.mjs'

describe('canReachDevCdpEndpoint', () => {
  it('is false without an announced port', async () => {
    expect(await canReachDevCdpEndpoint(null)).toBe(false)
  })

  it('is true only for an ok discovery response', async () => {
    const ok = vi.fn().mockResolvedValue({ ok: true })
    const notOk = vi.fn().mockResolvedValue({ ok: false })
    const failing = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
    expect(await canReachDevCdpEndpoint(9515, ok)).toBe(true)
    expect(ok.mock.calls[0][0]).toBe('http://127.0.0.1:9515/json/version')
    expect(await canReachDevCdpEndpoint(9515, notOk)).toBe(false)
    expect(await canReachDevCdpEndpoint(9515, failing)).toBe(false)
  })
})

describe('verifyAnnouncedCdpPort', () => {
  it('returns once the endpoint starts answering', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValue({ ok: true })
    expect(await verifyAnnouncedCdpPort(9515, { fetchImpl, timeoutMs: 5_000, intervalMs: 1 })).toBe(
      true
    )
  })

  it('gives up false after the deadline when nothing answers', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
    const startedAt = Date.now()
    expect(await verifyAnnouncedCdpPort(9515, { fetchImpl, timeoutMs: 50, intervalMs: 5 })).toBe(
      false
    )
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(40)
  })
})
