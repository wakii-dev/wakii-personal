// @vitest-environment happy-dom
import { forwardRef, useContext, useImperativeHandle, type ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type * as HttpLinkRoutingModule from '@/lib/browser/navigation/http-link-routing'
import type * as WorkspaceRecordSelectorsModule from '@/store/workspaces/catalog/workspace-record-fields'
import type * as TerminalFileOpenRoutingModule from '@/components/terminal-pane/links/files/terminal-file-open-routing'
import type { NativeChatComposerHandle } from '../native-chat/composer/native-chat-composer-types'
import { TooltipProvider } from '@/components/ui/tooltip'
import { BotGroupChat } from './BotGroupChat'
import { createNativeChatFileLinkExistence } from '../native-chat/links/actions/native-chat-file-link-existence'

// Harness selective (item 38 round 2): chỉ test member-files seed context cho
// bot-a — file-link relative render qua context như chat tab thật; các test khác
// không seed nên https popover không bị ảnh hưởng.
const fileContextsMock = new Map<string, unknown>()
const OWNER_FOLDER: Record<string, string> = {
  'bot-a': '/bots/a',
  'bot-a-home': '/bots/a',
  'group-1': '/rooms/room-1',
  'room-home': '/rooms/room-1'
}
function makeFileContext(key: string): unknown {
  const cached = fileContextsMock.get(key)
  if (cached !== undefined) {
    return cached
  }
  // Spec: relative paths resolve trong folder của member viết ra (pathBase);
  // mọi open land vào home của room (worktreeId/worktreePath room).
  const isRoom = key === 'group-1' || key === 'room-home'
  const fileLinkContext = {
    worktreeId: 'folder:room-home',
    worktreePath: '/rooms/room-1',
    runtimeEnvironmentId: null,
    sourceTabId: 'room-tab',
    ...(isRoom ? {} : { pathBase: OWNER_FOLDER[key] ?? `/bots/${key}` })
  }
  const context = {
    fileLinkContext,
    runtimeContext: {},
    existence: createNativeChatFileLinkExistence(fileLinkContext)
  }
  fileContextsMock.set(key, context)
  return context
}
vi.mock('./BotGroupTranscriptOwner', async (importOriginal) => {
  // Giữ component thật (NativeChatTranscriptScope provider sống — visualOwner/image/
  // existence), CHỈ override hook file contexts.
  const actual = await importOriginal<typeof import('./BotGroupTranscriptOwner')>()
  return { ...actual, useBotGroupFileContexts: () => fileContextsMock }
})
import { resetBotGroupItemsPanelHeldWalkForTest } from './BotGroupItemsPanel'
import { NativeChatSessionHistoryScopeContext } from '../native-chat/native-chat-session-history-scope'

type ComposerSeen = { scope: string; worktreeId: string | null | undefined }
const mocks = vi.hoisted(() => {
  const typed: string[] = []
  const seen: { composer: ComposerSeen | null } = { composer: null }
  return { openHttpLink: vi.fn(), openDetectedFilePath: vi.fn(), typed, focused: 0, seen }
})

const fixtures = vi.hoisted(() => {
  const group = {
    id: 'group-1',
    hostId: 'local',
    name: 'Room',
    revision: 1,
    folderWorkspaceId: 'room-home',
    members: []
  }
  return {
    folders: [
      { id: 'room-home', folderPath: '/rooms/room-1' },
      { id: 'bot-a-home', folderPath: '/bots/a' }
    ],
    groups: [group],
    bots: [{ id: 'bot-a', name: 'A', agent: 'claude', folderWorkspaceId: 'bot-a-home' }],
    transcript: {
      data: {
        group,
        messages: [
          {
            id: 'message-1',
            author: { kind: 'owner' },
            text: 'See https://example.com/docs for details',
            createdAt: 1,
            turns: [
              {
                operationId: 'operation-1',
                botId: 'bot-a',
                botName: 'A',
                avatar: null,
                agent: 'claude',
                sessionId: 'session-a',
                frozenItems: [
                  {
                    itemId: 'member-report',
                    revision: 1,
                    sequence: 1,
                    observedAt: 1,
                    turnScope: { kind: 'turn', turnItemId: 'turn' },
                    body: {
                      kind: 'message',
                      role: 'assistant',
                      blocks: [
                        {
                          type: 'text',
                          text: 'Wrote [the report](report.html). ![Chart](chart.png)'
                        }
                      ]
                    }
                  }
                ]
              }
            ]
          }
        ],
        hasEarlier: false
      },
      apply: () => {},
      loadEarlier: () => {}
    }
  }
})

vi.mock('@/lib/browser/navigation/http-link-routing', async (importOriginal) => ({
  ...(await importOriginal<typeof HttpLinkRoutingModule>()),
  openHttpLink: mocks.openHttpLink
}))
vi.mock('../native-chat/links/actions/native-chat-http-link-source-owner', () => ({
  resolveNativeChatHttpLinkSourceOwner: () => ({ kind: 'local' }),
  canNativeChatOpenOwnedBrowser: () => true
}))
vi.mock(
  '@/components/terminal-pane/links/files/terminal-file-open-routing',
  async (importOriginal) => ({
    ...(await importOriginal<typeof TerminalFileOpenRoutingModule>()),
    openDetectedFilePath: mocks.openDetectedFilePath
  })
)
vi.mock('@/store/workspaces/catalog/workspace-record-fields', async (importOriginal) => ({
  ...(await importOriginal<typeof WorkspaceRecordSelectorsModule>()),
  selectFolderWorkspaces: () => fixtures.folders
}))
vi.mock('@/lib/bot-catalog', () => ({ useBots: () => fixtures.bots, useBotsEnabled: () => true }))
vi.mock('@/lib/bot-group-list', () => ({ useBotGroups: () => fixtures.groups }))
vi.mock('./use-bot-group-transcript', () => ({
  useBotGroupTranscript: () => fixtures.transcript
}))
vi.mock('./use-bot-group-room-read', () => ({ useBotGroupRoomRead: () => {} }))
vi.mock('./use-bot-group-composer-room', () => ({
  useBotGroupComposerRoom: () => ({ room: undefined, mentionNames: [], recipientId: null }),
  useBotGroupRoomNotices: () => ({ notices: [], setError: () => {} })
}))
// Item 38 — mock virtualized list: happy-dom không có layout thật nên windowed
// virtualizer render 0 hàng. Mock này tái dùng đúng component render từng message
// (MessageRow/BotGroupTurn/PeerRequestLine) — parity/Chat test chạy full nội dung
// như render thật, chỉ bỏ cửa sổ ảo.
vi.mock('./BotGroupMessageList', async () => {
  const { MessageRow } = await import('../native-chat/messages/rows/NativeChatMessageRow')
  const { BotGroupPeerRequestLine } = await import('./BotGroupPeerRequestLine')
  const { BotGroupTurn } = await import('./BotGroupTurn')
  type ListMessage = {
    id: string
    author: { kind: string }
    turns: readonly { operationId: string; botId: string; sessionId: string }[]
  }
  const BotGroupMessageList = ({
    messages,
    ownerRows,
    hostId,
    groupId,
    threadId,
    tabId,
    isVisible,
    fileContexts,
    roomContext,
    roomLinks,
    roomRows,
    sessions,
    onStop,
    onReply,
    scrollMessageToTop
  }: {
    messages: readonly ListMessage[]
    ownerRows: ReadonlyMap<string, unknown>
    hostId: string
    groupId?: string
    threadId?: string
    tabId: string
    isVisible: boolean
    fileContexts: ReadonlyMap<string, unknown>
    roomContext: { runtimeContext: unknown } | null
    roomLinks: unknown
    roomRows: unknown
    sessions: ReadonlyMap<string, unknown>
    onStop: (botId?: string) => void
    onReply: (botId: string) => void
    scrollMessageToTop: (element: HTMLElement) => void
  }) => (
    <>
      {messages.map((message) => (
        // Mirrors the real BotGroupMessageList: an owner post renders its row
        // AND its member turns side by side — the old harness drew them
        // if/else, dropping every turn on an owner message (item 38 drift).
        <div key={message.id} className="space-y-5">
          {ownerRows.has(message.id) ? (
            <MessageRow
              message={ownerRows.get(message.id) as never}
              expandSignal={false}
              structuredAttachments
              runtimeContext={roomContext?.runtimeContext ?? null}
              onScrollMessageToTop={scrollMessageToTop}
            />
          ) : (
            <BotGroupPeerRequestLine message={message as never} />
          )}
          {message.turns.map((turn) => (
            <BotGroupTurn
              key={turn.operationId}
              hostId={hostId as never}
              groupId={groupId as never}
              threadId={threadId as never}
              turn={turn as never}
              tabId={tabId}
              isVisible={isVisible}
              files={(fileContexts.get(turn.botId) ?? null) as never}
              roomLinks={roomLinks as never}
              roomRows={roomRows as never}
              session={sessions.get(turn.sessionId) as never}
              onStop={onStop}
              onReply={onReply}
              scrollMessageToTop={scrollMessageToTop}
            />
          ))}
        </div>
      ))}
    </>
  )
  return { BotGroupMessageList }
})
vi.mock('./BotGroupSessionReader', () => ({
  BotGroupSessionReader: () => null,
  // Match the real hook's return shape ({ sessions, report }) — the room
  // destructures both, and the owner-turn render path needs a Map for .get.
  useBotGroupSessions: () => ({ sessions: new Map(), report: () => {} })
}))
vi.mock('./BotGroupApprovalDock', () => ({ BotGroupApprovalDock: () => null }))
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open }: { children: ReactNode; open: boolean }) =>
    open ? <div>{children}</div> : null,
  PopoverAnchor: () => null,
  PopoverContent: ({ children }: { children: ReactNode }) => (
    <div data-testid="link-actions">{children}</div>
  )
}))
// The room's composer is the shared one; only its handle matters to the room surface.
vi.mock('../native-chat/composer/NativeChatComposer', () => ({
  NativeChatComposer: forwardRef<
    NativeChatComposerHandle,
    { structuredTransport?: { worktreeId?: string | null } }
  >(function Composer(props, ref) {
    mocks.seen.composer = {
      scope: useContext(NativeChatSessionHistoryScopeContext),
      worktreeId: props.structuredTransport?.worktreeId
    }
    useImperativeHandle(ref, () => ({
      insertAgentReferences: () => false,
      focus: () => {
        mocks.focused++
        return true
      },
      insertTypedText: (text: string) => {
        mocks.typed.push(text)
        return true
      },
      acceptsText: () => true,
      appendText: () => {},
      handlePasteEvent: () => {},
      pasteFromClipboard: () => {},
      contains: () => false
    }))
    return <textarea aria-label="Message" />
  })
}))

