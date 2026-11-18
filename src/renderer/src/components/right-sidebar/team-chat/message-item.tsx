// MessageItem mockup B — feed/timeline (docs/superpowers/mockups/message-item/B-feed-timeline.html
// = source of truth): rail dọc + avatar node theo role, marker/widget nâng thành card.
// Parsers ở message-parsers.tsx, skin marker/widget ở message-widgets.tsx. Palette màu
// sender parity plugin panel.html (ruling 1/11 + 13/11); surface dùng tokens shadcn.
import { useState } from 'react'
import { displayNameOf, type TeamChatMessage } from './room-utils'
import {
  kindOf,
  mindmapPathOf,
  parseApproveMeta,
  parseAskForm,
  parseDesignDirections,
  parseFormMeta,
  parseGalleryMeta,
  renderInline,
  type ReplyFn
} from './message-parsers'
import {
  ApproveButton,
  AskFormWidget,
  BugCloseButton,
  DesignDirections,
  FeedCard,
  FormWidget,
  GalleryWidget,
  MarkerChip,
  PlanActions,
  StatusChip,
  SystemBadge,
  TicketChip,
  systemWidgetKindOf,
  termHandleOf,
  ticketOf,
  tintOf,
  ownerStatusOf
} from './message-widgets'
import { WorkerAvatar, avatarRoleOf } from './worker-avatar'

// ── Sender palette parity plugin panel.html:553-560, 627-663 ──
// 3 lớp màu: roster → palette mặc định theo tên → hash. Builtin panel CHƯA có seam
// roster (plugin đọc storage riêng) → lớp (a) rỗng, (b)+(c) parity đầy đủ.
const DEFAULT_MEMBERS = [
  { av: '🧭', nm: 'captain', ti: 'Điều phối (PM)', color: '#e07a7a' },
  { av: '🔨', nm: 'smith', ti: 'BE Developer', color: '#d98fb4' },
  { av: '🧵', nm: 'weaver', ti: 'FE Developer', color: '#7fa8dc' },
  { av: '🔥', nm: 'forge', ti: 'Infra / DevOps', color: '#e0a97a' },
  { av: '🧱', nm: 'mason', ti: 'QA / Tests', color: '#d9c26a' },
  { av: '🔭', nm: 'scout', ti: 'Research', color: '#c98fd9' },
  { av: '🛡️', nm: 'warden', ti: 'Reviewer', color: '#a08fd9' }
]
const ROLE_TITLE: Record<string, string> = {
  owner: 'Wakii',
  captain: 'Điều phối (PM)',
  worker: 'Worker',
  system: 'Hệ thống'
}
// Mỗi worker 1 màu riêng: palette cố định theo hash tên (panel.html:628).
const NAME_COLORS = [
  '#e07a7a',
  '#e0a97a',
  '#d9c26a',
  '#8fcf7a',
  '#6fcfb4',
  '#6fbfcf',
  '#7fa8dc',
  '#a08fd9',
  '#c98fd9',
  '#d98fb4'
]
/** Feed giữ 1 chiều đọc — tin owner chỉ nổi màu xanh riêng (mockup B --c-owner). */
const OWNER_COLOR = '#8fcf7a'

function hexColorOf(v: unknown): string | null {
  return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : null
}

const DEFAULT_COLOR_BY_NAME: Record<string, string> = {}
DEFAULT_MEMBERS.forEach((x) => {
  DEFAULT_COLOR_BY_NAME[x.nm.toLowerCase()] = x.color
})

function defaultColorOf(name: string): string | null {
  return DEFAULT_COLOR_BY_NAME[String(name || '').toLowerCase()] ?? null
}

function colorOf(name: string): string {
  const dc = defaultColorOf(name)
  if (dc) {
    return dc
  }
  let h = 0
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0
  }
  return NAME_COLORS[h % NAME_COLORS.length] ?? NAME_COLORS[0] ?? '#e07a7a'
}

type PanelMember = { av: string; nm: string; ti: string; color?: string }

