// HOI-59 SF-2 — builtin team-chat panel: rooms lane + messages + composer over teamChat:* IPC.
// Reads the same plugin storage slots the panel.html plugin polls (shim two-way until SF-5).
// Helpers/types ở room-utils.ts, MessageItem ở message-item.tsx, pane widgets ở
// chat-pane-widgets.tsx, older-page hook ở panel-hooks.ts (tách ≤300 dòng/mockup B).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { AutonomyPanel } from './AutonomyPanel'
import { countdownText } from './autonomy-countdown'
import { MissionControl } from './MissionControl'
import { SettingsDrawer } from './SettingsDrawer'
import { TicketsView } from './TicketsView'
import {
  ChatComposer,
  ChatMessageList,
  RoomSelectHeader,
  SearchBar,
  SectionTabs,
  WtCtaCard
} from './chat-pane-widgets'
import { useOlderPage, useRoomSearch, type TeamChatSearchFilters } from './panel-hooks'
import {
  channelOf,
  matchWorktreeRoom,
  sameMessage,
  worktreeName,
  wtPathLeaf,
  type TeamChatMessage,
  type TeamChatProjects,
  type TeamChatRoom
} from './room-utils'
import { WorkerProfilePopup } from './worker-profile'
// Item 6 — room live: strip ghế + vấn đề mở, events chèn role:'system' qua luồng message.
import { RoomLiveStrip, liveEventMessage, useRoomLive } from './room-live'
import type { TeamChatSearchRow } from '../../../../../preload/api/team-chat-api'

type TeamChatPanelProps = {
  isVisible?: boolean
}