beforeEach(() => {
  mocks.openHttpLink.mockReset()
  mocks.openDetectedFilePath.mockReset()
  mocks.typed.length = 0
  mocks.focused = 0
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderRoom() {
  return render(
    <TooltipProvider>
      <BotGroupChat roomId="group-1" tabId="room-tab" isVisible isFocusedGroup />
    </TooltipProvider>
  )
}

it('a link in a group message opens the same destination popover as a chat tab', () => {
  renderRoom()
  fireEvent.click(screen.getByRole('link', { name: 'https://example.com/docs' }))

  const popover = screen.getByTestId('link-actions')
  expect(popover.textContent).toContain('https://example.com/docs')
  expect(popover.textContent).toMatch(/System Browser/i)
  expect(mocks.openHttpLink).not.toHaveBeenCalled()
})

it('typing while the transcript has focus lands in the room composer', () => {
  renderRoom()
  const transcript = screen.getByRole('region', { name: 'Conversation' })
  act(() => transcript.focus())
  fireEvent.keyDown(transcript, { key: 'h' })

  expect(mocks.typed).toEqual(['h'])
})

it('opens Find from the transcript menu and matches text in a room message', async () => {
  const view = renderRoom()
  const transcript = view.container.querySelector<HTMLElement>('[data-native-chat-scroll]')!
  fireEvent.contextMenu(transcript, { clientX: 10, clientY: 10 })
  fireEvent.click(await screen.findByRole('menuitem', { name: /Find in chat/ }))

  expect(await screen.findByRole('search')).toBeTruthy()
  const input = await screen.findByRole('textbox', { name: 'Find in chat' })
  fireEvent.change(input, { target: { value: 'details' } })
  const status = await screen.findByText('1/1')
  expect(status.getAttribute('aria-live')).toBe('polite')
})

it("the room's /resume opens its home workspace's Session History, across members' agents", () => {
  renderRoom()
  expect(mocks.seen.composer).toEqual({ scope: 'workspace', worktreeId: 'folder:room-home' })
})

it('opens member files and images from the member folder in the room workspace', () => {
    // Harness: relative file-link render qua file context của bot (như chat tab thật).
    fileContextsMock.set('bot-a', makeFileContext('bot-a'))
  vi.stubGlobal('IntersectionObserver', undefined)
  renderRoom()
  fireEvent.click(screen.getByRole('link', { name: 'the report' }), {
    metaKey: true,
    ctrlKey: true
  })

  expect(mocks.openDetectedFilePath).toHaveBeenCalledWith(
    '/bots/a/report.html',
    null,
    null,
    expect.objectContaining({
      worktreeId: 'folder:room-home',
      worktreePath: '/rooms/room-1',
      sourceTabId: 'room-tab'
    })
  )

  fireEvent.click(screen.getByRole('button', { name: 'View image: Chart' }), {
    metaKey: true,
    ctrlKey: true
  })

  expect(mocks.openDetectedFilePath).toHaveBeenCalledWith(
    '/bots/a/chart.png',
    null,
    null,
    expect.objectContaining({ worktreeId: 'folder:room-home', worktreePath: '/rooms/room-1' })
  )
})

it("right-click on an owner message or a member's reply offers Copy message, as a chat tab does", async () => {
  const writeText = vi.fn(async () => {})
  vi.stubGlobal('api', { ui: { writeClipboardText: writeText } })
  const base = { sequence: 1, revision: 1, observedAt: 1 }
  const turns: unknown[] = fixtures.transcript.data.messages[0].turns
  turns.push({
    operationId: 'op-1',
    botId: 'bot-a',
    botName: 'Scout',
    avatar: null,
    agent: 'claude',
    sessionId: 'bot-group-member-a',
    frozenItems: [
      { ...base, itemId: 'turn', body: { kind: 'turn', turnId: 't', state: 'completed' } },
      {
        ...base,
        itemId: 'reply',
        turnScope: { kind: 'turn', turnItemId: 'turn' },
        body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text: 'Done.' }] }
      }
    ]
  })
  try {
    const view = renderRoom()
    for (const id of ['message-1', 'reply']) {
      const row = view.container.querySelector(`[data-native-chat-message-id="${id}"]`)!
      fireEvent.contextMenu(row, { clientX: 10, clientY: 10 })
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Copy message' }))
    }
    expect(writeText.mock.calls).toEqual([['See https://example.com/docs for details'], ['Done.']])
  } finally {
    turns.length = 0
    vi.unstubAllGlobals()
  }
})
