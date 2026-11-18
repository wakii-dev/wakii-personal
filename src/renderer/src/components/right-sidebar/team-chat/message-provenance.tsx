// HOI-70 — provenance cho tin có số liệu (logic + chip, tách file để ≤ max-lines).
// Bài học HOI-50: số bịa trong report — reviewer không kiểm được số có thật.
// Data-only: dòng nguồn nhận diện theo prefix trong chính text tin (0 IPC/DB).
// Tin worker/captain chứa số liệu đo mà không kèm dòng nguồn → chip ⚠ cảnh báo.
import { MARKER_COLORS, tintOf } from './message-widgets'
import type { TeamChatMessage } from './room-utils'

/** Dòng nguồn trong tin: "Nguồn:/nguồn:/Source:/proof:" (mở đầu 🔗 hoặc bullet - * •). */
const SOURCE_LINE_RE = /^\s*(?:[-*•]\s*)?(?:🔗\s*)?(?:nguồn|source|proof)\s*[:：]/i

/** Số liệu đo: cặp 26/26, phần trăm 95%, thời lượng 120ms/5 phút/2 giờ. */
const METRICS_RE = /\b\d+\s*\/\s*\d+\b|\b\d+\s*%|\b\d+(?:\.\d+)?\s*(?:ms|phút|giờ)\b/i

export function provenanceLinesOf(text: string): string[] {
  return String(text || '')
    .split('\n')
    .filter((line) => SOURCE_LINE_RE.test(line))
    .map((line) => line.trim())
}

export function hasMetricsOf(text: string): boolean {
  return METRICS_RE.test(String(text || ''))
}

export type Provenance = { lines: string[]; missing: boolean }

/** Provenance của 1 tin: chỉ worker/captain; null = không áp dụng (owner/system, không số liệu). */
export function provenanceOf(message: TeamChatMessage): Provenance | null {
  if (message.role !== 'worker' && message.role !== 'captain') {
    return null
  }
  const lines = provenanceLinesOf(message.text)
  if (lines.length > 0) {
    return { lines, missing: false }
  }
  return hasMetricsOf(message.text) ? { lines: [], missing: true } : null
}

/** Chip 🔗 nguồn thu gọn (bấm mở) / chip ⚠ thiếu nguồn — reuse MARKER_COLORS (0 hex mới). */
export function ProvenanceChip({
  prov,
  open,
  onToggle
}: {
  prov: Provenance
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  if (prov.missing) {
    const mk = MARKER_COLORS['k-blocked'] ?? '#e07a7a'
    return (
      <span
        className="inline-flex flex-none items-center rounded-full border px-[6px] py-0 text-[10px] font-semibold"
        style={{ color: mk, background: tintOf(mk, 0.13), borderColor: tintOf(mk, 0.3) }}
        title="Reviewer: tin có số liệu nhưng không kèm dòng nguồn (Nguồn: …)"
        data-testid="msg-provenance-missing"
      >
        ⚠ thiếu nguồn
      </span>
    )
  }
  const mk = MARKER_COLORS['k-plan'] ?? '#6fbfcf'
  return (
    <button
      type="button"
      title="Mở/đóng nguồn số liệu trong tin"
      aria-expanded={open}
      className="inline-flex flex-none cursor-pointer items-center rounded-full border px-[6px] py-0 font-mono text-[9px] font-semibold hover:opacity-80"
      style={{ color: mk, background: tintOf(mk, 0.13), borderColor: tintOf(mk, 0.3) }}
      data-testid="msg-provenance-chip"
      onClick={onToggle}
    >
      🔗 nguồn{prov.lines.length > 1 ? ` ×${prov.lines.length}` : ''}
    </button>
  )
}

/** Hàng chip + khối nguồn mở của 1 tin — render dưới body (hàng header 305px đã chật). */
export function ProvenanceSection({
  prov,
  open,
  onToggle
}: {
  prov: Provenance
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  return (
    <>
      <div className="flex w-fit">
        <ProvenanceChip prov={prov} open={open} onToggle={onToggle} />
      </div>
      {open && prov.lines.length > 0 && (
        <div
          className="flex flex-col gap-[2px] rounded-md bg-muted px-2 py-1 font-mono text-[10px] text-muted-foreground"
          data-testid="msg-provenance-body"
        >
          {prov.lines.map((line, i) => (
            <span key={i} className="break-words">
              {line}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
