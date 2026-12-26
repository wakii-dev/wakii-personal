// chống drift (HOI-35 slice 1) — đối chiếu output lane (tin plan/done) với mục tiêu
// ticket gốc. Rule-based thuần: so keyword, KHÔNG gọi LLM.
//
// checkDrift({ticket, output}) → { verdict: 'on-track'|'drift'|'unsure', reasons[] }
//   - ticket: { identifier?, title, scopeIn?, scopeOut? } — title bắt buộc.
//   - output: string tin worker gửi về.
//   - on-track: overlap keyword đủ ngưỡng; drift: overlap = 0 (hoặc output rỗng);
//     unsure: overlap > 0 nhưng < ngưỡng, hoặc ticket không đủ keyword để so.

const DRIFT_THRESHOLD = 0.5

// stopword VN/EN cơ bản — từ vừa phải không mang tín hiệu mục tiêu.
const STOP = new Set(
  ('và của cho trong với là các một phải cần rồi nên nếu khi đến từ về bởi đều đã đang ' +
    'thì cũng nhưng hoặc theo làm được có không chưa sẽ phải lại nữa hết the a an of to for ' +
    'in with and or on at is are be been this that it its as by from into per via').split(' ')
)

function words(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9_@./-]+/)
    .filter(Boolean)
}

// Keyword mục tiêu: token ≥3 ký tự không stopword; token chứa '/' hoặc '.' (path,
// identifier dạng chấm) giữ nguyên dạng đầy đủ — tín hiệu mạnh nhất.
export function goalKeywords(ticket) {
  const t = ticket && ticket.title ? String(ticket.title) : ''
  const scopes = Array.isArray(ticket && ticket.scopeIn) ? ticket.scopeIn : []
  const raw = words(`${t  } ${  scopes.join(' ')}`)
  const kept = new Set()
  for (const w of raw) {
    if (w.includes('/') || (w.includes('.') && w.length > 3)) {kept.add(w)}
    else if (w.length >= 3 && !STOP.has(w)) {kept.add(w)}
  }
  return [...kept]
}

// output quá ngắn / rỗng → không có gì đối chiếu.
function outputTokens(output) {
  return new Set(words(output))
}

export function checkDrift({ ticket, output }) {
  const reasons = []
  const goals = goalKeywords(ticket)
  const out = outputTokens(output)
  const outText = String(output || '').trim()

  if (!goals.length) {
    reasons.push('ticket không trích được keyword mục tiêu (title rỗng hoặc toàn stopword) — không đối chiếu được')
    return { verdict: 'unsure', reasons }
  }
  if (!outText) {
    reasons.push('output rỗng — lane không báo gì để đối chiếu')
    reasons.push(`keyword mục tiêu không xuất hiện: ${  goals.join(', ')}`)
    return { verdict: 'drift', reasons }
  }

  const hit = goals.filter((g) => out.has(g))
  const ratio = hit.length / goals.length

  if (ratio >= DRIFT_THRESHOLD) {
    reasons.push(`overlap ${(ratio * 100).toFixed(0)}% ≥ ngưỡng ${DRIFT_THRESHOLD * 100}%`)
    reasons.push(`keyword trúng: ${  hit.join(', ')}`)
    return { verdict: 'on-track', reasons }
  }
  if (hit.length === 0) {
    reasons.push(`0/${goals.length} keyword mục tiêu xuất hiện trong output`)
    reasons.push(`keyword mục tiêu: ${  goals.join(', ')}`)
    return { verdict: 'drift', reasons }
  }
  reasons.push(`overlap ${(ratio * 100).toFixed(0)}% < ngưỡng ${DRIFT_THRESHOLD * 100}% (${hit.length}/${goals.length} keyword)`)
  reasons.push(`keyword trúng: ${  hit.join(', ')  }; thiếu: ${  goals.filter((g) => !hit.includes(g)).join(', ')}`)
  return { verdict: 'unsure', reasons }
}
