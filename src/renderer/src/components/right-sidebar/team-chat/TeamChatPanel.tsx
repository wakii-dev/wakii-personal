// HOI-59 SF-2 — builtin team-chat panel: rooms lane + messages + composer over teamChat:* IPC.
// Reads the same plugin storage slots the panel.html plugin polls (shim two-way until SF-5).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'

type TeamChatMessage = {
  at: number
  from: string
  role?: string
  channel?: string
  text: string
}

type TeamChatRoom = {
  id: string
  status: string
  feature: string | null
  run: string | null
  meta: Record<string, unknown> | null
  msgs: number
  lastAt: number
}

type TeamChatPanelProps = {
  isVisible?: boolean
}

/** Last path segment of a `repo::/path/to/name` worktree key, else the key itself. */
function worktreeName(activeWorktreeId: string | null): string | null {
  if (!activeWorktreeId) return null
  const path = activeWorktreeId.includes('::') ? activeWorktreeId.split('::')[1] : activeWorktreeId
  const segments = path.split('/').filter(Boolean)
  return segments.length ? segments[segments.length - 1] : null
}

/** Room channel for a message: absent channel belongs to general (plugin parity). */
function channelOf(message: TeamChatMessage): string {
  return message.channel || 'general'
}

function sameMessage(a: TeamChatMessage, b: TeamChatMessage): boolean {
  return a.from === b.from && a.text === b.text && channelOf(a) === channelOf(b)
}

/** Minimal inline markdown: `code`, **bold**, bare URLs. Full widgets stay in the plugin (SF-5). */
function renderInline(text: string): Array<string | React.JSX.Element> {
  const nodes: Array<string | React.JSX.Element> = []
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(https?:\/\/[^\s]+)/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('`')) {
      nodes.push(
        <code key={key++} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>)
    } else {
      nodes.push(
        <a key={key++} href={token} className="text-accent underline" target="_blank" rel="noreferrer">
          {token}
        </a>
      )
    }
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

export function TeamChatPanel({ isVisible = true }: TeamChatPanelProps): React.JSX.Element {
  const t = useTranslate()
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const [rooms, setRooms] = useState<TeamChatRoom[]>([])
  const [messages, setMessages] = useState<TeamChatMessage[]>([])
  const [room, setRoom] = useState('general')
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<TeamChatMessage[]>([])
  const pendingRef = useRef<TeamChatMessage[]>([])
  pendingRef.current = pending
  const roomRef = useRef(room)
  roomRef.current = room

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const [tail, roomList] = await Promise.all([
        window.api.teamChat.getTail(),
        window.api.teamChat.getRooms()
      ])
      setMessages(tail)
      setRooms(roomList)
      return
    } catch {
      return
    }
  }, [])

  // Initial load + live refetch on worker tail pushes.
  useEffect(() => {
    void refresh()
    return window.api.teamChat.onTailChanged(() => {
      void refresh()
    })
  }, [refresh])

  // Auto-select the room matching the active worktree; keep general as fallback.
  const effectiveRoom = useMemo(() => {
    const name = worktreeName(activeWorktreeId)
    if (name && rooms.some((r) => r.id === name)) return name
    if (rooms.length && !rooms.some((r) => r.id === room)) return rooms[0].id
    return room
  }, [activeWorktreeId, rooms, room])
  useEffect(() => {
    if (effectiveRoom !== room) setRoom(effectiveRoom)
  }, [effectiveRoom, room])

  // Drop pending entries the tail already carries; retry what never landed.
  useEffect(() => {
    if (!messages.length && !pendingRef.current.length) return
    const remaining = pendingRef.current.filter(
      (entry) => !messages.some((m) => sameMessage(m, entry))
    )
    setPending(remaining)
    if (!isVisible) return
    for (const entry of remaining) {
      if (entry.at <= Date.now() - 60000) continue // give up after 60s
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

  const onSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>): void => {
      event.preventDefault()
      const text = draft.trim()
      if (!text) return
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
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.id}
            </option>
          ))}
          {!rooms.some((r) => r.id === room) && <option value={room}>{room}</option>}
        </select>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2">
        {visible.map((m, index) => (
          <div key={`${m.at}-${m.from}-${index}`} className="flex flex-col gap-0.5">
            <span className="text-[11px] text-muted-foreground">
              {m.from}
              {pending.includes(m) ? ' ·' : ''}
            </span>
            <span className="whitespace-pre-wrap break-words text-xs text-foreground">
              {renderInline(m.text)}
            </span>
          </div>
        ))}
        {!visible.length && (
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
          placeholder={t('auto.components.right.sidebar.teamChat.composerPlaceholder', 'Message')}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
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
    </div>
  )
}

export default TeamChatPanel
