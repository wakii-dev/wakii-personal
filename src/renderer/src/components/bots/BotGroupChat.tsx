import { BotGroupTranscriptOwner, useBotGroupFileContexts } from './BotGroupTranscriptOwner'
import { useTranslate } from '@/i18n/use-translate'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { useBots } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { botTarget } from '@/lib/bot-hosts'
import { useBotGroupChatActions } from './use-bot-group-chat-actions'
import { useBotGroupTranscript } from './use-bot-group-transcript'
import { useBotGroupRoomRead } from './use-bot-group-room-read'
import {
  botGroupRoom,
  findBotGroupRoom,
  type BotGroupMessage,
  type BotGroupTurn as Turn
} from '../../../../shared/bots/bot-group'
import { NativeChatComposer } from '../native-chat/composer/NativeChatComposer'
import { useBotGroupComposerRoom } from './use-bot-group-composer-room'
import { useBotTranscriptFollow } from './use-bot-transcript-follow'
import { NativeChatMentionNamesContext } from '../native-chat/native-chat-markdown-mentions'
import { BotGroupPeerRequestLine } from './BotGroupPeerRequestLine'
import { NativeChatTranscriptColumn } from '../native-chat/NativeChatTranscriptColumn'
import { NativeChatTranscriptViewport } from '../native-chat/NativeChatTranscriptViewport'
import { useNativeChatSurface } from '../native-chat/use-native-chat-surface'
import { NativeChatSurface, NativeChatSurfaceFindBar } from '../native-chat/NativeChatSurface'
import { useBotGroupLinkContextFor, type BotGroupRoomLinks } from './use-bot-group-room-links'
import { MessageRow } from '../native-chat/messages/rows/NativeChatMessageRow'
import { BotGroupSessionReader, type BotGroupSession } from './BotGroupSessionReader'
import { BotGroupTurn } from './BotGroupTurn'
import {
  BotGroupRoomStrip,
  BotGroupSystemLineRow,
  coalescedSystemLineIds,
  roomLiveProblems,
  roomLiveSeats
} from './bot-group-room-live'
import { BotGroupRoomRail } from './bot-group-room-rail'
import { BotGroupRoomTasks } from './bot-group-room-tasks'
import { BotGroupTranscriptRows, useBotGroupTranscriptRows } from './bot-group-transcript-rows'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { BotGroupApprovalDock } from './BotGroupApprovalDock'
import type { NativeChatComposerHandle } from '../native-chat/composer/native-chat-composer-types'

