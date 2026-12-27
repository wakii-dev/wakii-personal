// journal-clean — HOI-31: journal/room tự dọn open item cũ (context pack gọn).
// - sweepJournal: quyết định item nào tự đóng (nhắc cuối >48h), item nào trùng ý
//   (token-Jaccard) gộp vào item mới; item không khớp tin nào → state firstSeen,
//   câm quá 48h mới đóng. Pure — I/O nằm ở bin team-journal-clean.
// - packJournal: pack-side (team-context) — chỉ nạp item mở ≤14 ngày, item lạ
//   (chưa có trong state) coi như mới; trả lastSweepClosed cho Captain quét sáng.
const IDLE_MS = 48 * 3600_000
const PACK_MAX_AGE_MS = 14 * 24 * 3600_000
const DEDUPE_JACCARD = 0.5
const STOPWORDS = new Set([
  'ceo', 'captain', 'room', 'orca', 'wakii', 'done', 'ok', 'verify', 'report',
  'được', 'không', 'chờ', 'đang', 'cần', 'cho', 'của', 'và', 'với', 'the', 'and',
  'with', 'this', 'that', 'from', 'for', 'have', 'xong', 'review', 'batch',
])

// Tokenize: bỏ timestamp HH:MM, ngày dd/mm, @mention, #channel, token số-đầu,
// stopword chung — chỉ giữ token nội dung distinctive (≥4 ký tự).
export function tokenize(text) {
  const cleaned = String(text || '')
    .replace(/@\S+/g, ' ')
    .replace(/#\S+/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ')
  const out = []
  for (const m of cleaned.matchAll(/[\p{L}\p{N}][\p{L}\p{N}-]{3,}/gu)) {
    const tok = m[0].toLowerCase()
    if (/^\d/.test(tok)) {continue}
    if (STOPWORDS.has(tok)) {continue}
    out.push(tok)
  }
  return out
}

function itemTokens(item) {
  // token của item = nội dung dòng, bỏ marker checkbox
  return tokenize(item.raw.replace(/^-\s*\[[ xX]\]\s*/, ''))
}

function msgTokens(msg) {
  return tokenize(msg.text)
}

// Khớp item↔tin: chỉ đếm token HIẾM (df thấp so với N tin) — token phổ biến
// (watchdog/weaver xuất hiện trăm tin) không phải bằng chứng của item nào cả.
// ≥2 token hiếm chung, hoặc ≥1 token hiếm dài ≥9 ký tự.
export function tokenDf(msgs) {
  const df = new Map()
  for (const m of msgs) {
    for (const t of new Set(msgTokens(m))) {df.set(t, (df.get(t) || 0) + 1)}
  }
  return df
}

function isRare(df, nMsgs, tok) {
  return (df.get(tok) || 0) <= Math.max(2, 0.05 * nMsgs)
}

function matchItem(itemToks, msgTokSet, df, nMsgs) {
  let shared = 0
  let longShared = false
  for (const t of itemToks) {
    if (msgTokSet.has(t) && isRare(df, nMsgs, t)) {
      shared++
      if (t.length >= 9) {longShared = true}
    }
  }
  return shared >= 2 || (shared >= 1 && longShared)
}

// Ước tính tuổi item từ tin nhắn room (ts thật trong DB).
export function estimateAges(item, msgs, df) {
  const tokSet = itemTokens(item)
  const dfMap = df || tokenDf(msgs)
  let firstTs = null
  let lastTs = null
  for (const m of msgs) {
    if (matchItem(tokSet, new Set(msgTokens(m)), dfMap, msgs.length)) {
      if (firstTs === null || m.ts < firstTs) {firstTs = m.ts}
      if (lastTs === null || m.ts > lastTs) {lastTs = m.ts}
    }
  }
  return { firstTs, lastTs }
}

function jaccard(a, b) {
  const union = new Set([...a, ...b])
  let inter = 0
  for (const t of a) {if (b.has(t)) {
      inter++
    }}
  return union.size ? inter / union.size : 0
}

function closeLine(raw, marker) {
  const body = raw.replace(/^-\s*\[\s*\]\s*/, '')
  const d = new Date(marker.now)
  const dd = String(d.getUTCDate()).padStart(2, '0')
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  return { line: `- [x] ${body} — [auto-close ${dd}/${mm}] ${marker.reason}`, reason: marker.reason }
}

function fmtDay(ts) {
  const d = new Date(ts)
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

// sweep: trả { autoClose: string[], closeLines: Map(raw→line mới), state: state mới }
// items: [{raw, state}] — raw là dòng journal (đã trim); state là state tích lũy
// (state[raw] = {firstSeen, firstTs, lastTs}).
export function sweepJournal({ items, msgs = [], now, state = {}, idleMs = IDLE_MS }) {
  const nextState = { ...state }
  const closeLines = new Map()
  const autoClose = []
  const ages = new Map()
  const df = tokenDf(msgs)

  for (const item of items) {
    const est = estimateAges(item, msgs, df)
    const prev = nextState[item.raw] || {}
    ages.set(item.raw, est)
    nextState[item.raw] = {
      ...prev,
      firstTs: est.firstTs ?? prev.firstTs ?? null,
      lastTs: est.lastTs ?? prev.lastTs ?? null,
      firstSeen: est.firstTs ?? prev.firstSeen ?? now,
    }
  }

  // 1. Auto-close: item active (nhắc <48h) GIỮ; nhắc cuối >48h → đóng.
  const survivors = []
  for (const item of items) {
    const st = nextState[item.raw]
    const lastTs = st.lastTs
    const ageAnchor = st.firstTs ?? st.firstSeen
    const stale = lastTs != null
      ? (now - lastTs > idleMs && ageAnchor != null && now - ageAnchor > idleMs)
      : (now - st.firstSeen > idleMs)
    if (stale) {
      const { line } = closeLine(item.raw, {
        now,
        reason: lastTs != null
          ? `im >48h (nhắc cuối ${fmtDay(lastTs)})`
          : 'im >48h (không có tin nào nhắc)',
      })
      closeLines.set(item.raw, line)
      autoClose.push(item.raw)
    } else {
      survivors.push(item)
    }
  }

  // 2. Dedupe trên các item còn mở: Jaccard ≥ ngưỡng → giữ mới (lastTs mới hơn,
  //    ngang nhau thì dòng dưới file mới hơn), đóng item cũ ghi gộp vào.
  const tokSets = survivors.map((it) => new Set(itemTokens(it)))
  const lastTsOf = (raw) => nextState[raw].lastTs ?? nextState[raw].firstSeen ?? 0
  const duped = new Set()
  for (let i = 0; i < survivors.length; i++) {
    if (duped.has(i)) {continue}
    for (let j = i + 1; j < survivors.length; j++) {
      if (duped.has(j)) {continue}
      if (jaccard(tokSets[i], tokSets[j]) < DEDUPE_JACCARD) {continue}
      const a = lastTsOf(survivors[i].raw)
      const b = lastTsOf(survivors[j].raw)
      const keepIdx = a > b ? i : b > a ? j : Math.max(i, j)
      const dropIdx = keepIdx === i ? j : i
      duped.add(dropIdx)
      const drop = survivors[dropIdx]
      const keep = survivors[keepIdx]
      const { line } = closeLine(drop.raw, {
        now,
        reason: `trùng — gộp vào: "${keep.raw.replace(/^-\s*\[\s*\]\s*/, '')}"`,
      })
      closeLines.set(drop.raw, line)
      autoClose.push(drop.raw)
      if (dropIdx === i) {break}
    }
  }

  return { autoClose, closeLines, state: nextState }
}

// pack: trả { packOpen, oldOpenCount, lastSweepClosed, sweptAt, closedCount }
export function packJournal({ openLines, state = {}, closedCount = 0, now, maxAgeMs = PACK_MAX_AGE_MS }) {
  const meta = state.__meta__ || {}
  const packOpen = []
  let oldOpenCount = 0
  for (const raw of openLines) {
    const ent = state[raw]
    const firstTs = ent && (ent.firstTs ?? ent.firstSeen)
    if (firstTs && now - firstTs > maxAgeMs) {oldOpenCount++}
    else {packOpen.push(raw)}
  }
  return {
    packOpen,
    oldOpenCount,
    lastSweepClosed: meta.lastSweepClosed || [],
    sweptAt: meta.sweptAt || null,
    closedCount,
  }
}
