// HOI-59 SF-2 — builtin team-chat panel: rooms lane + messages + composer over teamChat:* IPC.
// Reads the same plugin storage slots the panel.html plugin polls (shim two-way until SF-5).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { AutonomyPanel } from './AutonomyPanel'
import { MissionControl } from './MissionControl'
import { SettingsDrawer } from './SettingsDrawer'
import { TicketsView } from './TicketsView'
import type { TeamChatSearchRow } from '../../../../../preload/api/team-chat-api'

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

type TeamChatProjects = {
  current?: string
  currentPath?: string
  root?: string
  items?: Array<{ name: string; path: string }>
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

// HOI-59 SF-2 — worktree auto-follow, port từ plugin panel.html:1218-1247.
/** Normalize a worktree path for comparison: \→/, trailing / off, lowercase. */
function normWtPath(p: unknown): string {
  return String(p || '')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase()
}

/** Room whose meta.worktree matches the focused worktree path, else null. */
function matchWorktreeRoom(rooms: TeamChatRoom[], wtPath: string | null): TeamChatRoom | null {
  const want = normWtPath(wtPath)
  if (!want) return null
  return rooms.find((r) => normWtPath(r.meta?.worktree) === want) ?? null
}

/** Room lane shows only the focused worktree's rooms + general (CEO 10/11 — no fallback). */
function filterRoomsForWorktree(
  rooms: TeamChatRoom[],
  wtPath: string | null
): TeamChatRoom[] {
  const want = normWtPath(wtPath)
  if (!want) return rooms
  return rooms.filter((r) => r.id === 'general' || normWtPath(r.meta?.worktree) === want)
}

/** Message kind from the leading marker (plugin renderContent k-* parity, panel.html:719-724). */
function kindOf(text: string): { kind: string; label: string; rest: string } | null {
  const markers: Array<[RegExp, string, string]> = [
    [/^\[PLAN\]\s*/, 'k-plan', '📋 Plan'],
    [/^DONE\s*/, 'k-done', '✅ Done'],
    [/^BLOCKED\s*/, 'k-blocked', '⛔ Blocked'],
    [/^\[DESIGN\]\s*/, 'k-design', '🎨 Design'],
    [/^\[MINDMAP\]\s*/, 'k-mindmap', '🧠 Mindmap'],
    [/^\[IMPACT\]\s*/, 'k-impact', '🔍 Impact'],
    [/^\[REVIEW\]\s*/, 'k-review', '🔎 Review'],
    [/^\[BUG\]\s*/, 'k-bug', '🔥 Bug']
  ]
  for (const [pattern, kind, label] of markers) {
    if (pattern.test(text)) return { kind, label, rest: text.replace(pattern, '') }
  }
  return null
}

// ── SF-2b widget parsers (plugin renderContent parity, panel.html:851-1000) ──

/** Meta JSON nhúng trong text: {kind:'gallery'|'form'|'approve', ...}. Regex plugin
 * dừng ở `}` đầu — hạn chế đã chấp nhận cho meta worker tự sinh (panel.html:913). */
function extractWidgetMeta(text: string, kind: string): Record<string, unknown> | null {
  if (!text) return null
  const match = new RegExp(`\\{\\s*"kind"\\s*:\\s*"${kind}"\\s*,([\\s\\S]*?)\\}`).exec(String(text))
  if (!match) return null
  try {
    const rest = JSON.parse(`{${match[1]}}`) as Record<string, unknown>
    rest.kind = kind
    return rest
  } catch {
    return null
  }
}

function parseApproveMeta(text: string): { ref: string } | null {
  const meta = extractWidgetMeta(text, 'approve')
  if (!meta || typeof meta.ref !== 'string' || !meta.ref) return null
  return { ref: meta.ref }
}

function parseGalleryMeta(text: string): string[] | null {
  const meta = extractWidgetMeta(text, 'gallery')
  if (!meta || !Array.isArray(meta.urls)) return null
  const urls = (meta.urls as unknown[])
    .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u))
    .slice(0, 4)
  return urls.length ? urls : null
}

