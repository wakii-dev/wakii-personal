// HOI-59 SF-2b — widget parsers + marker kinds (move verbatim từ message-item.tsx
// khi tách file ≤300 dòng cho mockup B feed/timeline; không đổi parser shape).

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

export function parseApproveMeta(text: string): { ref: string } | null {
  const meta = extractWidgetMeta(text, 'approve')
  if (!meta || typeof meta.ref !== 'string' || !meta.ref) {
    return null
  }
  return { ref: meta.ref }
}

export function parseGalleryMeta(text: string): string[] | null {
  const meta = extractWidgetMeta(text, 'gallery')
  if (!meta || !Array.isArray(meta.urls)) {
    return null
  }
  const urls = (meta.urls as unknown[])
    .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u))
    .slice(0, 4)
  return urls.length ? urls : null
}

export function parseFormMeta(
  text: string
): { ref: string; question: string; options: string[] } | null {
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
export type AskOption = { letter: string; label: string }
export type AskQuestion = { n: string; q: string; opts: AskOption[] }

export function parseAskForm(text: string): AskQuestion[] | null {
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

/** Hướng [DESIGN] đánh đầu dòng `A — mô tả` (2-6 hướng, CEO 18/11) → nút Chọn từng hướng. */
export function parseDesignDirections(text: string): { letter: string; label: string }[] | null {
  const dirs: { letter: string; label: string }[] = []
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*([A-F])\s*—\s*(.+)$/)
    if (m && !dirs.some((d) => d.letter === m[1])) {
      dirs.push({ letter: m[1], label: m[2].trim() })
    }
  }
  return dirs.length >= 2 && dirs.length <= 6 ? dirs : null
}

/** Chip 📄 path .wakii trong tin mindmap (panel.html:733-739). */
export function mindmapPathOf(text: string): string | null {
  const fm = String(text).match(/^\s*📄\s*(\S+\.wakii)\s*$/m)
  return fm ? fm[1] : null
}

/** Minimal inline markdown: `code`, **bold**, bare URLs. Full widgets stay in the plugin (SF-5). */
export function renderInline(text: string): (string | React.JSX.Element)[] {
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

export type ReplyFn = (text: string) => void
