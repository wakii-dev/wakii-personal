// HOI-53 mục 3 — session report tự động: captain spawn/vào room lần đầu →
// post 1 tin tóm tắt phiên vào room (tickets active, PR đang mở, quả chốt
// gần nhất). Nguồn duy nhất = bảng tickets DB — KHÔNG bịa: room rỗng thì nói
// rỗng. Chống spam repeated spawn: kv mốc lastReportAt/room, cửa sổ throttle
// (mặc định 30'). Announce lỗi → KHÔNG set mốc (spawn/tick kế thử lại).
// Pure lib — buildSessionReport nhận rows truyền vào (DB mock trong test);
// caller (main.mjs) đọc DB + appendLine.

// Chuỗi báo cáo từ dữ liệu đã đọc: active [{identifier,status,prUrl,...}],
// lastDone ticket|null, room. Format gọn 1 tin: vị trí việc + PR chờ + mốc
// chốt gần nhất. Không có gì → nói rỗng rõ ràng (không undefined/NaN).
export function buildSessionReport({ active = [], lastDone = null, room = '' }) {
  const byState = new Map()
  for (const t of active) {
    const s = String((t && t.status) || '?')
    const ids = byState.get(s) || []
    ids.push((t && t.identifier) || '?')
    byState.set(s, ids)
  }
  const activePart = [...byState.entries()].map(([s, ids]) => s + ':' + ids.length + (ids.length ? ' (' + ids.join(', ') + ')' : '')).join(' ')
  const prRows = active.filter((t) => t && t.status === 'pr_open')
  const prPart = prRows.length
    ? prRows.map((t) => t.identifier + ' → ' + (t.prUrl || '(chưa có link)')).join(' · ')
    : 'không'
  const donePart = lastDone && lastDone.identifier
    ? lastDone.identifier + ' "' + (lastDone.title || '') + '"'
    : 'chưa có'
  return '📋 Captain vào room #' + room + ' — phiên:' +
    '\n• Tickets active: ' + (activePart || 'rỗng') +
    '\n• PR chờ merge: ' + prPart +
    '\n• Quả chốt gần nhất: ' + donePart
}

// 1 tin/spawn + kv mốc: kv trống HOẶC quá throttleMs → announce + set mốc;
// announce fail → không set mốc (lần kế thử lại). Trả {posted:boolean}.
export async function maybePostSessionReport({
  room,
  buildReport,          // () => string — text báo cáo (caller đọc DB truyền vào)
  getReportAt,          // async (room) => ms|0|null — kv mốc
  setReportAt,          // async (room, at) => void — kv mốc
  announce,             // async (room, text) => void — appendLine room
  now = Date.now,
  throttleMs = 30 * 60_000,
  log = () => {},
}) {
  const last = await getReportAt(room)
  if (last && now() - last < throttleMs) return { posted: false, reason: 'throttled' }
  let text
  try { text = buildReport() } catch (e) {
    log('session report build lỗi room #' + room + ': ' + ((e && e.message) || e))
    return { posted: false, reason: 'build-failed' }
  }
  try {
    await announce(room, text)
  } catch (e) {
    log('session report announce lỗi room #' + room + ': ' + ((e && e.message) || e))
    return { posted: false, reason: 'announce-failed' }
  }
  await setReportAt(room, now())
  return { posted: true }
}
