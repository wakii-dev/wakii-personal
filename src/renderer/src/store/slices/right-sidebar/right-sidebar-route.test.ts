import { describe, expect, it } from 'vitest'
import { normalizeRightSidebarRoute } from './right-sidebar-route'

// A bot's page routes its Home/Connectors/Chats tabs through the same persisted-tab normalize as
// builtin tabs; dropping them rewrites the stored route to Explorer and the panel never shows.
describe('normalizeRightSidebarRoute keeps bot page tabs', () => {
  it.each(['bot-activity', 'bot-connectors', 'bot-chats'] as const)(
    'keeps %s instead of falling back to explorer',
    (tab) => {
      expect(normalizeRightSidebarRoute(tab).rightSidebarTab).toBe(tab)
    }
  )

  it('still falls back to explorer for unknown tabs', () => {
    expect(normalizeRightSidebarRoute('not-a-tab').rightSidebarTab).toBe('explorer')
  })
})
