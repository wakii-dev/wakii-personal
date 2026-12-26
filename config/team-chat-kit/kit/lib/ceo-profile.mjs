// HOI-38 slice 1 — CEO profile: học thói quen Wakii từ lịch sử room (pure, không đụng DB).
// Input mảng messages {from, at, text} (at = epoch ms); tin của owner = from/role 'owner'.

// stopword vi+en tối thiểu — commonVerbs = từ hay dùng sau khi bỏ stopword
// (đơn giản, đủ dùng; nâng verb-detection thật là việc slice sau nếu cần).
const STOPWORDS = new Set([
  'và', 'của', 'các', 'được', 'không', 'có', 'là', 'một', 'những', 'cho', 'trong', 'đã', 'sẽ', 'cần',
  'này', 'kia', 'đó', 'với', 'từ', 'theo', 'như', 'mà', 'thì', 'cũng', 'vẫn', 'ra', 'đi', 'lại',
  'the', 'a', 'an', 'is', 'are', 'to', 'of', 'and', 'in', 'on', 'for', 'it', 'this', 'that', 'be',
  'nếu', 'khi', 'bị', 'bởi', 'về', 'nhé', 'ạ', 'em', 'anh', 'mình', 'ta',
])

const TOP_HOURS_LIMIT = 3
const TOP_VERBS_LIMIT = 5

export function profileFromMessages(messages) {
  const owner = (messages ?? []).filter((m) => m?.from === 'owner' || m?.role === 'owner')
  if (owner.length === 0) {
    return { topHours: [], avgLength: 0, questionRate: 0, commonVerbs: [] }
  }

  // giờ trong ngày (0-23) đếm theo at — top 3, sort count giảm dần, hoà → giờ nhỏ trước
  const hourCounts = new Map()
  const verbCounts = new Map()
  let lengthSum = 0
  let questionCount = 0
  for (const m of owner) {
    const at = Number(m.at)
    if (Number.isFinite(at)) {
      const h = new Date(at).getHours()
      hourCounts.set(h, (hourCounts.get(h) ?? 0) + 1)
    }
    const text = String(m.text ?? '')
    lengthSum += text.length
    if (text.includes('?')) {questionCount += 1}
    for (const w of text.toLowerCase().match(/[a-zà-ỹäöüéèêơưạ-ỹ]+/gi) ?? []) {
      if (!STOPWORDS.has(w) && w.length > 1) {verbCounts.set(w, (verbCounts.get(w) ?? 0) + 1)}
    }
  }

  const topHours = [...hourCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, TOP_HOURS_LIMIT)
    .map(([hour, count]) => ({ hour, count }))

  const commonVerbs = [...verbCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_VERBS_LIMIT)
    .map(([w]) => w)

  return {
    topHours,
    avgLength: Math.round(lengthSum / owner.length),
    questionRate: questionCount / owner.length,
    commonVerbs,
  }
}