const EMPTY_MESSAGES: BotGroupMessage[] = []
export function BotGroupChat({
  roomId,
  tabId,
  isVisible,
  isFocusedGroup
}: {
  /** The room tab's entity: the group's id, or one of its threads'. */
  roomId: string
  tabId: string
  isVisible: boolean
  isFocusedGroup: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const groups = useBotGroups()
  const place = findBotGroupRoom(groups, roomId)
  const threadId = place?.threadId
  const found = place ? botGroupRoom(place.group, threadId) : undefined
  // A thread's tab takes its name once the host names it from the first post.
  const threadTitle = place?.group.threads?.find((thread) => thread.id === threadId)?.title
  useEffect(() => {
    if (threadTitle) {
      useAppStore.getState().setTabLabel(tabId, threadTitle)
    }
  }, [tabId, threadTitle])
  const bots = useBots()

  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sessions, setSessions] = useState<ReadonlyMap<string, BotGroupSession>>(() => new Map())
  const report = useCallback(
    (sessionId: string, session: BotGroupSession | null) =>
      setSessions((current) => {
        const next = new Map(current)
        if (session) {
          next.set(sessionId, session)
        } else {
          next.delete(sessionId)
        }
        return next
      }),
    []
  )
  const { data, apply, loadEarlier } = useBotGroupTranscript(
    place?.group,
    threadId,
    isVisible,
    setError
  )
  const group = data?.group ?? found
  const fileContexts = useBotGroupFileContexts(bots, group, tabId)
  const roomContext = (group && fileContexts.get(group.id)) ?? null
  useBotGroupRoomRead(group?.folderWorkspaceId, isVisible)
  const messages = data?.messages ?? EMPTY_MESSAGES
  const readers = useMemo(() => {
    if (!group) {
      return []
    }
    const bySession = new Map<
      string,
      Pick<Turn, 'sessionId' | 'agent'> & { operationIds: string[] }
    >()
    for (const member of group.members) {
      const bot = bots.find((bot) => bot.id === member.botId && bot.hostId === group.hostId)
      if (bot) {
        bySession.set(member.sessionId, {
          sessionId: member.sessionId,
          agent: bot.agent,
          operationIds: []
        })
      }
    }
    for (const message of messages) {
      for (const turn of message.turns) {
        if (!turn.revoked) {
          bySession.set(turn.sessionId, {
            sessionId: turn.sessionId,
            agent: turn.agent,
            operationIds: [...(bySession.get(turn.sessionId)?.operationIds ?? []), turn.operationId]
          })
        }
      }
    }
    return [...bySession.values()]
  }, [group, bots, messages])
  const { room, mentionNames, recipientId } = useBotGroupComposerRoom(
    `bot-group:${roomId}`,
    group,
    bots,
    (group) => apply({ kind: 'group', group: botGroupRoom(group, threadId) })
  )
  const chosenId = group?.members.find((member) => member.botId === recipientId)?.sessionId
  const chosen = chosenId ? sessions.get(chosenId) : undefined
  const composerRef = useRef<NativeChatComposerHandle>(null)
  const working =
    group?.members.some((member) => sessions.get(member.sessionId)?.isWorking) ?? false
  const [rows] = useState(() => new BotGroupTranscriptRows())
  const ownerRows = useMemo(
    () =>
      new Map(
        messages.flatMap((message): [string, NativeChatMessage][] =>
          message.author.kind === 'owner'
            ? [
                [
                  message.id,
                  {
                    id: message.id,
                    role: 'user',
                    blocks: [{ type: 'text', text: message.text }],
                    timestamp: message.createdAt,
                    source: 'transcript'
                  }
                ]
              ]
            : []
        )
      ),
    [messages]
  )
  const ownerRowList = useMemo(() => [...ownerRows.values()], [ownerRows])
  useBotGroupTranscriptRows(rows, 'room', ownerRowList)
  // Room live (item 6): who is working and at what (C1), open problems (C2), and the main-side
  // system lines coalesced to one per kind+bot per minute (B1). Lines never obey reply mode.
  const systemHidden = useMemo(() => coalescedSystemLineIds(messages), [messages])
  const seats = useMemo(
    () =>
      group
        ? roomLiveSeats(
            group.members.map((member) => ({
              botId: member.botId,
              name:
                bots.find((bot) => bot.id === member.botId && bot.hostId === group.hostId)?.name ??
                member.botId,
              working: sessions.get(member.sessionId)?.isWorking ?? false
            })),
            messages
          )
        : [],
    [group, bots, sessions, messages]
  )
  const problems = useMemo(() => roomLiveProblems(messages), [messages])
  // Redesign B: rail hoạt động — member đủ (working + idle) từ seats + roster; mốc sync =
  // lần gần nhất data room đổi (messages/ghế), không phải poll.
  const [syncedAt, setSyncedAt] = useState(() => Date.now())
  useEffect(() => setSyncedAt(Date.now()), [messages, seats])
  const railMembers = useMemo(() => {
    if (!group) {
      return []
    }
    return group.members.flatMap((member) => {
      const bot = bots.find((bot) => bot.id === member.botId && bot.hostId === group.hostId)
      if (!bot) {
        return []
      }
      const seat = seats.find((seat) => seat.botId === bot.id)
      return [{ name: bot.name, working: Boolean(seat), doing: seat?.task ?? null }]
    })
  }, [group, bots, seats])
  const follow = useBotTranscriptFollow({
    messageCopyText: rows.messageCopyText,
    itemCount: messages.reduce((count, message) => count + 1 + message.turns.length, 0),
    isWorking: working,
    isVisible
  })
  const roomLinkContext = roomContext?.fileLinkContext ?? null
  const linkContextFor = useBotGroupLinkContextFor(fileContexts, roomLinkContext)
  const surface = useNativeChatSurface({
    tabId,
    sessionId: `bot-group:${roomId}`,
    isVisible,
    isFocusedGroup,
    composerRef,
    transcriptRef: follow.transcriptRef,
    fileLinkContext: roomLinkContext,
    composerReady: Boolean(group),
    conversationShown: messages.length > 0,
    menu: {
      showTerminalPaneActions: false,
      fileLinkContext: linkContextFor
    },
    sessionHistory: 'workspace'
  })
  const { onLinkClick } = surface
  const roomLinks = useMemo<BotGroupRoomLinks>(
    () => ({ onLinkClick, request: surface.requestLinkActions, rootRef: surface.rootRef }),
    [onLinkClick, surface.requestLinkActions, surface.rootRef]
  )
  const { stop, reply, transport } = useBotGroupChatActions({
    group,
    roomId,
    threadId,
    bots,
    sending,
    setSending,
    setError,
    chosen,
    apply,
    follow,
    composerRef
  })
  return (
    <NativeChatSurface surface={surface} working={working} data-bot-group={group?.id}>
      {group
        ? readers.map((turn) => (
            <BotGroupSessionReader
              key={turn.sessionId}
              target={botTarget(group)}
              turn={turn}
              visible={isVisible}
              report={report}
            />
          ))
        : null}
      <NativeChatMentionNamesContext.Provider value={mentionNames}>
        <BotGroupRoomStrip seats={seats} problems={problems} />
        {/* C1 mở rộng: từng task sống — Đang làm/Chờ (lý do)/Chặn, click mở item. */}
        <BotGroupRoomTasks
          members={
            group
              ? group.members.flatMap((member) => {
                  const bot = bots.find(
                    (bot) => bot.id === member.botId && bot.hostId === group.hostId
                  )
                  return bot ? [bot] : []
                })
              : []
          }
        />
        <NativeChatTranscriptViewport
          scrollRef={follow.scrollRef}
          scrollerProps={follow.scrollerProps}
          toolRunScroll={follow.toolRunScroll}
          forwardedGesture={follow.forwardedGesture}
          showJump={follow.showJump}
          onJump={follow.jumpToLatest}
          overlays={<NativeChatSurfaceFindBar surface={surface} isVisible={isVisible} />}
        >
          <BotGroupTranscriptOwner
            context={roomContext}
            sessionId={null}
            tabId={tabId}
            isVisible={isVisible}
          >
            <NativeChatTranscriptColumn ref={follow.contentRef} className="space-y-6 py-6">
              {data?.hasEarlier ? (
                <Button variant="ghost" size="sm" onClick={loadEarlier}>
                  {t('bots.groups.loadEarlierMessages', 'Load earlier messages')}
                </Button>
              ) : null}
              {!data ? (
                <p className="text-sm text-chat-foreground-faint">
                  {t('bots.groups.loadingGroup', 'Loading group…')}
                </p>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center">
                  <h2 className="text-sm font-medium text-chat-foreground">{group?.name}</h2>
                  <p className="mt-2 text-sm text-chat-foreground-faint">
                    {t(
                      'bots.groups.startAConversationWithThisGroupMentionBots',
                      'Start a conversation with this group. Mention bots with @Name or @everyone.'
                    )}
                  </p>
                </div>
              ) : (
                messages.map((message) =>
                  message.author.kind === 'system' ? (
                    systemHidden.has(message.id) ? null : (
                      <BotGroupSystemLineRow key={message.id} message={message} />
                    )
                  ) : (
                    <div key={message.id} className="space-y-5">
                      {ownerRows.has(message.id) ? (
                        <MessageRow
                          message={ownerRows.get(message.id)!}
                          expandSignal={false}
                          onScrollMessageToTop={follow.scrollMessageToTop}
                        />
                      ) : (
                        <BotGroupPeerRequestLine message={message} />
                      )}
                      {message.turns.map((turn) => (
                        <BotGroupTurn
                          key={turn.operationId}
                          hostId={data.group.hostId}
                          turn={turn}
                          tabId={tabId}
                          isVisible={isVisible}
                          files={fileContexts.get(turn.botId) ?? null}
                          roomLinks={roomLinks}
                          roomRows={rows}
                          session={sessions.get(turn.sessionId)}
                          onStop={stop}
                          onReply={reply}
                          scrollMessageToTop={follow.scrollMessageToTop}
                        />
                      ))}
                    </div>
                  )
                  return bot ? [bot] : []
                })
              : []
          }
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-row">
          <NativeChatTranscriptViewport
            scrollRef={follow.scrollRef}
            scrollerProps={follow.scrollerProps}
            toolRunScroll={follow.toolRunScroll}
            forwardedGesture={follow.forwardedGesture}
            showJump={follow.showJump}
            onJump={follow.jumpToLatest}
            overlays={<NativeChatSurfaceFindBar surface={surface} isVisible={isVisible} />}
          >
            <BotGroupTranscriptOwner
              context={roomContext}
              sessionId={null}
              tabId={tabId}
              isVisible={isVisible}
            >
              <NativeChatTranscriptColumn ref={follow.contentRef} className="space-y-6 py-6">
                {data?.hasEarlier ? (
                  <Button variant="ghost" size="sm" onClick={loadEarlier}>
                    {t('bots.groups.loadEarlierMessages', 'Load earlier messages')}
                  </Button>
                ) : null}
                {!data ? (
                  <p className="text-sm text-chat-foreground-faint">
                    {t('bots.groups.loadingGroup', 'Loading group…')}
                  </p>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center">
                    <h2 className="text-sm font-medium text-chat-foreground">{group?.name}</h2>
                    <p className="mt-2 text-sm text-chat-foreground-faint">
                      {t(
                        'bots.groups.startAConversationWithThisGroupMentionBots',
                        'Start a conversation with this group. Mention bots with @Name or @everyone.'
                      )}
                    </p>
                  </div>
                ) : (
                  messages.map((message) =>
                    message.author.kind === 'system' ? (
                      systemHidden.has(message.id) ? null : (
                        <BotGroupSystemLineRow key={message.id} message={message} />
                      )
                    ) : (
                      <div key={message.id} className="space-y-5">
                        {ownerRows.has(message.id) ? (
                          <MessageRow
                            message={ownerRows.get(message.id)!}
                            expandSignal={false}
                            onScrollMessageToTop={follow.scrollMessageToTop}
                          />
                        ) : (
                          <BotGroupPeerRequestLine message={message} />
                        )}
                        {message.turns.map((turn) => (
                          <BotGroupTurn
                            key={turn.operationId}
                            hostId={data.group.hostId}
                            turn={turn}
                            tabId={tabId}
                            isVisible={isVisible}
                            files={fileContexts.get(turn.botId) ?? null}
                            roomLinks={roomLinks}
                            roomRows={rows}
                            session={sessions.get(turn.sessionId)}
                            onStop={stop}
                            onReply={reply}
                            scrollMessageToTop={follow.scrollMessageToTop}
                          />
                        ))}
                      </div>
                    )
                  )
                )}
              </NativeChatTranscriptColumn>
            </BotGroupTranscriptOwner>
          </NativeChatTranscriptViewport>
          {isVisible ? (
            <BotGroupRoomRail members={railMembers} messages={messages} updatedAt={syncedAt} />
          ) : null}
        </div>
      </NativeChatMentionNamesContext.Provider>
      {group ? <BotGroupApprovalDock group={group} sessions={sessions} /> : null}
      <NativeChatComposer
        ref={composerRef}
        terminalTabId={tabId}
        paneKey={`bot-group:${roomId}`}
        draftScopeKey={`bot-group:${roomId}`}
        targetPtyId={null}
        agent={readers.find((reader) => reader.sessionId === chosenId)?.agent ?? 'claude'}
        structuredTransport={transport}
        room={room}
        isWorking={working}
        canSend={Boolean(group)}
        onStop={() => stop()}
        notices={error ? [{ key: 'bot-group-error', kind: 'error', text: error }] : []}
      />
    </NativeChatSurface>
  )
}