function parseFormMeta(text: string): { ref: string; question: string; options: string[] } | null {
  const meta = extractWidgetMeta(text, 'form')
  if (!meta || typeof meta.ref !== 'string' || !meta.ref || !Array.isArray(meta.options)) return null
  const options = (meta.options as unknown[])
    .filter((o): o is string => typeof o === 'string' && Boolean(o))
    .slice(0, 8)
  if (!options.length) return null
  return { ref: meta.ref, question: typeof meta.question === 'string' ? meta.question : '', options }
}

/** Form [HỎI] — câu đánh số + option (a)(b); option label được phép chứa ngoặc lồng
 * (bug 13/11: `[^()]` từng giết cả option lẫn option kế). */
function parseAskForm(text: string): Array<{ n: string; q: string; opts: Array<{ letter: string; label: string }> }> | null {
  const questions: Array<{ n: string; q: string; opts: Array<{ letter: string; label: string }> }> = []
  String(text)
    .replace(/^\[HỎI\]\s*/, '')
    .split('\n')
    .forEach((line) => {
      const qm = line.match(/^\s*(\d+)[.)]\s+(.+)$/)
      if (!qm) return
      const body = qm[2]
      const q = body.replace(/\s*\([a-z]\)[\s\S]*$/, '').trim()
      const opts: Array<{ letter: string; label: string }> = []
      const re = /\(([a-z])\)\s*([\s\S]+?)(?=\s*\([a-z]\)|$)/g
      let om: RegExpExecArray | null
      while ((om = re.exec(body)) !== null) {
        opts.push({ letter: om[1], label: om[2].trim() })
      }
      questions.push({ n: qm[1], q, opts })
    })
  return questions.some((x) => x.opts.length) ? questions : null
}

/** Chip 📄 path .wakii trong tin mindmap (panel.html:733-739). */
function mindmapPathOf(text: string): string | null {
  const fm = String(text).match(/^\s*📄\s*(\S+\.wakii)\s*$/m)
  return fm ? fm[1] : null
}

