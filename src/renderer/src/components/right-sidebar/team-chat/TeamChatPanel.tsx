// HOI-59 SF-2 — builtin team-chat panel: rooms lane + messages + composer over teamChat:* IPC.
// Reads the same plugin storage slots the panel.html plugin polls (shim two-way until SF-5).
// Helpers/types ở room-utils.ts, MessageItem ở message-item.tsx, pane widgets ở
// chat-pane-widgets.tsx, older-page hook ở panel-hooks.ts (tách ≤300 dòng/mockup B).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { ChatComposer, ChatMessageList, RoomSelectHeader } from './chat-pane-widgets'
import { GateCard } from './GateCard'
import { useOlderPage } from './panel-hooks'
import {
  channelOf,
  matchWorktreeRoom,
  sameMessage,
  worktreeName,
  type TeamChatMessage,
  type TeamChatProjects,
  type TeamChatRoom
} from './room-utils'

type TeamChatPanelProps = {
  isVisible?: boolean
}

export function TeamChatPanel({ isVisible = true }: TeamChatPanelProps): React.JSX.Element {
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const [rooms, setRooms] = useState<TeamChatRoom[]>([])
  const [messages, setMessages] = useState<TeamChatMessage[]>([])
  const [room, setRoom] = useState('general')
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<TeamChatMessage[]>([])
  const [wtPath, setWtPath] = useState<string | null>(null)
  // SF-2b — older-page state.
  const [older, setOlder] = useState<TeamChatMessage[]>([])
  const [hasOlder, setHasOlder] = useState(false)
  const pendingRef = useRef<TeamChatMessage[]>([])
  pendingRef.current = pending
  const roomRef = useRef(room)
  roomRef.current = room
  const olderRef = useRef<TeamChatMessage[]>([])
  olderRef.current = older
  const messagesRef = useRef<TeamChatMessage[]>([])
  messagesRef.current = messages
  const pageSigRef = useRef('')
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

  // SF-2b — per-room state resets when the room changes (no stale older leak).
  useEffect(() => {
    setOlder([])
    setHasOlder(true)
    // Mở room = về đáy (parity plugin stick rule: room đổi → stick).
    stickRef.current = true
  }, [room])

  const loadOlder = useOlderPage({
    roomRef,
    messagesRef,
    olderRef,
    pageSigRef,
    setOlder,
    setHasOlder
  })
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
    return [...landed, ...optimistic]
  }, [messages, pending, room])

  // Task 6 — gate card: tin [PLAN] (gate <id>) pending → render card duyệt inline.
  const gateIds = useMemo(() => {
    const ids: string[] = []
    for (const m of visible) {
      const match = /\[PLAN\] \(gate ([a-z0-9-]+)\)/.exec(typeof m.text === 'string' ? m.text : '')
      if (match && !ids.includes(match[1])) {
        ids.push(match[1])
      }
    }
    return ids
  }, [visible])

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

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      data-testid="team-chat-panel"
    >
      <RoomSelectHeader rooms={rooms} room={room} wtPath={wtPath} onRoomChange={setRoom} />
      <ChatMessageList
        scrollRef={scrollRef}
        onScroll={onChatScroll}
        older={older}
        visible={visible}
        pending={pending}
        onReply={onReply}
      />
      {gateIds.map((id) => (
        <GateCard key={id} gateId={id} onResolved={() => void refresh()} />
      ))}
      <ChatComposer draft={draft} onDraft={setDraft} onSubmit={onSubmit} />
    </div>
  )
}

export default TeamChatPanel
