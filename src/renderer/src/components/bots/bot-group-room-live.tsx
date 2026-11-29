// Item 6 — live layer của room group chat (surface đúng = components/bots):
// strip đầu room cho từng member (avatar + dot working/idle + dòng phụ đang làm
// gì) và dòng "vấn đề đang mở", events mới chèn giữa messages như system line.
// Data qua IPC teamChat:getRoomLive (main-side đọc team-chat.db, filter theo
// room — impact gate a/b; không spawn CLI). Room key = group.name, trùng room
// id workers/events ghi trong team-chat.db (vd wakii-hq). P1-4: KHÔNG poll —
// chỉ refetch theo push sẵn có (bots:changed + team-chat tail), khi room thấy
// được. Anchor: events đếm chung itemCount của useBotTranscriptFollow (gate c).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/class-names'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import type { TeamChatRoomLiveEvent } from '../../../../preload/api/team-chat-api'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { Bot } from '../../../../shared/bot-types'
import { BotAvatar } from './BotAvatar'

export type RoomLiveState = {
  seats: { name: string; agent: string; state: string; task: string }[]
  problems: { kind: string; title: string; severity: string }[]
  events: TeamChatRoomLiveEvent[]
}

const EMPTY_LIVE: RoomLiveState = { seats: [], problems: [], events: [] }
const ROOM_LIVE_EVENT_CAP = 30

export function useRoomLive({ room, enabled }: { room: string; enabled: boolean }): RoomLiveState {
  const [live, setLive] = useState<RoomLiveState>(EMPTY_LIVE)
  const sinceRef = useRef(0)
  // Mở room: events gần đây chỉ làm baseline (tin trong room đã kể chuyện đó) —
  // chỉ events đến SAU khi mở mới thành system line.
  const baselineRef = useRef(true)
  const read = useCallback(async (): Promise<void> => {
    try {
      const res = await window.api?.teamChat?.getRoomLive?.({
        room,
        sinceEventId: sinceRef.current
      })
      if (!res?.ok || !res.seats) {
        return
      }
      const events = res.events ?? []
      const last = events.at(-1)
      if (last) {
        sinceRef.current = last.id
      }
      const fresh = baselineRef.current ? [] : events
      baselineRef.current = false
      setLive((current) => ({
        seats: res.seats ?? [],
        problems: res.problems ?? [],
        events: [...current.events, ...fresh].slice(-ROOM_LIVE_EVENT_CAP)
      }))
    } catch {
      // best-effort: build cũ chưa có handler hay IPC lỗi giữ nguyên state cũ
    }
  }, [room])
  useEffect(() => {
    // Build cũ/env test chưa có handler: không đăng ký gì. P1-4 — không poll:
    // refetch chỉ theo push sẵn có (bots:changed của room, tail của team-chat).
    const teamChatApi: typeof window.api.teamChat | undefined = window.api?.teamChat
    if (!enabled || typeof teamChatApi?.getRoomLive !== 'function') {
      return
    }
    sinceRef.current = 0
    baselineRef.current = true
    setLive(EMPTY_LIVE)
    void read()
    const offTail = teamChatApi.onTailChanged(() => {
      void read()
    })
    const offBots = onBotsChanged(() => {
      void read()
    })
    return () => {
      offTail()
      offBots()
    }
  }, [room, enabled, read])
  return live
}

/** Member + seat ghép theo tên (workers.name không phân biệt hoa thường), session thắng. */
export type RoomMemberLive = {
  bot: Bot
  working: boolean
  /** Dòng phụ "đang làm gì" từ ghế room; null khi không có ghế/công việc. */
  doing: string | null
}

export function roomMembersLive(
  members: readonly Bot[],
  seats: RoomLiveState['seats'],
  workingIds: ReadonlySet<string>
): RoomMemberLive[] {
  const byName = new Map(seats.map((seat) => [seat.name.toLowerCase(), seat]))
  return members.map((bot) => {
    const seat = byName.get(bot.name.toLowerCase())
    return {
      bot,
      working: workingIds.has(bot.id) || seat?.state === 'working',
      doing: seat?.task || null
    }
  })
}

const SEAT_DOT = 'animate-pulse bg-agent-working'

function MemberChip({ member }: { member: RoomMemberLive }): React.JSX.Element {
  return (
    <span
      className="flex min-w-0 items-center gap-1.5"
      data-member-state={member.working ? 'working' : 'idle'}
    >
      <span className="relative shrink-0">
        <BotAvatar bot={member.bot} className="size-5 rounded-full" />
        <span
          aria-hidden
          className={cn(
            'absolute -right-0.5 -bottom-0.5 size-2 rounded-full border border-background',
            member.working ? SEAT_DOT : 'bg-muted-foreground/50'
          )}
        />
      </span>
      <span className="min-w-0 truncate text-xs leading-4">
        <span className="font-medium">{member.bot.name}</span>
        {member.doing ? (
          <span className="text-muted-foreground">{` · ${member.doing}`}</span>
        ) : null}
      </span>
    </span>
  )
}

