import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createDependencyReader, parseDependsOn } from './dependency-contract.mjs'

describe('BO-002A Dependency state contract', () => {
  describe('parseDependsOn', () => {
    it('splits comma-separated and trims', () => {
      expect(parseDependsOn('HOI-40,HOI-42')).toEqual(['HOI-40', 'HOI-42'])
      expect(parseDependsOn(' HOI-40 , HOI-42 ')).toEqual(['HOI-40', 'HOI-42'])
      expect(parseDependsOn('')).toEqual([])
      expect(parseDependsOn(null as unknown)).toEqual([])
      expect(parseDependsOn(undefined as unknown)).toEqual([])
    })
  })

  describe('createDependencyReader', () => {
    let mockExec: ReturnType<typeof vi.fn<(args: string[]) => Promise<string>>>
    let mockResolveLocal: ReturnType<
      typeof vi.fn<(identifier: string) => Promise<{ status: string } | null>>
    >
    let reader: ReturnType<typeof createDependencyReader>

    beforeEach(() => {
      mockExec = vi.fn()
      mockResolveLocal = vi.fn()
      reader = createDependencyReader({
        exec: mockExec,
        resolveLocalTicket: mockResolveLocal,
        now: () => 1_000_000
      })
    })

    it('not_required: ticket without identifier and no local deps', async () => {
      const res = await reader({ dependsOn: '' })
      expect(res).toEqual({ state: 'not_required' })
    })

    it('known+blockers empty: ticket with Linear readable, no blockedBy, no local deps', async () => {
      // Linear issue readable, no relations
      mockExec.mockResolvedValueOnce(
        JSON.stringify({
          result: { issue: { identifier: 'HOI-40', state: { type: 'started' } }, relations: [] }
        })
      )
      const res = await reader({ identifier: 'HOI-40', dependsOn: '' })
      expect(res.state).toBe('known')
      expect((res as { blockers: string[] }).blockers).toEqual([])
      expect((res as { checkedAt: number }).checkedAt).toBe(1_000_000)
    })

    it('known+blocker active: Linear blocker in started + local dep not done', async () => {
      // issue HOI-40 has blockedBy HOI-42
      mockExec.mockResolvedValueOnce(
        JSON.stringify({
          result: {
            issue: { identifier: 'HOI-40', state: { type: 'started' } },
            relations: [
              {
                relationship: 'blockedBy',
                direction: 'inbound',
                relatedIssue: { identifier: 'HOI-42' }
              }
            ]
          }
        })
      )
      // blocker HOI-42 is started (active)
      mockExec.mockResolvedValueOnce(
        JSON.stringify({ result: { issue: { identifier: 'HOI-42', state: { type: 'started' } } } })
      )
      // local dep HOI-44 not done
      mockResolveLocal.mockResolvedValue({ status: 'building' })

      const res = await reader({ identifier: 'HOI-40', dependsOn: 'HOI-44' })
      expect(res.state).toBe('known')
      expect((res as { blockers: string[] }).blockers).toContain('HOI-42')
      expect((res as { blockers: string[] }).blockers).toContain('HOI-44')
      expect((res as { checkedAt: number }).checkedAt).toBe(1_000_000)
    })

    it('unknown+reason: exec returns malformed JSON (linear unreadable)', async () => {
      mockExec.mockResolvedValueOnce('not json')
      const res = await reader({ identifier: 'HOI-40', dependsOn: '' })
      expect(res.state).toBe('unknown')
      expect((res as { reason: string }).reason).toContain('linear unreadable for HOI-40')
      expect((res as { checkedAt: number }).checkedAt).toBe(1_000_000)
    })
  })
})
