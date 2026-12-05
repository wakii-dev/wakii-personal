import { describe, expect, it, vi } from 'vitest'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'

const mocks = vi.hoisted(() => ({ isBotHomeTab: vi.fn((_tab: unknown, _bot: unknown) => false) }))
vi.mock('../bots/bot-workspace', () => ({ useBotForChatTab: () => null }))
vi.mock('../../../../shared/bots/bot-home-tab', () => ({ isBotHomeTab: mocks.isBotHomeTab }))

import { canCloseChatPane } from './pane/actions/use-structured-chat-pane-actions'

function chatTab(fields: Partial<Tab> = {}): Tab {
  return {
    id: 'tab-1',
    entityId: 'chat-1',
    groupId: 'group-1',
    worktreeId: 'folder:home',
    contentType: 'agent-session',
    label: 'Home',
    customLabel: null,
    color: null,
    sortOrder: 0,
    createdAt: 1,
    isPinned: false,
    ...fields
  }
}

describe('canCloseChatPane', () => {
  it("offers no close on a bot's Home, whose tab never closes", () => {
    mocks.isBotHomeTab.mockReturnValueOnce(true)

    expect(canCloseChatPane(2, chatTab(), true)).toBe(false)
  })

  it('keeps the close on other chats, except a pinned one in a single group', () => {
    expect(canCloseChatPane(1, chatTab(), false)).toBe(true)
    expect(canCloseChatPane(1, chatTab({ isPinned: true }), false)).toBe(false)
    expect(canCloseChatPane(2, chatTab({ isPinned: true }), false)).toBe(true)
  })
})
