// HOI-59 SF-2/SF-4 — MessageItem + widget parsers + sender template parity
// plugin panel.html (move verbatim từ TeamChatPanel.tsx khi tách file ≤400 dòng;
// template màu/timestamp/badge là parity panel.html:553-560, 627-663, 1140-1186).
import { useState } from 'react'
import type { TeamChatMessage } from './room-utils'

/** Message kind from the leading marker (plugin renderContent k-* parity, panel.html:719-724). */
export function kindOf(text: string): { kind: string; label: string; rest: string } | null {
  const markers: [RegExp, string, string][] = [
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
    if (pattern.test(text)) {
      return { kind, label, rest: text.replace(pattern, '') }
    }
  }
  return null
}

// ── SF-2b widget parsers (plugin renderContent parity, panel.html:851-1000) ──

/** Meta JSON nhúng trong text: {kind:'gallery'|'form'|'approve', ...}. Regex plugin
 * dừng ở `}` đầu — hạn chế đã chấp nhận cho meta worker tự sinh (panel.html:913). */
function extractWidgetMeta(text: string, kind: string): Record<string, unknown> | null {
  if (!text) {
    return null
  }
  const match = new RegExp(`\\{\\s*"kind"\\s*:\\s*"${kind}"\\s*,([\\s\\S]*?)\\}`).exec(String(text))
  if (!match) {
    return null
  }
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
  if (!meta || typeof meta.ref !== 'string' || !meta.ref) {
    return null
  }
  return { ref: meta.ref }
}

function parseGalleryMeta(text: string): string[] | null {
  const meta = extractWidgetMeta(text, 'gallery')
  if (!meta || !Array.isArray(meta.urls)) {
    return null
  }
  const urls = (meta.urls as unknown[])
    .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u))
    .slice(0, 4)
  return urls.length ? urls : null
}

function parseFormMeta(text: string): { ref: string; question: string; options: string[] } | null {
  const meta = extractWidgetMeta(text, 'form')
  if (!meta || typeof meta.ref !== 'string' || !meta.ref || !Array.isArray(meta.options)) {
    return null
  }
  const options = (meta.options as unknown[])
    .filter((o): o is string => typeof o === 'string' && Boolean(o))
    .slice(0, 8)
  if (!options.length) {
    return null
  }
  return {
    ref: meta.ref,
    question: typeof meta.question === 'string' ? meta.question : '',
    options
  }
}

/** Form [HỎI] — câu đánh số + option (a)(b); option label được phép chứa ngoặc lồng
 * (bug 13/11: `[^()]` từng giết cả option lẫn option kế). */
type AskOption = { letter: string; label: string }
type AskQuestion = { n: string; q: string; opts: AskOption[] }

function parseAskForm(text: string): AskQuestion[] | null {
  const questions: AskQuestion[] = []
  String(text)
    .replace(/^\[HỎI\]\s*/, '')
    .split('\n')
    .forEach((line) => {
      const qm = line.match(/^\s*(\d+)[.)]\s+(.+)$/)
      if (!qm) {
        return
      }
      const body = qm[2]
      const q = body.replace(/\s*\([a-z]\)[\s\S]*$/, '').trim()
      const opts: { letter: string; label: string }[] = []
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

/** Minimal inline markdown: `code`, **bold**, bare URLs. Full widgets stay in the plugin (SF-5). */
function renderInline(text: string): (string | React.JSX.Element)[] {
  const nodes: (string | React.JSX.Element)[] = []
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(https?:\/\/[^\s]+)/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index))
    }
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
        <a
          key={key++}
          href={token}
          className="text-accent underline"
          target="_blank"
          rel="noreferrer"
        >
          {token}
        </a>
      )
    }
    last = match.index + token.length
  }
  if (last < text.length) {
    nodes.push(text.slice(last))
  }
  return nodes
}

const PLAN_TAGS: Partial<Record<string, string>> = {
  'k-plan': '[PLAN]',
  'k-design': '[DESIGN]',
  'k-mindmap': '[MINDMAP]',
  'k-impact': '[IMPACT]'
}

type ReplyFn = (text: string) => void
export type { ReplyFn }

// ── Sender template parity plugin panel.html (ruling 1/11 + 13/11) ──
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

