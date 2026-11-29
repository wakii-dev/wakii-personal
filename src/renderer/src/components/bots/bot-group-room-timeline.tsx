// Timeline của room group chat: messages + system line event live (item 6) theo
// một trục thời gian — tách khỏi BotGroupChat cho đủ giới hạn dòng file.
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { MessageRow } from '../native-chat/messages/rows/NativeChatMessageRow'
import { BotGroupPeerRequestLine } from './BotGroupPeerRequestLine'
import { BotGroupTurn } from './BotGroupTurn'
import { RoomEventLine, roomEventKey, type TimelineItem } from './bot-group-room-live'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import type { BotGroupSession } from './BotGroupSessionReader'
import type { useBotGroupFileContexts } from './BotGroupTranscriptOwner'
import type { BotGroupRoomLinks } from './use-bot-group-room-links'
import type { BotGroupTranscriptRows } from './bot-group-transcript-rows'

export function BotGroupRoomTimeline({
  timeline,
  ownerRows,
  hostId,
  tabId,
  isVisible,
  fileContexts,
  roomLinks,
  roomRows,
  sessions,
  onStop,
  onReply,
  scrollMessageToTop
}: {
  timeline: TimelineItem<BotGroupMessage>[]
  ownerRows: ReadonlyMap<string, NativeChatMessage>
  hostId: ExecutionHostId
  tabId: string
  isVisible: boolean
  fileContexts: ReturnType<typeof useBotGroupFileContexts>
  roomLinks: BotGroupRoomLinks
  roomRows: BotGroupTranscriptRows
  sessions: ReadonlyMap<string, BotGroupSession>
  onStop: (botId?: string) => void
  onReply: (botId: string) => void
  scrollMessageToTop: Parameters<typeof MessageRow>[0]['onScrollMessageToTop']
}): React.JSX.Element[] {
  return timeline.map((item) =>
    item.event ? (
      <RoomEventLine key={roomEventKey(item.event)} event={item.event} />
    ) : (
      <div key={item.message!.id} className="space-y-5">
        {ownerRows.has(item.message!.id) ? (
          <MessageRow
            message={ownerRows.get(item.message!.id)!}
            expandSignal={false}
            onScrollMessageToTop={scrollMessageToTop}
          />
        ) : (
          <BotGroupPeerRequestLine message={item.message!} />
        )}
        {item.message!.turns.map((turn) => (
          <BotGroupTurn
            key={turn.operationId}
            hostId={hostId}
            turn={turn}
            tabId={tabId}
            isVisible={isVisible}
            files={fileContexts.get(turn.botId) ?? null}
            roomLinks={roomLinks}
            roomRows={roomRows}
            session={sessions.get(turn.sessionId)}
            onStop={onStop}
            onReply={onReply}
            scrollMessageToTop={scrollMessageToTop}
          />
        ))}
      </div>
    )
  )
}
