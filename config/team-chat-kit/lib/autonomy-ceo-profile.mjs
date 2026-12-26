// HOI-38 slice 2 — CEO profile block: học chỉ thị lặp của CEO từ lịch sử room,
// ghép vào prompt captain headless để "ít hỏi thừa dần" (pure, không đụng DB).
// Input rows shape DB: {sender, role, payload, ts} — payload JSON chứa text.
// Owner = role 'owner' (DB thật: sender CEO / Hoi vu cùng role owner).

const MARKERS = new Set(['phải', 'không', 'luôn', 'cấm', 'đừng', 'hãy'])
const TOP_RULES_LIMIT = 8
const RECENT_LIMIT = 3
const RECENT_TEXT_CAP = 200
const SENTENCE_MIN = 8
const SENTENCE_MAX = 300

function parseText(payload) {
  try { return String(JSON.parse(payload).text ?? '') } catch { return '' }
}

function cleanToken(t) {
  return t.toLowerCase().replace(/[.,!?:;()"'"„“”\-–—]+/g, '')
}

function normalizeSentence(s) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.,!?:;]+$/g, '')
}

// 1 tin → các câu chứa marker-token (câu = dòng / ngắt câu đơn giản).
function directiveSentences(text) {
  const out = []
  for (const raw of String(text ?? '').split(/\n+|(?<=[.!?…])\s+/)) {
    const sentence = raw.trim()
    if (sentence.length < SENTENCE_MIN || sentence.length > SENTENCE_MAX) {continue}
    const hasMarker = sentence.split(/\s+/).some((t) => MARKERS.has(cleanToken(t)))
    if (hasMarker) {out.push(sentence)}
  }
  return out
}

export function ceoProfileBlock(rows) {
  const owner = (rows ?? [])
    .filter((r) => r?.role === 'owner' || r?.sender === 'owner')
    .map((r) => ({ ts: Number(r.ts) || 0, text: parseText(r.payload) }))
    .filter((m) => m.text)
  if (owner.length === 0) {return ''}

  // chỉ thị lặp: chuẩn hoá câu → dedupe + đếm tần suất, nhớ lần thấy cuối
  const freq = new Map()
  for (const m of owner) {
    for (const s of directiveSentences(m.text)) {
      const key = normalizeSentence(s)
      if (!key) {continue}
      const prev = freq.get(key)
      freq.set(key, { count: (prev?.count ?? 0) + 1, lastTs: Math.max(prev?.lastTs ?? 0, m.ts), sample: s })
    }
  }
  const topRules = [...freq.entries()]
    .sort((a, b) => b[1].count - a[1].count || b[1].lastTs - a[1].lastTs)
    .slice(0, TOP_RULES_LIMIT)
    .map(([, v]) => v)

  const recent = [...owner].sort((a, b) => a.ts - b.ts).slice(-RECENT_LIMIT)

  const lines = [
    'CEO đã chốt các rule dưới đây → áp dụng trực tiếp, KHÔNG hỏi lại:',
    ...topRules.map((r) => `- [${  r.count  } lần] ${  normalizeSentence(r.sample)}`),
    'Tin CEO gần nhất (ngữ cảnh):',
    ...recent.map((m, i) => `${i + 1  }. ${  m.text.length > RECENT_TEXT_CAP ? `${m.text.slice(0, RECENT_TEXT_CAP)}…` : m.text}`),
  ]
  return lines.join('\n')
}