function tintOf(hex: string, alpha: number): string {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

type PanelMember = { av: string; nm: string; ti: string; color?: string }

function memberOf(m: TeamChatMessage): PanelMember {
  const f = String(m.from || '').toLowerCase()
  const d = DEFAULT_MEMBERS.find((x) => x.nm.toLowerCase() === f)
  if (d) {
    return { av: d.av, nm: m.from, ti: d.ti, color: d.color }
  }
  if (m.role === 'owner') {
    return { av: '👑', nm: m.from, ti: ROLE_TITLE.owner ?? 'Wakii' }
  }
  if (m.role === 'captain') {
    return {
      av: '🧭',
      nm: m.from,
      ti: ROLE_TITLE.captain ?? 'Điều phối (PM)',
      color: DEFAULT_COLOR_BY_NAME.captain
    }
  }
  if (m.role === 'system') {
    return { av: '⚙️', nm: m.from, ti: ROLE_TITLE.system ?? 'Hệ thống' }
  }
  return { av: (f[0] || '?').toUpperCase(), nm: m.from, ti: ROLE_TITLE[m.role ?? ''] || 'Worker' }
}

/** Timestamp giờ:phút cạnh tên (parity panel.html fmt, :1031). */
function fmt(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** One message with interactive widgets + chat template (plugin renderContent parity). */
export function MessageItem({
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
  const askPicked = Object.keys(picks)
    .sort()
    .map((k) => k + picks[k])
    .join(' ')
  const mem = memberOf(message)
  const wc =
    message.role === 'owner' ? null : (hexColorOf(mem.color) ?? colorOf(message.from || ''))
  return (
    <div
      className={`flex gap-2 ${message.role === 'owner' ? 'flex-row-reverse' : ''}`}
      data-testid="chat-msg-row"
    >
      <div
        className="flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs"
        style={
          wc
            ? { background: tintOf(wc, 0.22), border: `1.5px solid ${tintOf(wc, 0.6)}` }
            : undefined
        }
        title={mem.nm + (mem.ti ? ` · ${mem.ti}` : '')}
        data-testid="msg-avatar"
      >
        {mem.av}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-baseline gap-1">
          <span className="text-[11px] font-medium" style={wc ? { color: wc } : undefined}>
            {message.from}
            {isPending ? ' ·' : ''}
          </span>
          {mem.ti && mem.ti !== message.from && (
            <span className="text-[10px] text-muted-foreground" data-testid="msg-role-badge">
              {mem.ti}
            </span>
          )}
          {message.channel && message.channel !== 'general' && (
            <span className="text-[10px] text-muted-foreground">#{message.channel}</span>
          )}
          <span className="ml-auto text-[10px] text-muted-foreground" data-testid="msg-time">
            {fmt(message.at)}
          </span>
        </div>
        {marked && (
          <span
            className="text-[11px] font-medium text-foreground"
            data-testid={`msg-kind-${marked.kind}`}
          >
            {marked.label}
          </span>
        )}
        {mmPath && (
          <span
            className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
            data-testid="mm-file-chip"
          >
            📄 {mmPath}
            {mmLivePath === mmPath ? ' · live' : ''}
          </span>
        )}
        <span className="whitespace-pre-wrap break-words text-xs text-foreground">
          {renderInline(body)}
        </span>
        {ask && (
          <div
            className="flex flex-col gap-1 rounded border border-border p-2"
            data-testid="ask-form"
          >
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
                        picks[question.n] === opt.letter
                          ? 'bg-accent text-accent-foreground'
                          : 'text-foreground'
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
              {acted === 'ask'
                ? '→ đã gửi ✓'
                : askPicked
                  ? `Gửi trả lời: ${askPicked}`
                  : 'Chọn câu trả lời…'}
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
          <div
            className="flex flex-col gap-1 rounded border border-border p-2"
            data-testid="form-widget"
          >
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
                onReply(
                  `Duyệt ${planTag} ${message.from}: "${planPreview}" — Captain mở gate cho worker làm.`
                )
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
                onReply(
                  `Yêu cầu sửa ${planTag} ${message.from}: "${planPreview}" — nêu điều cần đổi.`
                )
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
    </div>
  )
}