function memberOf(m: TeamChatMessage): PanelMember {
  const f = String(m.from || '').toLowerCase()
  const d = DEFAULT_MEMBERS.find((x) => x.nm.toLowerCase() === f)
  if (d) {
    return { av: d.av, nm: displayNameOf(m.from), ti: d.ti, color: d.color }
  }
  if (m.role === 'owner') {
    return {
      av: '👑',
      nm: displayNameOf(m.from),
      ti: ROLE_TITLE.owner ?? 'Wakii',
      color: OWNER_COLOR
    }
  }
  if (m.role === 'captain') {
    return {
      av: '🧭',
      nm: displayNameOf(m.from),
      ti: ROLE_TITLE.captain ?? 'Điều phối (PM)',
      color: DEFAULT_COLOR_BY_NAME.captain
    }
  }
  if (m.role === 'system') {
    return { av: '⚙️', nm: displayNameOf(m.from), ti: ROLE_TITLE.system ?? 'Hệ thống' }
  }
  return {
    av: (f[0] || '?').toUpperCase(),
    nm: displayNameOf(m.from),
    ti: ROLE_TITLE[m.role ?? ''] || 'Worker'
  }
}

/** Timestamp giờ:phút cạnh tên (parity panel.html fmt, :1031). */
function fmt(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const PLAN_TAGS: Partial<Record<string, string>> = {
  'k-plan': '[PLAN]',
  'k-design': '[DESIGN]',
  'k-mindmap': '[MINDMAP]',
  'k-impact': '[IMPACT]'
}

// ── HOI-61 — thread theo ticket HOI-xx (data-only transform, render layer) ──
// Tin cùng mã HOI-\d+ + cùng kind-group (marker kind), liên tiếp với ≤5 tin không
// mã chen giữa → gộp card: tin cũ thu về đếm, tin mới nhất hiện text. Tin khác mã
// chen giữa phá nhóm; tin không mã/1 tin cô đơn render như cũ (chỉ thêm chip);
// tin system giữ nhánh riêng. Không đổi thứ tự flats trong feed.
export type TicketThreadItem =
  | { type: 'flat'; msg: TeamChatMessage }
  | { type: 'thread'; code: string; msgs: TeamChatMessage[] }

const TICKET_THREAD_GAP = 5

function kindGroupOf(m: TeamChatMessage): string {
  return kindOf(m.text)?.kind ?? ''
}

export function groupTicketThreads(messages: TeamChatMessage[]): TicketThreadItem[] {
  type Ctx = { code: string; kind: string; msgs: TeamChatMessage[]; gap: number }
  const out: TicketThreadItem[] = []
  let cur: Ctx | null = null
  const flush = (): void => {
    if (!cur) {
      return
    }
    if (cur.msgs.length >= 2) {
      out.push({ type: 'thread', code: cur.code, msgs: cur.msgs })
    } else {
      out.push({ type: 'flat', msg: cur.msgs[0] as TeamChatMessage })
    }
    cur = null
  }
  for (const m of messages) {
    const code = m.role === 'system' ? null : ticketOf(m.text)
    if (code && cur && code === cur.code && kindGroupOf(m) === cur.kind) {
      cur.msgs.push(m)
      cur.gap = 0
      continue
    }
    if (code && cur) {
      flush()
    }
    if (code) {
      cur = { code, kind: kindGroupOf(m), msgs: [m], gap: 0 }
      continue
    }
    if (cur) {
      cur.gap += 1
      if (cur.gap > TICKET_THREAD_GAP) {
        flush()
      }
    }
    out.push({ type: 'flat', msg: m })
  }
  flush()
  return out
}

/** One message = 1 hàng rail feed/timeline (mockup B .row/.node/.body). */
export function MessageItem({
  message,
  isPending,
  mmLivePath,
  onReply,
  hideTicketChip
}: {
  message: TeamChatMessage
  isPending: boolean
  mmLivePath: string | null
  onReply: ReplyFn
  /** HOI-61 — trong card thread chip đã ở header, tin mới nhất không lặp chip. */
  hideTicketChip?: boolean
}): React.JSX.Element {
  const marked = kindOf(message.text)
  const ask = message.text.startsWith('[HỎI]') ? parseAskForm(message.text) : null
  const approve = parseApproveMeta(message.text)
  const gallery = parseGalleryMeta(message.text)
  const formMeta = parseFormMeta(message.text)
  const mmPath = marked?.kind === 'k-mindmap' ? (mmLivePath ?? mindmapPathOf(message.text)) : null
  const [picks, setPicks] = useState<Record<string, string>>({})
  const [acted, setActed] = useState('')
  const designDirs = marked?.kind === 'k-design' ? parseDesignDirections(marked.rest) : null
  const [designPicked, setDesignPicked] = useState('')
  const avatarRole = avatarRoleOf(message.from, message.role)
  const planTag = marked ? PLAN_TAGS[marked.kind] : undefined
  const planPreview = (marked ? marked.rest : message.text)
    .replace(/^\[[A-Z]+\]\s*/, '')
    .split('\n')[0]
    .slice(0, 40)
  const body = marked ? marked.rest : message.text
  const askPicked = Object.keys(picks)
    .sort()
    .map((k) => k + picks[k])
    .join(' ')
  const mem = memberOf(message)
  const wc = hexColorOf(mem.color) ?? colorOf(message.from || '')
  const isSystem = message.role === 'system'
  // HOI-61 — chip identifier [HOI-xx] cạnh timestamp (chỉ tin worker/captain/owner;
  // tin system giữ nhánh meta riêng nên không chip).
  const ticket = isSystem || hideTicketChip ? null : ticketOf(message.text)
  // HOI-62 — chip trạng thái tin owner (⏳ pending / ✅ landed / ⚠ lỗi route)
  // cạnh timestamp; data-only từ pending outbox, tin khác role không chip.
  const ownerStatus = ownerStatusOf(message, isPending)
  // Tin system (poll/wake/RECEIPT/watchdog/autonomy cron) — dòng meta nhỏ khác
  // bậc tin captain/worker/owner (CEO 18/11): 1 dòng muted, icon nhỏ đầu dòng,
  // không avatar node/chip nền to; chỉ nổi nhẹ border-l muted.
  if (isSystem) {
    // HOI-60 — widget action theo prefix: poll → nút Poll now (ghi slot pollNow qua
    // IPC, parity AutonomyPanel), warning + term_ → Peek copy handle (KHÔNG gọi CLI
    // renderer), status → chỉ badge màu. Prefix lạ giữ nguyên dòng meta.
    const sysKind = systemWidgetKindOf(message.text)
    const sysTerm = sysKind === 'warning' ? termHandleOf(message.text) : null
    return (
      <div
        className="ml-[27px] flex items-center gap-1.5 border-l-2 border-border py-[3px] pl-2.5"
        data-testid="chat-msg-system-line"
      >
        <span className="flex-none text-[10px] opacity-70" aria-hidden>
          ⚙️
        </span>
        {sysKind && <SystemBadge kind={sysKind} />}
        <span
          className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[11px] text-muted-foreground"
          data-testid="chat-msg-system-text"
        >
          {message.text}
        </span>
        {sysKind === 'poll' && (
          <button
            type="button"
            className="flex-none rounded-md border border-border px-2 py-0.5 text-[10.5px] text-foreground hover:bg-accent disabled:opacity-50"
            disabled={acted === 'sys-poll'}
            data-testid="chat-system-poll-now"
            onClick={() => {
              setActed('sys-poll')
              void window.api?.teamChat?.pollNow?.({ at: Date.now() })?.catch(() => undefined)
            }}
          >
            {acted === 'sys-poll' ? '→ đã poll ✓' : 'Poll now'}
          </button>
        )}
        {sysTerm && (
          <button
            type="button"
            className="flex-none rounded-md border border-border px-2 py-0.5 text-[10.5px] text-foreground hover:bg-accent disabled:opacity-50"
            disabled={acted === 'sys-peek'}
            data-testid="chat-system-peek"
            onClick={() => {
              setActed('sys-peek')
              void navigator.clipboard?.writeText(sysTerm)?.catch(() => undefined)
            }}
          >
            {acted === 'sys-peek' ? '→ đã copy term ✓' : '🔍 Peek'}
          </button>
        )}
        <span className="flex-none text-[9.5px] text-muted-foreground opacity-60">
          {fmt(message.at)}
        </span>
      </div>
    )
  }
  const bodyText = (
    <span
      className={`whitespace-pre-wrap break-words ${isSystem ? 'text-[11px] text-muted-foreground' : 'text-sm leading-normal text-foreground'}`}
    >
      {renderInline(body)}
    </span>
  )
  return (
    <div className="relative flex gap-2.5 px-3.5 py-[7px]" data-testid="chat-msg-row">
      {/* rail dọc nối các node (mockup B .row::before) */}
      <div className="absolute bottom-0 left-[27px] top-0 w-[1.5px] bg-border" aria-hidden />
      <div
        className={`relative z-[1] mt-px flex flex-none items-center justify-center rounded-full border-[1.5px] text-xs ${
          isSystem ? 'ml-0.5 size-[22px] bg-background text-[10px]' : 'size-[26px] bg-muted'
        }`}
        style={
          mem.color
            ? { background: tintOf(mem.color, 0.2), borderColor: tintOf(mem.color, 0.6) }
            : undefined
        }
        title={mem.nm + (mem.ti ? ` · ${mem.ti}` : '')}
        data-testid="msg-avatar"
      >
        {avatarRole ? <WorkerAvatar role={avatarRole} size={14} /> : mem.av}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px] pt-px">
        <div className="flex items-baseline gap-[5px]">
          <span className="text-[11px] font-semibold" style={{ color: wc }}>
            {displayNameOf(message.from)}
            {isPending ? ' ·' : ''}
          </span>
          {mem.ti && mem.ti !== message.from && (
            <span className="text-[9.5px] text-muted-foreground" data-testid="msg-role-badge">
              {mem.ti}
            </span>
          )}
          {message.channel && message.channel !== 'general' && (
            <span className="text-[9.5px] text-muted-foreground">#{message.channel}</span>
          )}
          <span
            className="ml-auto text-[9.5px] text-muted-foreground opacity-60"
            data-testid="msg-time"
          >
            {fmt(message.at)}
          </span>
          {ticket && <TicketChip code={ticket} />}
          {ownerStatus && <StatusChip status={ownerStatus} />}
        </div>
        {marked && (
          <FeedCard kind={marked.kind}>
            <MarkerChip kind={marked.kind} label={marked.label} />
            {mmPath && (
              <span
                className="inline-flex w-fit items-center gap-1 rounded-md bg-muted px-[7px] py-[2px] font-mono text-[10.5px] text-muted-foreground"
                data-testid="mm-file-chip"
              >
                📄 {mmPath}
                {mmLivePath === mmPath ? ' · live' : ''}
              </span>
            )}
            {marked.kind !== 'k-mindmap' && bodyText}
          </FeedCard>
        )}
        {marked?.kind === 'k-mindmap' && bodyText}
        {!marked && bodyText}
        {ask && (
          <FeedCard>
            <AskFormWidget
              ask={ask}
              picks={picks}
              askPicked={askPicked}
              acted={acted}
              onPick={(question, letter) => setPicks((prev) => ({ ...prev, [question]: letter }))}
              onSend={() => {
                setActed('ask')
                onReply(`${askPicked} (trả lời form #${message.channel || 'general'})`)
              }}
            />
          </FeedCard>
        )}
        {approve && (
          <ApproveButton
            approveRef={approve.ref}
            acted={acted}
            onApprove={() => {
              setActed('approve')
              onReply(`${approve.ref} ok`)
            }}
          />
        )}
        {gallery && <GalleryWidget urls={gallery} />}
        {formMeta && (
          <FeedCard>
            <FormWidget
              question={formMeta.question || formMeta.ref}
              options={formMeta.options}
              onPick={(opt) => onReply(`${formMeta.ref} ${opt}`)}
            />
          </FeedCard>
        )}
        {planTag && !designDirs && (
          <PlanActions
            acted={acted}
            onAct={(act) => {
              setActed(act)
              onReply(
                act === 'plan-ok'
                  ? `Duyệt ${planTag} ${message.from}: "${planPreview}" — Captain mở gate cho worker làm.`
                  : `Yêu cầu sửa ${planTag} ${message.from}: "${planPreview}" — nêu điều cần đổi.`
              )
            }}
          />
        )}
        {designDirs && (
          <DesignDirections
            directions={designDirs}
            picked={designPicked}
            onPick={(letter) => {
              setDesignPicked(letter)
              onReply(`Chọn hướng ${letter}`)
            }}
          />
        )}
        {marked?.kind === 'k-bug' && (
          <BugCloseButton
            acted={acted}
            onClose={() => {
              setActed('bug-close')
              onReply(`Duyệt [BUG] ${message.from}: "${planPreview}" — bug ĐÓNG.`)
            }}
          />
        )}
      </div>
    </div>
  )
}