export function TeamChatPanel({ isVisible = true }: TeamChatPanelProps): React.JSX.Element {
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const [rooms, setRooms] = useState<TeamChatRoom[]>([])
  const [messages, setMessages] = useState<TeamChatMessage[]>([])
  const [room, setRoom] = useState('general')
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<TeamChatMessage[]>([])
  const [wtPath, setWtPath] = useState<string | null>(null)
  const [projects, setProjects] = useState<TeamChatProjects | null>(null)
  const [section, setSection] = useState<'chat' | 'autonomy' | 'tickets' | 'mission' | 'settings'>(
    'chat'
  )
  const [roomStatus, setRoomStatus] = useState<Record<string, unknown> | null>(null)
  // HOI-69 — tên worker đang mở popup profile (click room-status chip).
  const [profileName, setProfileName] = useState<string | null>(null)
  // SF-2b — older-page + search state.
  const [older, setOlder] = useState<TeamChatMessage[]>([])
  const [hasOlder, setHasOlder] = useState(false)
  const [searchQ, setSearchQ] = useState('')
  // HOI-64 — filter sender/kind/thời gian cho room search.
  const [searchFilters, setSearchFilters] = useState<TeamChatSearchFilters>({})
  const [searchRows, setSearchRows] = useState<TeamChatSearchRow[] | null>(null)
  const pendingRef = useRef<TeamChatMessage[]>([])
  pendingRef.current = pending
  const roomRef = useRef(room)
  roomRef.current = room
  const olderRef = useRef<TeamChatMessage[]>([])
  olderRef.current = older
  const messagesRef = useRef<TeamChatMessage[]>([])
  messagesRef.current = messages
  const pageSigRef = useRef('')
  const searchPendingRef = useRef(false)
  // Chat scroll (CEO 18/11): stick-to-bottom + infinite scroll ở đầu danh sách.
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const stickRef = useRef(true)
  const loadingOlderRef = useRef(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const [tail, roomList, proj] = await Promise.all([
        window.api.teamChat.getTail(),
        window.api.teamChat.getRooms(),
        window.api.teamChat.getProjects().catch((): TeamChatProjects | null => null)
      ])
      setMessages(tail)
      setRooms(roomList)
      setProjects(proj)
      setWtPath(proj?.currentPath || null)
    } catch {
      // refresh là best-effort: lỗi mạng/IPC giữ nguyên state cũ
    }
  }, [])

  // Initial load + live refetch on worker tail pushes.
  useEffect(() => {
    void refresh()
    return window.api.teamChat.onTailChanged(() => {
      void refresh()
    })
  }, [refresh])

  // Auto-follow (CEO 16/11): room khớp meta.worktree === currentPath thì mở;
  // focus có mà không room nào khớp → general + CTA card (không giữ room cũ).
  const wtHit = useMemo(() => matchWorktreeRoom(rooms, wtPath), [rooms, wtPath])
  const effectiveRoom = useMemo(() => {
    if (wtHit) {
      return wtHit.id
    }
    if (wtPath) {
      return 'general'
    }
    const name = worktreeName(activeWorktreeId)
    if (name && rooms.some((r) => r.id === name)) {
      return name
    }
    if (rooms.length && !rooms.some((r) => r.id === room)) {
      return rooms[0].id
    }
    return room
  }, [wtHit, wtPath, activeWorktreeId, rooms, room])
  useEffect(() => {
    if (effectiveRoom !== room) {
      setRoom(effectiveRoom)
    }
  }, [effectiveRoom, room])

  // Room status (captain adopt/mission) — refetch on room change + tail push.
  // Optional seam: older preload builds may not expose getRoomStatus yet.
  // HOI-69 — popup profile gắn room: đổi room → đóng để khỏi query nhầm room.
  useEffect(() => {
    setProfileName(null)
  }, [room])
  useEffect(() => {
    let cancelled = false
    void (window.api.teamChat.getRoomStatus?.({ room }) ?? Promise.resolve(null))
      .then((status) => {
        if (!cancelled) {
          setRoomStatus(status)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [room, messages])

  // SF-2b — per-room state resets when the room changes (no stale older/search leak).
  useEffect(() => {
    setOlder([])
    setHasOlder(true)
    setSearchQ('')
    setSearchRows(null)
    // Mở room = về đáy (parity plugin stick rule: room đổi → stick).
    stickRef.current = true
  }, [room])

  // Countdown autonomy ở header tab row (CEO 19/11): enabled từ settings; mốc
  // đếm = lúc thấy enabled (poll anchor thực nằm trong worker main, renderer
  // không có — 07:00 rồi đếm xuống, cùng fallback AutonomyPanel dùng).
  const [autonomyEnabled, setAutonomyEnabled] = useState(false)
  const [enabledAt, setEnabledAt] = useState<number | null>(null)
  const [nowTick, setNowTick] = useState(() => Date.now())
  useEffect(() => {
    let cancelled = false
    void (window.api.teamChat.getAutonomySettings?.({ room }) ?? Promise.resolve(null))
      .then((res) => {
        if (!cancelled && res?.ok && res.settings) {
          setAutonomyEnabled(res.settings.enabled === true)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [room, messages])
  useEffect(() => {
    if (autonomyEnabled && enabledAt === null) {
      setEnabledAt(Date.now())
    }
    if (!autonomyEnabled && enabledAt !== null) {
      setEnabledAt(null)
    }
  }, [autonomyEnabled, enabledAt])
  // Interval chỉ khi enabled — hằng 1s làm vitest fake-timers runAllTimers
  // thấy infinite loop (tick không có điều kiện dừng).
  useEffect(() => {
    if (!autonomyEnabled) {
      return
    }
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [autonomyEnabled])
  const headerCountdown = autonomyEnabled ? countdownText(true, enabledAt, nowTick) : null

  // Item 6 — room live (ghế + vấn đề mở + events): poll IPC thuần + push tail,
  // chỉ chạy khi panel thấy được và tab chat đang mở (impact gate a).
  const live = useRoomLive({ room, enabled: isVisible && section === 'chat' })

  const loadOlder = useOlderPage({
    roomRef,
    messagesRef,
    olderRef,
    pageSigRef,
    setOlder,
    setHasOlder
  })
  // SF-2b — room search: debounce 300ms → searchReq, poll searchRes (plugin HOI-54 parity).
  useRoomSearch({ searchQ, roomRef, searchPendingRef, searchFilters, setSearchRows })

  const olderLenRef = useRef(0)
  const scrollMetricsRef = useRef({ sh: 0, st: 0 })

  const onChatScroll = useCallback((): void => {
    const el = scrollRef.current
    if (!el) {
      return
    }
    // Capture metrics mỗi scroll của user — bù prepend cần st MỚI NHẤT, không
    // phải st của render cuối (scroll không gây render).
    scrollMetricsRef.current = { sh: el.scrollHeight, st: el.scrollTop }
    // Parity plugin (:1183): stick khi ở sát đáy; prepend Older giữ viewport.
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (el.scrollTop < 60 && hasOlder && !loadingOlderRef.current) {
      loadingOlderRef.current = true
      void loadOlder().finally(() => {
        loadingOlderRef.current = false
      })
    }
  }, [hasOlder, loadOlder])

  // Remount tab chat (chat→tab khác→chat): stickRef stale=false + deps effect
  // [visible.length, older.length, room] không re-run → list kẹt đỉnh (CEO 18/11:
  // "nhấn qua lại giữa các tab thì scroll latest không hoạt động"). Vào lại chat =
  // stick reset + neo đáy ngay.
  useEffect(() => {
    if (section !== 'chat') {
      return
    }
    stickRef.current = true
    const el = scrollRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  }, [section])

  // Prepend older giữ viewport: đo scrollHeight trước/sau commit, bù scrollTop
  // đúng delta khi user đang cuộn lên (stick=false) — tin đang xem không trôi.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) {
      return
    }
    const { sh, st } = scrollMetricsRef.current
    if (older.length > olderLenRef.current && !stickRef.current) {
      const delta = el.scrollHeight - sh
      if (delta > 0) {
        el.scrollTop = st + delta
      }
    }
    olderLenRef.current = older.length
    scrollMetricsRef.current = { sh: el.scrollHeight, st: el.scrollTop }
  })

  const onReply = useCallback((text: string): void => {
    void window.api.teamChat.send({ text, channel: roomRef.current }).catch(() => {})
  }, [])

  // Drop pending entries the tail already carries; retry what never landed.
  useEffect(() => {
    if (!messages.length && !pendingRef.current.length) {
      return
    }
    const remaining = pendingRef.current.filter(
      (entry) => !messages.some((m) => sameMessage(m, entry))
    )
    setPending(remaining)
    if (!isVisible) {
      return
    }
    for (const entry of remaining) {
      if (entry.at <= Date.now() - 60000) {
        continue
      } // give up after 60s
      void window.api.teamChat
        .send({ text: entry.text, channel: channelOf(entry) })
        .then(() => {
          setPending((current) => current.filter((p) => p !== entry))
        })
        .catch(() => {
          // stays in outbox for the next tail push
        })
    }
  }, [messages, isVisible])

  const visible = useMemo(() => {
    const landed = messages.filter((m) => channelOf(m) === room)
    const optimistic = pending.filter(
      (p) => channelOf(p) === room && !landed.some((m) => sameMessage(m, p))
    )
    // Event live thành tin system cùng luồng message — anchor đáy (CEO 18/11)
    // tự theo qua dep visible.length, không render list riêng (impact gate c).
    const liveMessages = live.events.map((event) => liveEventMessage(event, room))
    return [...landed, ...liveMessages, ...optimistic].sort((a, b) => a.at - b.at)
  }, [messages, pending, room, live])

  // Auto-scroll đáy chuẩn chat: tin mới/room mới → xuống bottom, chỉ khi user
  // không đang cuộn lên (stickRef tự tắt qua onChatScroll khi xa đáy).
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [visible.length, older.length, room])

  const onSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>): void => {
      event.preventDefault()
      const text = draft.trim()
      if (!text) {
        return
      }
      setDraft('')
      const entry: TeamChatMessage = {
        at: Date.now(),
        from: 'owner',
        role: 'owner',
        channel: roomRef.current,
        text
      }
      setPending((current) => [...current, entry])
      void window.api.teamChat
        .send({ text, channel: entry.channel })
        .then(() => {
          // Keep pending until the worker round-trips it through the tail (dedupe on arrival).
        })
        .catch(() => {
          // outbox keeps the entry; next tail push retries
        })
    },
    [draft]
  )

  const onCreateRoom = useCallback((): void => {
    const leaf = wtPathLeaf(wtPath)
    if (!leaf) {
      return
    }
    void window.api.teamChat
      .roomCmd({ action: 'create', room: leaf, repo: projects?.current || leaf })
      .then(() => {
        void refresh()
      })
      .catch(() => {
        // slot write failed — user can retry the button
      })
  }, [wtPath, projects, refresh])

  // Empty-state CTA (plugin parity: panel.html:1037-1070) — focused worktree has
  // no room: show the create-room card next to general. Plugin host consumes the
  // roomCmd slot while the shim is two-way (builtin consumes it itself at SF-5).
  const showWtCta = Boolean(wtPath && rooms.length && !wtHit)
  const mmLivePath = typeof roomStatus?.mindmap === 'string' ? roomStatus.mindmap : null

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      data-testid="team-chat-panel"
    >
      <RoomSelectHeader rooms={rooms} room={room} wtPath={wtPath} onRoomChange={setRoom} />
      <SectionTabs
        section={section}
        onSection={setSection}
        roomStatus={roomStatus}
        autonomyCountdown={headerCountdown}
        onNameClick={setProfileName}
      />
      {profileName && (
        <WorkerProfilePopup room={room} name={profileName} onClose={() => setProfileName(null)} />
      )}
      {showWtCta && section === 'chat' && <WtCtaCard onCreateRoom={onCreateRoom} />}
      {section === 'chat' && (
        <>
          <RoomLiveStrip live={live} />
          <SearchBar
            searchQ={searchQ}
            onSearch={setSearchQ}
            searchRows={searchRows}
            room={room}
            filters={searchFilters}
            onFilters={setSearchFilters}
          />
          <ChatMessageList
            scrollRef={scrollRef}
            onScroll={onChatScroll}
            older={older}
            visible={visible}
            pending={pending}
            mmLivePath={mmLivePath}
            onReply={onReply}
          />
          <ChatComposer draft={draft} onDraft={setDraft} onSubmit={onSubmit} />
        </>
      )}
      {section === 'autonomy' && <AutonomyPanel room={room} />}
      {section === 'tickets' && <TicketsView room={room} />}
      {section === 'mission' && <MissionControl room={room} />}
      {section === 'settings' && <SettingsDrawer room={room} />}
    </div>
  )
}

export default TeamChatPanel
