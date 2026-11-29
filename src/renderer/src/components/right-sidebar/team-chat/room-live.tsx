// Item 6 — room live: trạng thái từng ghế + dòng "vấn đề đang mở" đầu room, và
// events mới chèn role:'system' qua message flow chuẩn (impact gate c — anchor
// đáy không phá). Poll IPC thuần 15s + push onTailChanged, chỉ chạy khi room
// hiển thị (gate a — không spawn CLI, đọc main-side room-filtered).
import { useCallback, useEffect, useRef, useState } from 'react'
import type { TeamChatRoomLiveEvent } from '../../../../../preload/api/team-chat-api'

export type RoomLiveState = {
  seats: { name: string; agent: string; state: string; task: string }[]
  problems: { kind: string; title: string; severity: string }[]
  events: TeamChatRoomLiveEvent[]
}

const EMPTY_LIVE: RoomLiveState = { seats: [], problems: [], events: [] }
const LIVE_POLL_MS = 15000
const LIVE_EVENT_CAP = 30

export function useRoomLive({ room, enabled }: { room: string; enabled: boolean }): RoomLiveState {
  const [live, setLive] = useState<RoomLiveState>(EMPTY_LIVE)
  const sinceRef = useRef(0)
  // Mở room: events gần đây chỉ làm baseline (tin chat trong room đã kể chuyện
  // đó) — chỉ events đến SAU khi mở mới thành dòng system.
  const baselineRef = useRef(true)
  const read = useCallback(async (): Promise<void> => {
    try {
      const res = await window.api.teamChat.getRoomLive?.({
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
        events: [...current.events, ...fresh].slice(-LIVE_EVENT_CAP)
      }))
    } catch {
      // best-effort: build cũ chưa có handler hay IPC lỗi giữ nguyên state cũ
    }
  }, [room])
  useEffect(() => {
    // Build cũ/env test chưa có handler: không đăng ký gì, hết timer thừa
    // (runAllTimers trong test hiện hữu không rơi vào loop vô hạn).
    if (!enabled || typeof window.api.teamChat.getRoomLive !== 'function') {
      return
    }
    sinceRef.current = 0
    baselineRef.current = true
    setLive(EMPTY_LIVE)
    void read()
    const timer = window.setInterval(() => void read(), LIVE_POLL_MS)
    const off = window.api.teamChat.onTailChanged(() => {
      void read()
    })
    return () => {
      window.clearInterval(timer)
      off()
    }
  }, [room, enabled, read])
  return live
}

const SEAT_DOT: Record<string, string> = {
  working: 'animate-pulse bg-agent-working',
  idle: 'bg-muted-foreground/40'
}

/** Strip đầu room: dòng "vấn đề đang mở" (đỏ/vàng) + từng ghế kèm dòng phụ đang làm gì. */
export function RoomLiveStrip({ live }: { live: RoomLiveState }): React.JSX.Element | null {
  if (live.seats.length === 0 && live.problems.length === 0) {
    return null
  }
  const blockers = live.problems.filter((p) => p.severity === 'blocker')
  const warns = live.problems.filter((p) => p.severity !== 'blocker')
  return (
    <div
      data-testid="room-live-strip"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1.5 text-[11px] leading-4"
    >
      {blockers.length > 0 && (
        <span
          data-testid="room-live-blocked-count"
          className="rounded-full bg-destructive/15 px-1.5 py-0.5 font-semibold text-destructive"
        >
          {blockers.length} chặn
        </span>
      )}
      {warns.length > 0 && (
        <span
          data-testid="room-live-warn-count"
          className="rounded-full bg-agent-question/15 px-1.5 py-0.5 font-semibold text-agent-question-text"
        >
          {warns.length} chờ
        </span>
      )}
      {live.problems.slice(0, 2).map((p) => (
        <span
          key={`${p.kind}:${p.title}`}
          className={p.severity === 'blocker' ? 'text-destructive/90' : 'text-agent-question'}
        >
          {p.title}
        </span>
      ))}
      {live.seats.map((seat) => (
        <span
          key={seat.name}
          className="flex min-w-0 items-center gap-1"
          data-testid="room-live-seat"
          data-seat-state={seat.state}
        >
          <span
            aria-hidden
            className={`size-1.5 shrink-0 rounded-full ${SEAT_DOT[seat.state] ?? SEAT_DOT.idle}`}
          />
          <span className="font-medium">{seat.name}</span>
          {seat.task ? <span className="text-muted-foreground">· {seat.task}</span> : null}
        </span>
      ))}
    </div>
  )
}

/** Event live → tin system (role:'system') chèn đúng luồng message, anchor đáy tự theo (gate c). */
export function liveEventMessage(
  event: TeamChatRoomLiveEvent,
  room: string
): {
  at: number
  from: string
  role: string
  channel: string
  text: string
  sev: string
  eid: number
} {
  return {
    at: event.at,
    from: 'live',
    role: 'system',
    channel: room,
    text: event.text,
    sev: event.severity,
    eid: event.id
  }
}
