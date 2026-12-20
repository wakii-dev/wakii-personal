import { describe, expect, it } from 'vitest'
import { sortBotsBySidebarOrder } from '../../../../shared/bots/bot-homes'

describe('sortBotsBySidebarOrder', () => {
  it('lists unplaced bots newest first, then placed bots by their order, whatever the host order', () => {
    const named = (id: string, createdAt: number, sidebarOrder?: number) => ({
      id,
      createdAt,
      ...(sidebarOrder === undefined ? {} : { sidebarOrder })
    })
    // The host lists by last edit, so the newest-edited bot comes last.
    const listed = [named('b', 2), named('placed-1', 9, 1), named('a', 1), named('placed-0', 8, 0)]
    expect(sortBotsBySidebarOrder(listed).map((entry) => entry.id)).toEqual([
      'b',
      'a',
      'placed-0',
      'placed-1'
    ])
  })

  it('reads a phone’s loosely typed fields without trusting them', () => {
    const listed = [
      { id: 'odd', createdAt: 'soon', sidebarOrder: 'first' },
      { id: 'ok', createdAt: 1 }
    ]
    expect(sortBotsBySidebarOrder(listed).map((entry) => entry.id)).toEqual(['ok', 'odd'])
  })
})