/** Leaf name of a worktree path → sanitized room id (plugin nrRepo prefill parity). */
function wtPathLeaf(p: string | null | undefined): string {
  const seg = String(p || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
  const leaf = seg.length ? seg[seg.length - 1] : ''
  return leaf
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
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

const PLAN_TAGS: Partial<Record<string, string>> = {
  'k-plan': '[PLAN]',
  'k-design': '[DESIGN]',
  'k-mindmap': '[MINDMAP]',
  'k-impact': '[IMPACT]'
}

type ReplyFn = (text: string) => void

/** One message with interactive widgets (plugin renderContent 716-1000 parity). */
function MessageItem({
  message,
  isPending,
  mmLivePath,
  onReply
}: {
  message: TeamChatMessage
  isPending: boolean
  mmLivePath: string | null
  onReply: ReplyFn
}): React.JSX.Element {
  const marked = kindOf(message.text)
  const ask = message.text.startsWith('[HỎI]') ? parseAskForm(message.text) : null
  const approve = parseApproveMeta(message.text)
  const gallery = parseGalleryMeta(message.text)
  const formMeta = parseFormMeta(message.text)
  const mmPath = marked?.kind === 'k-mindmap' ? (mmLivePath ?? mindmapPathOf(message.text)) : null
  const [picks, setPicks] = useState<Record<string, string>>({})
  const [acted, setActed] = useState('')
  const planTag = marked ? PLAN_TAGS[marked.kind] : undefined
  const planPreview = (marked ? marked.rest : message.text)
    .replace(/^\[[A-Z]+\]\s*/, '')
    .split('\n')[0]
    .slice(0, 40)
  const body = marked ? marked.rest : message.text
  const askPicked = Object.keys(picks).sort().map((k) => k + picks[k]).join(' ')
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-muted-foreground">
        {message.from}
        {isPending ? ' ·' : ''}
      </span>
      {marked && (
        <span className="text-[11px] font-medium text-foreground" data-testid={`msg-kind-${marked.kind}`}>
          {marked.label}
        </span>
      )}
      {mmPath && (
        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground" data-testid="mm-file-chip">
          📄 {mmPath}
          {mmLivePath === mmPath ? ' · live' : ''}
        </span>
      )}
      <span className="whitespace-pre-wrap break-words text-xs text-foreground">{renderInline(body)}</span>
      {ask && (
        <div className="flex flex-col gap-1 rounded border border-border p-2" data-testid="ask-form">
          {ask.map((question) => (
            <div key={question.n} className="flex flex-col gap-1">
              <span className="text-xs text-foreground">
                {question.n}. {question.q}
              </span>
              <div className="flex flex-wrap gap-1">
                {question.opts.map((opt) => (
                  <button
                    key={opt.letter}
                    type="button"
                    className={`rounded border border-border px-2 py-0.5 text-[11px] ${
                      picks[question.n] === opt.letter ? 'bg-accent text-accent-foreground' : 'text-foreground'
                    }`}
                    onClick={() => setPicks((prev) => ({ ...prev, [question.n]: opt.letter }))}
                  >
                    {opt.letter}) {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button
            type="button"
            className="rounded bg-accent px-2 py-0.5 text-[11px] text-accent-foreground disabled:opacity-50"
            disabled={!askPicked || acted === 'ask'}
            onClick={() => {
              setActed('ask')
              onReply(`${askPicked} (trả lời form #${message.channel || 'general'})`)
            }}
          >
            {acted === 'ask' ? '→ đã gửi ✓' : askPicked ? `Gửi trả lời: ${askPicked}` : 'Chọn câu trả lời…'}
          </button>
        </div>
      )}
      {approve && (
        <button
          type="button"
          className="w-fit rounded bg-accent px-2 py-0.5 text-[11px] text-accent-foreground disabled:opacity-50"
          disabled={acted === 'approve'}
          data-testid="approve-chip"
          onClick={() => {
            setActed('approve')
            onReply(`${approve.ref} ok`)
          }}
        >
          {acted === 'approve' ? '→ đã duyệt ✓' : `✅ Duyệt ${approve.ref}`}
        </button>
      )}
      {gallery && (
        <div className="flex gap-1" data-testid="msg-gallery">
          {gallery.map((url) => (
            <img key={url} src={url} alt="gallery" className="h-16 w-24 rounded object-cover" />
          ))}
        </div>
      )}
      {formMeta && (
        <div className="flex flex-col gap-1 rounded border border-border p-2" data-testid="form-widget">
          <span className="text-xs text-foreground">{formMeta.question || formMeta.ref}</span>
          <div className="flex flex-wrap gap-1">
            {formMeta.options.map((opt) => (
              <button
                key={opt}
                type="button"
                className="rounded border border-border px-2 py-0.5 text-[11px] text-foreground"
                onClick={() => onReply(`${formMeta.ref} ${opt}`)}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}
      {planTag && (
        <div className="flex gap-1" data-testid="plan-actions">
          <button
            type="button"
            className="rounded border border-border px-2 py-0.5 text-[11px] text-foreground disabled:opacity-50"
            disabled={acted === 'plan-ok'}
            onClick={() => {
              setActed('plan-ok')
              onReply(`Duyệt ${planTag} ${message.from}: "${planPreview}" — Captain mở gate cho worker làm.`)
            }}
          >
            {acted === 'plan-ok' ? '→ đã duyệt ✓' : '✅ Duyệt'}
          </button>
          <button
            type="button"
            className="rounded border border-border px-2 py-0.5 text-[11px] text-foreground disabled:opacity-50"
            disabled={acted === 'plan-no'}
            onClick={() => {
              setActed('plan-no')
              onReply(`Yêu cầu sửa ${planTag} ${message.from}: "${planPreview}" — nêu điều cần đổi.`)
            }}
          >
            {acted === 'plan-no' ? '→ đã gửi ✓' : '✏️ Yêu cầu sửa'}
          </button>
        </div>
      )}
      {marked?.kind === 'k-bug' && (
        <button
          type="button"
          className="w-fit rounded border border-border px-2 py-0.5 text-[11px] text-foreground disabled:opacity-50"
          disabled={acted === 'bug-close'}
          data-testid="bug-close"
          onClick={() => {
            setActed('bug-close')
            onReply(`Duyệt [BUG] ${message.from}: "${planPreview}" — bug ĐÓNG.`)
          }}
        >
          {acted === 'bug-close' ? '→ đã đóng ✓' : '✅ Đã sửa — đóng bug'}
        </button>
      )}
    </div>
  )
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
  const [section, setSection] = useState<'chat' | 'autonomy' | 'tickets' | 'mission'>('chat')
  const [settingsOpen, setSettingsOpen] = useState(false)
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

  // Auto-follow (CEO 16/11): room khớp meta.worktree === currentPath thì mở;
  // focus có mà không room nào khớp → general + CTA card (không giữ room cũ).
  const wtHit = useMemo(() => matchWorktreeRoom(rooms, wtPath), [rooms, wtPath])
  const effectiveRoom = useMemo(() => {
    if (wtHit) return wtHit.id
    if (wtPath) return 'general'
    const name = worktreeName(activeWorktreeId)
    if (name && rooms.some((r) => r.id === name)) return name
    if (rooms.length && !rooms.some((r) => r.id === room)) return rooms[0].id
    return room
  }, [wtHit, wtPath, activeWorktreeId, rooms, room])
  useEffect(() => {
    if (effectiveRoom !== room) setRoom(effectiveRoom)
  }, [effectiveRoom, room])

  // Room status (captain adopt/mission) — refetch on room change + tail push.
  // Optional seam: older preload builds may not expose getRoomStatus yet.
  useEffect(() => {
    let cancelled = false
    void (window.api.teamChat.getRoomStatus?.({ room }) ?? Promise.resolve(null))
      .then((status) => {
        if (!cancelled) setRoomStatus(status)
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
  }, [room])

  /** Ask the worker for one older page; poll pageRes up to ~6 ticks (tick = 2s). */
  const loadOlder = useCallback((): void => {
    const roomNow = roomRef.current
    const landed = messagesRef.current.filter((m) => channelOf(m) === roomNow)
    const all = [...olderRef.current, ...landed]
    const oldest = all.length ? Math.min(...all.map((m) => m.at)) : Date.now()
    const sig = `p${Date.now()}`
    pageSigRef.current = sig
    void window.api.teamChat
      .pageReq({ sig, channel: roomNow, before: oldest })
      .then(async () => {
        for (let i = 0; i < 6; i++) {
          await new Promise((resolve) => setTimeout(resolve, 1000))
          const res = await window.api.teamChat.getPageRes({ sig }).catch((): null => null)
          if (!res || res.req !== sig || pageSigRef.current !== sig) return
          const parsed: TeamChatMessage[] = []
          for (const line of res.lines ?? []) {
            try {
              if (typeof line === 'string') parsed.push(JSON.parse(line) as TeamChatMessage)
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
              if (seen.has(m.at)) continue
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
            if (!res || res.sig !== sig) continue
            // room đổi giữa chừng — kết quả room cũ KHÔNG được lên màn (leak UI)
            if (res.channel && res.channel !== roomRef.current) return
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

  const onCreateRoom = useCallback((): void => {
    const leaf = wtPathLeaf(wtPath)
    if (!leaf) return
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
        <button
          type="button"
          className="rounded px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          aria-label={t('auto.components.right.sidebar.teamChat.settings', 'Settings')}
          data-testid="team-chat-settings-btn"
          onClick={() => setSettingsOpen((open) => !open)}
        >
          ⚙
        </button>
      </div>
      <div className="flex items-center gap-1 border-b border-border px-3 py-1" data-testid="team-chat-sections">
        {(['chat', 'autonomy', 'tickets', 'mission'] as const).map((key) => (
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
        <div className="flex flex-col gap-2 border-b border-border px-3 py-3" data-testid="wt-cta-card">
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
            <div className="flex max-h-32 flex-col overflow-y-auto border-b border-border px-3 py-1" data-testid="search-results">
              {searchRows.length ? (
                searchRows.map((row) => (
                  <div key={row.id} className="py-0.5 text-[11px] text-muted-foreground">
                    <span className="mr-1">{row.sender}</span>
                    <span className="text-foreground">{row.text}</span>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-muted-foreground">Không có tin khớp trong #{room}.</p>
              )}
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2">
            {hasOlder && section === 'chat' && (
              <button
                type="button"
                className="w-fit rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground"
                data-testid="load-older"
                onClick={loadOlder}
              >
                Tin cũ hơn
              </button>
            )}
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
        </>
      )}
      {section === 'autonomy' && <AutonomyPanel room={room} />}
      {section === 'tickets' && <TicketsView room={room} />}
      {section === 'mission' && <MissionControl room={room} />}
      {settingsOpen && <SettingsDrawer room={room} />}
    </div>
  )
}

export default TeamChatPanel
