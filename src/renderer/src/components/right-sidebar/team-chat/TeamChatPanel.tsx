// HOI-59 SF-2 — builtin team-chat panel: rooms lane + messages + composer over teamChat:* IPC.
// Reads the same plugin storage slots the panel.html plugin polls (shim two-way until SF-5).
// Helpers/types sống ở room-utils.ts, MessageItem ở message-item.tsx (tách max-lines).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { AutonomyPanel } from './AutonomyPanel'
import { MissionControl } from './MissionControl'
import { SettingsDrawer } from './SettingsDrawer'
import { TicketsView } from './TicketsView'
import { MessageItem } from './message-item'
import {
  channelOf,
  filterRoomsForWorktree,
  matchWorktreeRoom,
  sameMessage,
  worktreeName,
  wtPathLeaf,
  type TeamChatMessage,
  type TeamChatProjects,
  type TeamChatRoom
} from './room-utils'
import type { TeamChatSearchRow } from '../../../../../preload/api/team-chat-api'

type TeamChatPanelProps = {
  isVisible?: boolean
}

export function TeamChatPanel({ isVisible = true }: TeamChatPanelProps): React.JSX.Element {
  const t = useTranslate()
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
  // SF-2b — older-page + search state.
  const [older, setOlder] = useState<TeamChatMessage[]>([])
  const [hasOlder, setHasOlder] = useState(false)
  const [searchQ, setSearchQ] = useState('')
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

  /** Ask the worker for one older page; poll pageRes up to ~6 ticks (tick = 2s). */
  const loadOlder = useCallback((): Promise<void> => {
    const roomNow = roomRef.current
    const landed = messagesRef.current.filter((m) => channelOf(m) === roomNow)
    const all = [...olderRef.current, ...landed]
    const oldest = all.length ? Math.min(...all.map((m) => m.at)) : Date.now()
    const sig = `p${Date.now()}`
    pageSigRef.current = sig
    return window.api.teamChat
      .pageReq({ sig, channel: roomNow, before: oldest })
      .then(async () => {
        for (let i = 0; i < 6; i++) {
          await new Promise((resolve) => setTimeout(resolve, 1000))
          const res = await window.api.teamChat.getPageRes({ sig }).catch((): null => null)
          if (!res || res.req !== sig || pageSigRef.current !== sig) {
            return
          }
          const parsed: TeamChatMessage[] = []
          for (const line of res.lines ?? []) {
            try {
              if (typeof line === 'string') {
                parsed.push(JSON.parse(line) as TeamChatMessage)
              }
            } catch {
              // skip broken line
            }
          }
          if (!parsed.length) {
            setHasOlder(false)
            return
          }
          setOlder((prev) => {
            const seen = new Set(prev.map((m) => m.at))
            const fresh: TeamChatMessage[] = []
            for (const m of parsed) {
              if (seen.has(m.at)) {
                continue
              }
              seen.add(m.at)
              fresh.push(m)
            }
            return [...fresh, ...prev].sort((a, b) => a.at - b.at)
          })
          return
        }
      })
      .catch(() => {})
  }, [])

  const onChatScroll = useCallback((): void => {
    const el = scrollRef.current
    if (!el) {
      return
    }
    // Parity plugin (:1183): stick khi ở sát đáy; prepend Older giữ viewport.
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (el.scrollTop < 60 && hasOlder && !loadingOlderRef.current) {
      loadingOlderRef.current = true
      void loadOlder().finally(() => {
        loadingOlderRef.current = false
      })
    }
  }, [hasOlder, loadOlder])

  // SF-2b — room search: debounce 300ms → searchReq, poll searchRes (plugin HOI-54 parity).
  useEffect(() => {
    const query = searchQ.trim()
    if (!query) {
      setSearchRows(null)
      return
    }
    const timer = setTimeout(() => {
      const sig = `s${Date.now()}`
      searchPendingRef.current = true
      void window.api.teamChat
        .searchReq({ sig, channel: roomRef.current, query })
        .then(async () => {
          for (let i = 0; i < 6; i++) {
            await new Promise((resolve) => setTimeout(resolve, 500))
            const res = await window.api.teamChat.getSearchRes({ sig }).catch((): null => null)
            if (!res || res.sig !== sig) {
              continue
            }
            // room đổi giữa chừng — kết quả room cũ KHÔNG được lên màn (leak UI)
            if (res.channel && res.channel !== roomRef.current) {
              return
            }
            setSearchRows(res.rows ?? [])
            searchPendingRef.current = false
            return
          }
        })
        .catch(() => {})
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQ])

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

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="team-chat-panel">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="text-xs font-medium text-muted-foreground">
          {t('auto.components.right.sidebar.teamChat.room', 'Room')}
        </span>
        <select
          className="min-w-0 flex-1 rounded bg-background px-2 py-1 text-xs text-foreground"
          value={room}
          onChange={(event) => setRoom(event.target.value)}
          aria-label={t('auto.components.right.sidebar.teamChat.room', 'Room')}
        >
          {filterRoomsForWorktree(rooms, wtPath).map((r) => (
            <option key={r.id} value={r.id}>
              {r.id}
            </option>
          ))}
          {!filterRoomsForWorktree(rooms, wtPath).some((r) => r.id === room) && (
            <option value={room}>{room}</option>
          )}
        </select>
      </div>
      <div
        className="flex items-center gap-1 border-b border-border px-3 py-1"
        data-testid="team-chat-sections"
      >
        {(['chat', 'autonomy', 'tickets', 'mission', 'settings'] as const).map((key) => (
          <button
            key={key}
            type="button"
            className={`rounded px-2 py-0.5 text-[11px] ${
              section === key
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setSection(key)}
          >
            {t(`auto.components.right.sidebar.teamChat.section.${key}`, key)}
          </button>
        ))}
        {roomStatus && typeof roomStatus.captain === 'string' && (
          <span className="ml-auto text-[11px] text-muted-foreground" data-testid="room-status">
            👤 {roomStatus.captain}
          </span>
        )}
      </div>
      {showWtCta && section === 'chat' && (
        <div
          className="flex flex-col gap-2 border-b border-border px-3 py-3"
          data-testid="wt-cta-card"
        >
          <p className="text-xs text-muted-foreground">
            {t('auto.components.right.sidebar.teamChat.wtNoRoom', 'Worktree này chưa có room')}
          </p>
          <button
            type="button"
            className="rounded bg-accent px-3 py-1 text-xs text-accent-foreground"
            onClick={onCreateRoom}
          >
            {t('auto.components.right.sidebar.teamChat.createRoom', 'Tạo room')}
          </button>
        </div>
      )}
      {section === 'chat' && (
        <>
          <div className="flex items-center gap-2 border-b border-border px-3 py-1">
            <input
              type="text"
              className="min-w-0 flex-1 rounded bg-background px-2 py-0.5 text-[11px] text-foreground"
              value={searchQ}
              placeholder={t('auto.components.right.sidebar.teamChat.search', 'Tìm trong room…')}
              aria-label={t('auto.components.right.sidebar.teamChat.search', 'Tìm trong room…')}
              data-testid="team-chat-search"
              onChange={(event) => setSearchQ(event.target.value)}
            />
          </div>
          {searchRows && (
            <div
              className="flex max-h-32 flex-col overflow-y-auto scrollbar-sleek border-b border-border px-3 py-1"
              data-testid="search-results"
            >
              {searchRows.length ? (
                searchRows.map((row) => (
                  <div key={row.id} className="py-0.5 text-[11px] text-muted-foreground">
                    <span className="mr-1">{row.sender}</span>
                    <span className="text-foreground">{row.text}</span>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Không có tin khớp trong #{room}.
                </p>
              )}
            </div>
          )}
          <div
            ref={scrollRef}
            className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scrollbar-sleek px-3 py-2"
            data-testid="chat-scroll"
            onScroll={onChatScroll}
          >
            {older.map((m, index) => (
              <MessageItem
                key={`o-${m.at}-${m.from}-${index}`}
                message={m}
                isPending={false}
                mmLivePath={typeof roomStatus?.mindmap === 'string' ? roomStatus.mindmap : null}
                onReply={onReply}
              />
            ))}
            {visible.map((m, index) => (
              <MessageItem
                key={`${m.at}-${m.from}-${index}`}
                message={m}
                isPending={pending.includes(m)}
                mmLivePath={typeof roomStatus?.mindmap === 'string' ? roomStatus.mindmap : null}
                onReply={onReply}
              />
            ))}
            {!visible.length && !older.length && (
              <p className="text-xs text-muted-foreground">
                {t('auto.components.right.sidebar.teamChat.empty', 'No messages yet')}
              </p>
            )}
          </div>
          <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-border p-2">
            <textarea
              className="max-h-32 min-h-8 flex-1 resize-none rounded bg-background px-2 py-1 text-xs text-foreground"
              value={draft}
              rows={1}
              placeholder={t(
                'auto.components.right.sidebar.teamChat.composerPlaceholder',
                'Message'
              )}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (!isImeOwnedKeyboardEvent(event) && event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  ;(event.currentTarget.form as HTMLFormElement).requestSubmit()
                }
              }}
            />
            <button
              type="submit"
              className="rounded bg-accent px-3 py-1 text-xs text-accent-foreground disabled:opacity-50"
              disabled={!draft.trim()}
            >
              {t('auto.components.right.sidebar.teamChat.send', 'Send')}
            </button>
          </form>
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
