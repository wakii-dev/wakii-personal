// HOI-44 phần 1 — health ping mỗi giờ: captain tự kiểm 5 lớp pipeline (poll ·
// tail · wake · credential · worker) và post 1 dòng duy nhất vào room:
// `💓 pipeline: poll ✓ · tail ✗ (nguyên nhân 1 câu) · …`. Im lành = vẫn ping
// (im phải có nghĩa). Lỗi liên tiếp `maxConsecutive` (2) ping cùng lớp → 1 tin
// khẩn riêng (notification CEO) — dedupe kv claim, lành lại thì nhả claim để
// lần gãy sau báo lại. Tick re dùng chung vòng tick 2s (throttle 1h/room kv)
// — KHÔNG tạo process mới (điều issue).
//
// Module thuần DI (pattern autonomy-notify.mjs): mọi seam inject — main.mjs
// nối SQL kv + appendLine + notifications.show; test mock hết.
export function createHealthPing({
  readSettings, // async (room) => settings | null (autonomy-settings.mjs)
  checks, // [{name, check: async () => ({ok, reason?})}] hoặc (room) => [] — 5 lớp pipeline
  kvGet, // async (key) => string | null
  kvSet, // async (key, val) => void
  kvClaim, // async (key) => boolean — INSERT OR IGNORE nguyên tử (claim tin khẩn)
  postRoom, // async (room, text) => void
  notify, // optional async ({title, body}) => void — tin khẩn CEO
  log = () => {},
  now = Date.now,
  intervalMs = 60 * 60_000, // ping mỗi giờ
  maxConsecutive = 2, // lỗi liên tiếp 2 ping → khẩn
}) {
  const kLast = (room) => `team.chat.health.last.${  room}`
  const kFails = (room) => `team.chat.health.fails.${  room}`
  const kUrgent = (room, name) => `team.chat.health.urgent.${  room  }.${  name}`

  // Claim-first throttle: set last TRƯỚC khi chạy checks — 2 host cùng DB chỉ
  // 1 ping (thua claim im lặng, ping kế lành lại).
  const healthTick = async (room) => {
    try {
      const s = await readSettings(room)
      if (!s || s.enabled !== true) {return { action: 'disabled' }}
    } catch (e) {
      log(`room #${  room  } đọc settings lỗi: ${  (e && e.message) || e}`)
      return { action: 'error', error: String(e && e.message || e) }
    }
    const last = Number(await kvGet(kLast(room))) || 0
    if (now() - last < intervalMs) {return { action: 'throttled' }}
    await kvSet(kLast(room), String(now()))

    // Chạy 5 lớp — 1 lớp throw = ✗ với nguyên nhân (không giết các lớp kia).
    const roomChecks = typeof checks === 'function' ? checks(room) : checks
    const results = []
    for (const c of roomChecks) {
      let r
      try {
        r = await c.check()
      } catch (e) {
        r = { ok: false, reason: (e && e.message) || String(e) }
      }
      results.push({ name: c.name, ok: !!(r && r.ok), reason: (r && r.reason) || '' })
    }

    // Đếm fail liên tiếp theo lớp — sống trong kv (qua restart + multi-host).
    let fails = {}
    try { fails = JSON.parse((await kvGet(kFails(room))) || '{}') || {} } catch { fails = {} }
    const urgent = []
    for (const r of results) {
      const prev = Number(fails[r.name]) || 0
      const cur = r.ok ? 0 : prev + 1
      if (cur !== prev) {
        fails[r.name] = cur
        if (cur === 0) {
          // Lành lại — nhả claim khẩn để lần gãy sau báo lại được.
          await kvSet(kUrgent(room, r.name), '')
        } else if (cur >= maxConsecutive) {
          // Claim khẩn nguyên tử (INSERT OR IGNORE — pattern claimSpawn):
          // thua claim = host khác đã post tin khẩn cho lớp này.
          if (await kvClaim(kUrgent(room, r.name))) {
            urgent.push({ name: r.name, reason: r.reason })
          }
        }
      }
    }
    await kvSet(kFails(room), JSON.stringify(fails))

    const line = healthLine(results)
    try {
      await postRoom(room, line)
    } catch (e) {
      log(`room #${  room  } post health ping lỗi: ${  (e && e.message) || e}`)
    }
    for (const u of urgent) {
      try {
        await notify({
          title: `💓 pipeline gãy: ${  u.name}`,
          body: `Lỗi liên tiếp ${  maxConsecutive  } ping — ${  u.reason || 'không rõ nguyên nhân'  } · room #${  room}`,
        })
      } catch (e) {
        log(`room #${  room  } notify khẩn lỗi (${  u.name  }): ${  (e && e.message) || e}`)
      }
    }
    // HOI-54: trả kèm results — main mirror vào storage 'team.chat.health'
    // cho panel Mission Control render (dashboard health).
    return { action: 'pinged', line, urgent: urgent.length, failed: results.filter((r) => !r.ok).map((r) => r.name), results }
  }
  return { healthTick }
}

// Format 1 dòng ping — 1 nguồn duy nhất cho cả healthTick lẫn test DoD.
export function healthLine(results) {
  return `💓 pipeline: ${  results.map((r) => r.name + (r.ok ? ' ✓' : ` ✗ (${r.reason})`)).join(' · ')}`
}
