// HOI-69 — worker profile: aggregate 4 số liệu hiệu suất từ team-chat.db
// (messages DONE + kv watchdog). Data-only — caller mở db (withTeamDb/IPC).
// Heuristic attribution (gate nhỏ captain 19/11):
//   done            — tin sender=name khớp /^DONE\b/
//   passRate        — (done − rework)/done; rework = tin captain sau DONE cùng
//                     ticket code khớp deviation/redo; 0 DONE → null
//   avgTicketMinutes— mean(DONE.ts − tin đầu tiên nhắc code) theo phút; thiếu → null
//   violations      — stuck: kv autonomy.watchdog.<room>.worker.<name>.STUCK.*;
//                     selfCommit: tin worker nhắc /commit/i; missedAck: tin
//                     system "RECEIPT fallback <name>"
export function aggregateWorkerProfile(db, room, name) {
  const rows = db
    .prepare('SELECT sender, role, payload, ts FROM messages WHERE room = ? ORDER BY ts ASC')
    .all(String(room || ''))
  const texts = rows.map((r) => {
    let text = ''
    try {
      const p = JSON.parse(String(r.payload || '{}'))
      if (p && typeof p.text === 'string') {
        text = p.text
      }
    } catch {
      // payload rác → text rỗng, bỏ qua khi khớp
    }
    return {
      sender: String(r.sender || ''),
      role: String(r.role || ''),
      text,
      ts: Number(r.ts || 0)
    }
  })
  const ticketCodeOf = (t) => {
    const m = t.match(/\b[A-Z]{2,8}-\d+\b/)
    return m ? m[0] : null
  }
  const doneMsgs = texts.filter((r) => r.sender === name && /^DONE\b/.test(r.text))
  const done = doneMsgs.length
  // tin đầu tiên nhắc mỗi code (mọi sender) + captain phê bình sau DONE
  const firstMention = new Map()
  for (const r of texts) {
    const code = ticketCodeOf(r.text)
    if (code && !firstMention.has(code)) {
      firstMention.set(code, r.ts)
    }
  }
  const reworkedCodes = new Set()
  let minutesSum = 0
  let minutesCount = 0
  for (const d of doneMsgs) {
    const code = ticketCodeOf(d.text)
    if (code) {
      const first = firstMention.get(code)
      if (typeof first === 'number' && d.ts > first) {
        minutesSum += (d.ts - first) / 60_000
        minutesCount += 1
      }
      const scold = texts.find(
        (r) =>
          r.role === 'captain' &&
          r.ts > d.ts &&
          code === ticketCodeOf(r.text) &&
          /deviation|redo|làm lại|phát hiện/i.test(r.text)
      )
      if (scold) {
        reworkedCodes.add(code)
      }
    }
  }
  const passRate = done > 0 ? (done - reworkedCodes.size) / done : null
  const avgTicketMinutes =
    minutesCount > 0 ? Math.round((minutesSum / minutesCount) * 10) / 10 : null
  // escape %/_ trong room/name (từ IPC renderer) — chỉ count đúng segment tên
  const esc = (s) => String(s).replace(/[\\%_]/g, (ch) => `\\${ch}`)
  const like = `autonomy.watchdog.${esc(room)}.worker.${esc(name)}.STUCK.%`
  let stuck = 0
  try {
    stuck = db.prepare("SELECT COUNT(*) AS c FROM kv WHERE key LIKE ? ESCAPE '\\'").get(like).c
  } catch {
    stuck = 0
  }
  const selfCommit = texts.filter((r) => r.sender === name && /\bcommit/i.test(r.text)).length
  const missedAck = texts.filter(
    (r) => r.sender === 'system' && r.text.includes(`RECEIPT fallback ${name}`)
  ).length
  return {
    done,
    passRate,
    avgTicketMinutes,
    violations: { stuck, selfCommit, missedAck }
  }
}
