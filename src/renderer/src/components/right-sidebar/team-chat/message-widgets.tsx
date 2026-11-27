// MessageItem mockup B (feed/timeline, docs/superpowers/mockups/message-item/B-feed-timeline.html)
// — marker chip + card viền màu theo kind + skin widget. Palette --mk-* của mockup là
// dữ liệu màu động (như palette sender), surface dùng tokens shadcn (bg-card/bg-muted/border).
import type { AskQuestion } from './message-parsers'
import type { TeamChatMessage } from './room-utils'

type ReplyFn = (text: string) => void

/** Palette marker theo kind (mockup B :32-39). */
export const MARKER_COLORS: Record<string, string> = {
  'k-plan': '#6fbfcf',
  'k-done': '#8fcf7a',
  'k-blocked': '#e07a7a',
  'k-design': '#d98fb4',
  'k-mindmap': '#a08fd9',
  'k-impact': '#6fcfb4',
  'k-review': '#7fa8dc',
  'k-bug': '#e0a97a'
}
/** Màu done dùng cho picked/ok states (mockup B --mk-done). */
export const DONE_COLOR = MARKER_COLORS['k-done'] ?? '#8fcf7a'

export function tintOf(hex: string, alpha: number): string {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

/** Chip marker pill: dot + label, màu theo kind (mockup B .chip). */
export function MarkerChip({ kind, label }: { kind: string; label: string }): React.JSX.Element {
  const mk = MARKER_COLORS[kind] ?? '#7fa8dc'
  return (
    <span
      className="inline-flex w-fit items-center gap-1 rounded-full border px-2 py-[2px] text-[10.5px] font-semibold tracking-[0.2px]"
      style={{ color: mk, background: tintOf(mk, 0.13), borderColor: tintOf(mk, 0.3) }}
      data-testid={`msg-kind-${kind}`}
    >
      <span className="size-[6px] rounded-full bg-current" aria-hidden />
      {label}
    </span>
  )
}

/** Card gọn viền trái 2px màu kind (mockup B .card). */
export function FeedCard({
  kind,
  children
}: {
  kind?: string
  children: React.ReactNode
}): React.JSX.Element {
  const mk = kind ? (MARKER_COLORS[kind] ?? '#7fa8dc') : undefined
  return (
    <div
      className="flex flex-col gap-[5px] rounded-lg border border-border bg-card px-[9px] py-[7px]"
      style={mk ? { borderLeftColor: mk, borderLeftWidth: '2px' } : undefined}
    >
      {children}
    </div>
  )
}

/** Widget [HỎI]: câu hỏi + option pill + nút gửi (mockup B .widget/.opt/.send). */
export function AskFormWidget({
  ask,
  picks,
  askPicked,
  acted,
  onPick,
  onSend
}: {
  ask: AskQuestion[]
  picks: Record<string, string>
  askPicked: string
  acted: string
  onPick: (question: string, letter: string) => void
  onSend: () => void
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-[6px]" data-testid="ask-form">
      {ask.map((question) => (
        <div key={question.n} className="flex flex-col gap-1">
          <span className="text-[11.5px] leading-normal text-foreground">
            {question.n}. {question.q}
          </span>
          <div className="flex flex-wrap gap-1">
            {question.opts.map((opt) => {
              const picked = picks[question.n] === opt.letter
              return (
                <button
                  key={opt.letter}
                  type="button"
                  className="rounded-md border border-border bg-muted px-[9px] py-[3px] text-[10.5px] text-foreground hover:bg-accent"
                  style={
                    picked
                      ? {
                          background: tintOf(DONE_COLOR, 0.18),
                          borderColor: tintOf(DONE_COLOR, 0.5),
                          color: DONE_COLOR
                        }
                      : undefined
                  }
                  data-picked={picked ? 'true' : undefined}
                  onClick={() => onPick(question.n, opt.letter)}
                >
                  {opt.letter}) {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <button
        type="button"
        className={`w-fit rounded-md px-2.5 py-1 text-[10.5px] font-semibold disabled:opacity-45 ${
          acted === 'ask' ? 'text-foreground' : 'bg-accent text-accent-foreground'
        }`}
        style={
          acted === 'ask' ? { background: tintOf(DONE_COLOR, 0.18), color: DONE_COLOR } : undefined
        }
        disabled={!askPicked || acted === 'ask'}
        onClick={onSend}
      >
        {acted === 'ask'
          ? '→ đã gửi ✓'
          : askPicked
            ? `Gửi trả lời: ${askPicked}`
            : 'Chọn câu trả lời…'}
      </button>
    </div>
  )
}

/** Nút approve pill xanh (mockup B .approve). */
export function ApproveButton({
  approveRef,
  acted,
  onApprove
}: {
  approveRef: string
  acted: string
  onApprove: () => void
}): React.JSX.Element {
  const ok = acted === 'approve'
  return (
    <button
      type="button"
      className="inline-flex w-fit items-center gap-1 rounded-[7px] border px-3 py-[5px] text-[11px] font-semibold disabled:cursor-default"
      style={{
        background: tintOf(DONE_COLOR, ok ? 0.28 : 0.16),
        color: DONE_COLOR,
        borderColor: tintOf(DONE_COLOR, 0.4)
      }}
      disabled={ok}
      data-testid="approve-chip"
      onClick={onApprove}
    >
      {ok ? '→ đã duyệt ✓' : `✅ Duyệt ${approveRef}`}
    </button>
  )
}

/** Gallery 2 cột ảnh (mockup B .gal). */
export function GalleryWidget({ urls }: { urls: string[] }): React.JSX.Element {
  return (
    <div className="grid grid-cols-2 gap-1" data-testid="msg-gallery">
      {urls.map((url) => (
        <img
          key={url}
          src={url}
          alt="gallery"
          className="h-16 w-full cursor-zoom-in rounded-md border border-border object-cover"
        />
      ))}
    </div>
  )
}

/** Form widget: câu hỏi + option, bấm là gửi (mockup B .widget). */
export function FormWidget({
  question,
  options,
  onPick
}: {
  question: string
  options: string[]
  onPick: (opt: string) => void
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-[6px]" data-testid="form-widget">
      <span className="text-[11.5px] leading-normal text-foreground">{question}</span>
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            className="rounded-md border border-border bg-muted px-[9px] py-[3px] text-[10.5px] text-foreground hover:bg-accent"
            onClick={() => onPick(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Nút duyệt / yêu cầu sửa cho [PLAN]/[DESIGN]/[MINDMAP]/[IMPACT] (mockup B — màu kế thừa card). */
export function PlanActions({
  acted,
  onAct
}: {
  acted: string
  onAct: (act: 'plan-ok' | 'plan-no') => void
}): React.JSX.Element {
  return (
    <div className="flex gap-1" data-testid="plan-actions">
      <button
        type="button"
        className="rounded-md border border-border px-2 py-0.5 text-[10.5px] text-foreground hover:bg-accent disabled:opacity-50"
        disabled={acted === 'plan-ok'}
        onClick={() => onAct('plan-ok')}
      >
        {acted === 'plan-ok' ? '→ đã duyệt ✓' : '✅ Duyệt'}
      </button>
      <button
        type="button"
        className="rounded-md border border-border px-2 py-0.5 text-[10.5px] text-foreground hover:bg-accent disabled:opacity-50"
        disabled={acted === 'plan-no'}
        onClick={() => onAct('plan-no')}
      >
        {acted === 'plan-no' ? '→ đã gửi ✓' : '✏️ Yêu cầu sửa'}
      </button>
    </div>
  )
}

/** Nút Chọn A/B/C cho [DESIGN] multi-hướng; chọn xong disable tất cả (local state). */
export function DesignDirections({
  directions,
  picked,
  onPick
}: {
  directions: { letter: string; label: string }[]
  picked: string
  onPick: (letter: string) => void
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-1" data-testid="design-directions">
      {directions.map((d) => (
        <button
          key={d.letter}
          type="button"
          className="rounded-md border border-border px-2 py-0.5 text-[10.5px] text-foreground hover:bg-accent disabled:opacity-50"
          style={
            picked === d.letter
              ? {
                  background: tintOf(DONE_COLOR, 0.18),
                  borderColor: tintOf(DONE_COLOR, 0.5),
                  color: DONE_COLOR
                }
              : undefined
          }
          disabled={Boolean(picked)}
          data-testid={`design-pick-${d.letter}`}
          onClick={() => onPick(d.letter)}
        >
          {picked === d.letter ? `→ đã chọn ${d.letter} ✓` : `Chọn ${d.letter}`}
        </button>
      ))}
    </div>
  )
}

/** Nút đóng bug cho [BUG]. */
export function BugCloseButton({
  acted,
  onClose
}: {
  acted: string
  onClose: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="w-fit rounded-md border border-border px-2 py-0.5 text-[10.5px] text-foreground hover:bg-accent disabled:opacity-50"
      disabled={acted === 'bug-close'}
      data-testid="bug-close"
      onClick={onClose}
    >
      {acted === 'bug-close' ? '→ đã đóng ✓' : '✅ Đã sửa — đóng bug'}
    </button>
  )
}

// ── HOI-60 — tin system widget theo prefix (base dòng meta nhỏ 9f4b77c58e0 giữ nguyên) ──
/** Phân loại tin system: 🔄 poll → poll, ⚠/⚠️ → warning, 🤝/✅/🏖/🎟 → status, lạ → null. */
export function systemWidgetKindOf(text: string): 'poll' | 'warning' | 'status' | null {
  const t = String(text || '')
  if (t.startsWith('🔄 poll')) {
    return 'poll'
  }
  if (t.startsWith('⚠')) {
    return 'warning'
  }
  if (t.startsWith('🤝') || t.startsWith('✅') || t.startsWith('🏖') || t.startsWith('🎟')) {
    return 'status'
  }
  return null
}

/** Handle terminal term_… trong text (tin watchdog/stuck) — phục vụ nút Peek. */
export function termHandleOf(text: string): string | null {
  const m = String(text || '').match(/term_[A-Za-z0-9-]+/)
  return m ? (m[0] ?? null) : null
}

/** Badge màu kind — palette data tái dùng MARKER_COLORS (không hex mới). */
export function SystemBadge({ kind }: { kind: 'poll' | 'warning' | 'status' }): React.JSX.Element {
  const mk =
    kind === 'poll'
      ? (MARKER_COLORS['k-plan'] ?? '#6fbfcf')
      : kind === 'warning'
        ? (MARKER_COLORS['k-blocked'] ?? '#e07a7a')
        : (MARKER_COLORS['k-done'] ?? '#8fcf7a')
  return (
    <span
      className="flex-none rounded-full border px-1.5 py-0 text-[9px] font-semibold uppercase tracking-[0.3px]"
      style={{ color: mk, background: tintOf(mk, 0.13), borderColor: tintOf(mk, 0.3) }}
      data-testid="chat-system-status-badge"
    >
      {kind}
    </span>
  )
}

// ── HOI-61 — thread theo ticket HOI-xx ──
/** Mã ticket HOI-xx đầu tiên trong text (null nếu không có). */
export function ticketOf(text: string): string | null {
  const m = String(text || '').match(/HOI-\d+/)
  return m ? (m[0] ?? null) : null
}

/** Chip identifier nhỏ [HOI-xx] cạnh timestamp — reuse MARKER_COLORS (k-review). */
export function TicketChip({ code }: { code: string }): React.JSX.Element {
  const mk = MARKER_COLORS['k-review'] ?? '#7fa8dc'
  return (
    <span
      className="inline-flex flex-none items-center rounded-full border px-[6px] py-0 font-mono text-[9px] font-semibold"
      style={{ color: mk, background: tintOf(mk, 0.13), borderColor: tintOf(mk, 0.3) }}
      data-testid="msg-ticket-chip"
    >
      [{code}]
    </span>
  )
}

// ── HOI-62 — chip trạng thái tin owner (pending/landed/lỗi route) ──
// Data-only: trạng thái suy ra từ state sẵn (pending outbox trong TeamChatPanel),
// không thêm IPC/DB. Tin owner không trong pending = landed (tail thấy sameMessage);
// pending quá 60s = retry give-up (TeamChatPanel.tsx bỏ retry nhưng giữ entry) → ⚠.
export type OwnerMsgStatus = 'pending' | 'landed' | 'failed'

/** Ngưỡng give-up retry tin owner — parity TeamChatPanel.tsx (60000). */
export const OWNER_PENDING_GIVE_UP_MS = 60000

export function ownerStatusOf(message: TeamChatMessage, isPending: boolean): OwnerMsgStatus | null {
  if (message.role !== 'owner') {
    return null
  }
  if (!isPending) {
    return 'landed'
  }
  return Date.now() - message.at > OWNER_PENDING_GIVE_UP_MS ? 'failed' : 'pending'
}

// Màu reuse MARKER_COLORS (0 hex mới): pending = k-review, landed = k-done, lỗi = k-blocked.
const STATUS_META: Record<OwnerMsgStatus, { icon: string; color: string }> = {
  pending: { icon: '⏳', color: MARKER_COLORS['k-review'] ?? '#7fa8dc' },
  landed: { icon: '✅', color: MARKER_COLORS['k-done'] ?? '#8fcf7a' },
  failed: { icon: '⚠', color: MARKER_COLORS['k-blocked'] ?? '#e07a7a' }
}

/** Chip trạng thái 10px cạnh timestamp tin owner (parity TicketChip). */
export function StatusChip({ status }: { status: OwnerMsgStatus }): React.JSX.Element {
  const meta = STATUS_META[status]
  return (
    <span
      className="inline-flex flex-none items-center rounded-full border px-[6px] py-0 text-[10px] font-semibold"
      style={{
        color: meta.color,
        background: tintOf(meta.color, 0.13),
        borderColor: tintOf(meta.color, 0.3)
      }}
      data-testid="msg-status-chip"
    >
      {meta.icon}
    </span>
  )
}

export type { ReplyFn }