/** Strip đầu room: "vấn đề đang mở" (đỏ blocker / vàng chờ) + từng member live. */
export function BotGroupRoomLive({
  live,
  members,
  workingIds
}: {
  live: RoomLiveState
  members: readonly Bot[]
  workingIds: ReadonlySet<string>
}): React.JSX.Element | null {
  const membersLive = useMemo(
    () => roomMembersLive(members, live.seats, workingIds),
    [members, live.seats, workingIds]
  )
  if (membersLive.length === 0 && live.problems.length === 0) {
    return null
  }
  const blockers = live.problems.filter((p) => p.severity === 'blocker')
  const warns = live.problems.filter((p) => p.severity !== 'blocker')
  return (
    <div
      data-testid="bot-group-room-live"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-1.5"
    >
      {blockers.length > 0 && (
        <span
          data-testid="room-live-blocked-count"
          className="rounded-full bg-destructive/15 px-1.5 py-0.5 text-2xs font-semibold text-destructive"
        >
          {blockers.length} chặn
        </span>
      )}
      {warns.length > 0 && (
        <span
          data-testid="room-live-warn-count"
          className="rounded-full bg-agent-question/15 px-1.5 py-0.5 text-2xs font-semibold text-agent-question-text"
        >
          {warns.length} chờ
        </span>
      )}
      {live.problems.slice(0, 2).map((p) => (
        <span
          key={`${p.kind}:${p.title}`}
          className={cn(
            'text-2xs',
            p.severity === 'blocker' ? 'text-destructive/90' : 'text-agent-question'
          )}
        >
          {p.title}
        </span>
      ))}
      {membersLive.map((member) => (
        <MemberChip key={member.bot.id} member={member} />
      ))}
    </div>
  )
}

const SEVERITY_TEXT: Record<string, string> = {
  blocker: 'text-destructive',
  warn: 'text-agent-question',
  info: 'text-chat-foreground-faint'
}

const SEVERITY_DOT: Record<string, string> = {
  blocker: 'bg-destructive',
  warn: 'bg-agent-question',
  info: 'bg-muted-foreground/50'
}

/** Một mục timeline: message gốc của room hoặc system line event live. */
export type TimelineItem<Msg> = {
  at: number
  message: Msg | null
  event: TeamChatRoomLiveEvent | null
}

/** Gép messages + events theo thời gian (event line rơi đúng chỗ nó xảy ra) — pure cho test. */
export function mergeTimeline<Msg extends { createdAt: number }>(
  messages: readonly Msg[],
  events: readonly TeamChatRoomLiveEvent[]
): TimelineItem<Msg>[] {
  return [
    ...messages.map((message) => ({
      at: message.createdAt,
      message,
      event: null as TeamChatRoomLiveEvent | null
    })),
    ...events.map((event) => ({ at: event.at, message: null as Msg | null, event }))
  ].sort((a, b) => a.at - b.at)
}

function RoomEventLine({ event }: { event: TeamChatRoomLiveEvent }): React.JSX.Element {
  const severity = SEVERITY_TEXT[event.severity] ? event.severity : 'info'
  return (
    <p
      data-room-severity={severity}
      className={cn('flex items-baseline gap-2 text-2xs', SEVERITY_TEXT[severity])}
    >
      <span
        aria-hidden
        className={cn('size-1.5 shrink-0 translate-y-[-1px] rounded-full', SEVERITY_DOT[severity])}
      />
      <span className="min-w-0 truncate">{event.text}</span>
    </p>
  )
}

export function roomEventKey(event: TeamChatRoomLiveEvent): string {
  return `live:${event.id}`
}

export type BotGroupRoomLiveInfo = {
  live: RoomLiveState
  workingIds: ReadonlySet<string>
}

export function useBotGroupRoomLiveInfo({
  group,
  sessions,
  isVisible
}: {
  group: BotGroup | undefined
  sessions: ReadonlyMap<string, { isWorking?: boolean }>
  isVisible: boolean
}): BotGroupRoomLiveInfo {
  const live = useRoomLive({ room: group?.name ?? '', enabled: isVisible && !!group })
  const workingIds = useMemo(
    () =>
      new Set(
        group
          ? group.members
              .filter((member) => sessions.get(member.sessionId)?.isWorking)
              .map((member) => member.botId)
          : []
      ),
    [group, sessions]
  )
  return { live, workingIds }
}

export { RoomEventLine }
