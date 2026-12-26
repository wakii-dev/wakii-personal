// intent-to-task (HOI-32 slice 1) — tự dịch 1 tin CEO tự nhiên thành task chuẩn.
// Rule-based thuần, KHÔNG gọi LLM. Output luôn kèm confidence + assumptions
// (mọi giá trị điền thay vì hỏi phải xuất hiện ở assumptions).
//
// shape: {
//   identifier: null,
//   title: string (≤80 ký tự),
//   scopeIn: string[], scopeOut: string[],
//   deadlineHint: number (phút, default 30),
//   size: 'S'|'M'|'L',   // S ≤10' & ≤2 file; L >40' hoặc >6 file hoặc đa hệ
//   confidence: 'high'|'mid'|'low',
//   assumptions: string[],
// }

const VERBS = [
  { re: /^(?:kiểm\s|test\s)/i, label: 'Kiểm', key: 'kiểm' },
  { re: /^(?:fix\s|sửa\s)/i, label: 'Fix', key: 'fix' },
  { re: /^(?:thêm\s|add\s)/i, label: 'Thêm', key: 'thêm' },
  { re: /^(?:làm\s|do\s)/i, label: 'Làm', key: 'làm' },
]

const DEFAULT_DEADLINE = 30

function deadlineFrom(text) {
  const m = /trong\s+(\d{1,3})\s*(?:phút|p\b|')/i.exec(text)
  if (m) {return { minutes: Math.max(1, Number.parseInt(m[1], 10)), explicit: true }}
  const m2 = /(\d{1,3})\s*phút/i.exec(text)
  if (m2) {return { minutes: Math.max(1, Number.parseInt(m2[1], 10)), explicit: true }}
  return { minutes: DEFAULT_DEADLINE, explicit: false }
}

// Đa hệ: nhắc ≥2 area khác nhau trong danh sách quen thuộc (bin/lib/db/kit/ui/panel/router/…).
const AREAS = /\b(bin|lib|db|kit|ui|panel|router|cron|watchdog|workflow|renderer|main)\b/gi
function isMultiSystem(text) {
  const found = new Set((text.toLowerCase().match(AREAS) || []))
  return found.size >= 2
}

function fileCountFrom(text) {
  const m = /(\d{1,2})\s*file/i.exec(text)
  return m ? Number.Number.parseInt(m[1], 10) : null
}

function scopeOutFrom(text) {
  const out = []
  const re = /không\s+(?:đụng|sửa|làm|chạm)\s+([^.;,]+)/gi
  let m
  while ((m = re.exec(text))) {out.push(m[1].trim())}
  return out
}

export function intentToTask(text) {
  const raw = String(text || '').trim()
  const assumptions = []
  const scopeOut = scopeOutFrom(raw)

  // Verb đầu câu (hoặc đầu tin). Không nhận ra → confidence low.
  let verb = null
  let body = raw
  const lower = raw.toLowerCase()
  for (const v of VERBS) {
    if (v.re.test(lower)) {
      verb = v
      body = raw.slice(raw.length - lower.length + v.key.length + 1) // phần sau verb
      break
    }
  }

  const dl = deadlineFrom(raw)
  if (!dl.explicit) {assumptions.push(`deadline không nói rõ → mặc định ${DEFAULT_DEADLINE} phút`)}

  // Cắt object: tới "trong N phút" / dấu chấm-phẩy / gạch/ngắt dòng.
  let object = body.split(/\btrong\s+\d{1,3}\s*(?:phút|p\b|')|[/.;—\n]/i)[0] || ''
  object = object.replace(/\btrong\s+\d{1,3}\s*phút.*$/i, '').trim()
  if (!object) {
    object = raw
    if (!verb) {assumptions.push('không nhận ra verb (fix/thêm/kiểm/làm) → title dùng nguyên văn tin')}
  }

  const files = fileCountFrom(raw)
  let size = 'M'
  if (dl.minutes <= 10 && (files === null || files <= 2) && !isMultiSystem(raw)) {
    size = 'S'
    if (files === null) {assumptions.push('size S suy từ deadline ≤10 phút (không nói số file)')}
  } else if (dl.minutes > 40 || (files !== null && files > 6) || isMultiSystem(raw)) {
    size = 'L'
    if (isMultiSystem(raw)) {assumptions.push('size L suy từ nhắc ≥2 hệ khác nhau')}
    else if (files !== null && files > 6) {assumptions.push(`size L suy từ ${files} file > 6`)}
    else {assumptions.push(`size L suy từ deadline ${dl.minutes} phút > 40`)}
  } else {
    assumptions.push('size mặc định M (không có tín hiệu S/L)')
  }

  let title = (verb ? `${verb.label  } ${  object}` : object).replace(/\s+/g, ' ').trim()
  if (title.length > 80) {title = `${title.slice(0, 77)}…`}

  const scopeIn = []
  if (verb) {scopeIn.push(`${verb.key} ${object}`)}
  else {scopeIn.push(raw)}
  if (dl.explicit) {scopeIn.push(`xong trong ~${dl.minutes} phút`)}

  // high = verb rõ (dịch được ý); mid = có verb nhưng thiếu deadline; low = không verb.
  let confidence = 'high'
  if (!verb) {confidence = 'low'}
  else if (!dl.explicit) {confidence = 'mid'}

  if (confidence === 'low' && scopeOut.length === 0) {
    assumptions.push('scope chưa tách được từ tin mơ hồ — cần CEO duyệt slice sau')
  }

  return {
    identifier: null,
    title,
    scopeIn,
    scopeOut,
    deadlineHint: dl.minutes,
    size,
    confidence,
    assumptions,
  }
}
