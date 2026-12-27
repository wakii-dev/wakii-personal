// HOI-44 phần 2 — cam kết tự hoàn thành (commitment tracking): captain hứa
// "sẽ báo sau N phút" → router/brief ghi cam kết {nội dung, deadline} vào kv
// (máy đọc được). Tick mỗi 5 phút soi: đến hạn chưa làm → captain tự khôi phục
// + báo "trễ X phút, lý do" (dedupe claim 1 lần); quên >30 phút → nhắc CEO 1
// tin (notification). Cam kết hoàn thành → tick đóng (khớp token nội dung với
// tin captain sau đó — heuristic journal-clean: ≥2 token chung, hoặc ≥1 token
// ≥7 ký tự). Module thuần DI (pattern autonomy-notify.mjs).
export const COMMIT_KEY_PREFIX = 'team.chat.commit.'

// Nhận diện cam kết trong tin: "(sẽ báo|báo|xong|làm|hoàn thành|trình) sau N
// phút" — N ≤ 999. content = câu chứa match, cắt 120 ký tự.
export function parseCommitment(text, now = Date.now()) {
  if (typeof text !== 'string') {return null}
  const m = text.match(/\b(?:sau|trong)\s+(\d{1,3})\s*(?:phút|phut|min(?:utes)?|m\b|')/i)
  if (!m) {return null}
  const minutes = Number(m[1])
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 12 * 60) {return null}
  // Câu chứa match: chỉ cắt tại terminator CÓ SPACE xuống (. / ! / ? + space,
  // hoặc xuống dòng) — dấu chấm trong tên file (team-db.mjs) không phải hết câu.
  const idx = m.index || 0
  const TERM = /[.!?](?=\s)|\n/g
  let start = 0
  let tm
  while ((tm = TERM.exec(text)) !== null && tm.index < idx) {start = tm.index + 1}
  let end = text.length
  TERM.lastIndex = idx
  while ((tm = TERM.exec(text)) !== null) { end = tm.index; break }
  const content = text.slice(start, end).trim().slice(0, 120) || text.slice(0, 120).trim()
  return { content, minutes, deadlineAt: now + minutes * 60_000, createdAt: now }
}

// Tokenize cho khớp hoàn thành — lowercase, chữ/số ≥3 ký tự.
export function tokenize(text) {
  return String(text || '').toLowerCase().match(/[a-zà-ỹäöü0-9_]{3,}/giu) || []
}

// Cam kết hoàn thành khi tin captain sau đó khớp nội dung: ≥2 token chung,
// hoặc ≥1 token chung ≥7 ký tự (heuristic journal-clean). Token mẫu câu cam
// kết (sẽ/báo/sau/phút…) bị loại — 2 tin mẫu khác nhau phải KHÔNG khớp nhầm.
const COMMIT_STOPWORDS = new Set(['sẽ', 'báo', 'sau', 'phút', 'việc', 'trong', 'đúng', 'lúc',
  'ngay', 'rồi', 'lại', 'về', 'cho', 'và', 'của', 'này', 'kia', 'đã', 'không', 'có', 'the', 'and'])

export function commitmentMatches(commitContent, laterText) {
  const b = new Set(tokenize(laterText))
  let shared = 0
  let longShared = false
  for (const t of tokenize(commitContent)) {
    if (COMMIT_STOPWORDS.has(t)) {continue}
    if (b.has(t)) {
      shared++
      if (t.length >= 7) {longShared = true}
    }
  }
  return shared >= 2 || longShared
}

export function createCommitmentTracker({
  kvGet, // async (key) => string | null
  kvSet, // async (key, val) => void
  kvClaim, // async (key) => boolean — claim tin trễ/nhắc CEO nguyên tử
  postRoom, // async (room, text) => void
  notify, // optional async ({title, body}) => void — nhắc CEO quên >30'
  log = () => {},
  now = Date.now,
  tickEveryMs = 5 * 60_000, // soi mỗi 5 phút
  ceoNudgeAfterMs = 30 * 60_000, // quên >30' → nhắc CEO
}) {
  const lastTickAt = new Map() // room → ms lần soi cuối (throttle in-memory,
  // tick 2s gọi mỗi vòng là rẻ; tin trễ/nhắc CEO vẫn qua kvClaim chống trùng
  // nếu 2 host).
  const kCommit = (room) => COMMIT_KEY_PREFIX + room // 1 key JSON map per room

  async function listCommitments(room) {
    const raw = await kvGet(kCommit(room))
    let out = {}
    try { out = JSON.parse(raw || '{}') || {} } catch { out = {} }
    return out // id → {content, deadlineAt, createdAt}
  }

  // Router hook: tin captain mới → (1) đóng cam kết khớp nội dung, (2) ghi
  // cam kết mới nếu tin chứa "sau N phút". Trả cam kết mới (hoặc null).
  const observeCaptainMessage = async (room, text) => {
    const commits = await listCommitments(room)
    let closed = 0
    for (const [id, c] of Object.entries(commits)) {
      if (commitmentMatches(c.content, text)) {
        delete commits[id]
        closed++
      }
    }
    const parsed = parseCommitment(text, now())
    if (parsed) {
      const id = `${String(now())  }-${  Math.random().toString(36).slice(2, 7)}` // 2 tin cùng ms không đè nhau
      commits[id] = parsed
      await kvSet(kCommit(room), JSON.stringify(commits))
      return { recorded: parsed, closed }
    }
    if (closed > 0) {await kvSet(kCommit(room), JSON.stringify(commits))}
    return { recorded: null, closed }
  }

  // Tick soi: trễ → 1 tin "⏰ trễ X phút" (kvClaim 1 lần); quên >30' → notify
  // CEO (claim riêng). Hoàn thành do observeCaptainMessage đóng.
  const commitTick = async (room) => {
    const last = lastTickAt.get(room) || 0
    if (now() - last < tickEveryMs) {return { action: 'throttled' }}
    lastTickAt.set(room, now())
    const commits = await listCommitments(room)
    const late = []
    for (const [id, c] of Object.entries(commits)) {
      const overMs = now() - c.deadlineAt
      if (overMs <= 0) {continue}
      const lateMin = Math.round(overMs / 60_000)
      if (await kvClaim(`${COMMIT_KEY_PREFIX + room  }.late.${  id}`)) {
        late.push({ id, content: c.content, lateMin })
        try {
          await postRoom(room, `⏰ cam kết trễ ${  lateMin  } phút: "${  c.content
             }" — captain tự khôi phục NGAY + báo "trễ X phút, lý do" trong room #${  room  }.`)
        } catch (e) {
          log(`room #${  room  } post cam kết trễ lỗi: ${  (e && e.message) || e}`)
        }
      }
      if (overMs >= ceoNudgeAfterMs && (await kvClaim(`${COMMIT_KEY_PREFIX + room  }.nudge.${  id}`))) {
        try {
          await notify({
            title: `⏰ cam kết captain quên >${  Math.round(ceoNudgeAfterMs / 60_000)  } phút`,
            body: `"${  c.content  }" — trễ ${  lateMin  } phút · room #${  room  } · captain chưa tự khôi phục.`,
          })
        } catch (e) {
          log(`room #${  room  } notify nhắc CEO lỗi: ${  (e && e.message) || e}`)
        }
      }
    }
    return { action: 'checked', late: late.length }
  }
  return { observeCaptainMessage, commitTick }
}
