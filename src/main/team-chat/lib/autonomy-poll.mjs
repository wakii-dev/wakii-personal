// AUTONOMY poll loop (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 4, slice 2): hook vào tick() 2s có sẵn của plugin — KHÔNG cron, KHÔNG
// process mới. Throttle nội bộ 7 phút (dải 5–10', rate-limit Linear free 250 —
// policy STANDING linear-rate-limit-policy), throttle TOÀN CỤC (mọi room chung
// 1 mốc — 1 fetch thật/tick dù nhiều room enabled). enabled=false → tick trả
// ngay, zero work (S5). Fail-safe: lỗi Linear → skip tick đó + log, KHÔNG crash
// loop. Provider-agnostic: fetchIssues/enqueue nhận taskSource từ settings;
// chỉ seam 'linear' được wire ở main.mjs (mục 11).
// Reset timer khi toggle bật: throttle toàn cục không per-room — room bật mới
// chờ tối đa 1 chu kỳ 7', chấp nhận (pilot 1 room; per-room reset là slice sau
// nếu pilot cần).
export function createAutonomyPoll({
  readSettings, // async (room) => normalized settings (autonomy-settings.mjs)
  fetchIssues, // async ({ room, taskSource, updatedSince }) => [{issueId, identifier, title, updatedAt, stateId}]
  enqueue, // async ({ room, provider, issue }) => ticket | null (null = trùng, dedupe)
  countActive, // async (room) => số ticket chưa terminal (maxConcurrent)
  writeSettings, // async (room, settings) => void — persist lastSeenIssueAt
  wake, // async (room, tickets) => void — wake captain; tickets = ticket mới insert (slice 3)
  onIngest, // optional async (room) => void — fix ngâm queue 15/11: ingest INSERT lần đầu → tick cron NGAY cho room (1 lần/batch — debounce tự nhiên; tick tôn trọng in-flight/claim guard)
  monitorPrs, // optional async (room) => void — giám sát PR (merged→done) cùng throttle (slice 4)
  listQueuedUnclaimed, // optional async (room) => [ticket] — queued chưa có dispatch_id (re-wake CEO 14/11)
  claimRewake, // optional async (room, tickets) => boolean — guard chống lặp re-wake 1 lần/batch (kv, reset khi ticket đổi state); false → skip wake
  observe, // optional async (room, {fetched, newTickets, tickets}) => void — HOI-21 mục 1: 1 tin 🔄/room mỗi FETCH THẬT (không gọi khi throttle/lỗi fetch)
  listActive, // optional async (room) => [{identifier, status}] — nguồn states cho observe
  now = Date.now,
  pollIntervalMs = 7 * 60_000,
  intervalFor, // HOI-54: async (room) => ms | null — tick adaptive; min các room thắng, null/throw → fallback pollIntervalMs
  backfillEveryN = 5, // HOI-46 B4: cứ N tick fetch thật chạy backfill 1 lần (0 = tắt)
  log = () => {}
}) {
  let lastPollAt = 0
  let backfillTick = 0 // đếm tick fetch thật (throttle toàn cục như lastPollAt)
  // HOI-21 mục 4 (rate-limit counter): lỗi rate-limit từ task source → đếm
  // dồn (rateLimitOf), fetch THÀNH CÔNG bất kỳ room nào → reset về 0. Nhịp poll
  // 7' GIỮ NGUYÊN — không retry dồn dập (chỉ quan sát, không điều khiển).
  let rlCount = 0
  let rlLastAt = 0
  const isRateLimitError = (e) =>
    /rate[ _-]?limit|too many requests|\b429\b/i.test((e && e.message) || String(e || ''))
  // Re-wake (ruling CEO 14/11, HOI-24 mở rộng): room không hút được ticket mới
  // (đầy per-room hoặc hết ngân sách toàn cục) → queued chưa nhận vẫn phải được
  // captain nhặt. Chỉ chạy ở tick fetch thật → không lặp.
  const rewakeQueued = async (room) => {
    if (!listQueuedUnclaimed) {
      return
    }
    try {
      const unclaimed = await listQueuedUnclaimed(room)
      if (unclaimed.length > 0) {
        // Guard chống lặp (CEO 14/11 building stale): CHỈ batch có building
        // stale mới qua kv claim — queued thuần giữ hành vi cũ (wake lại mỗi
        // tick fetch thật, ruling "queued không bị bỏ đói": ticket chưa ai nhận
        // thì không đổi state, guard chặn = kẹt vĩnh viễn nếu captain miss).
        // claim lỗi → văng ra catch (skip wake tick đó — logged).
        const hasStaleBuilding = unclaimed.some((t) => t.status === 'building')
        if (hasStaleBuilding && claimRewake && (await claimRewake(room, unclaimed)) !== true) {
          return
        }
        log(
          `[autonomy] room #${room} còn ${unclaimed.length} ticket queued chưa nhận — wake lại captain`
        )
        await wake(room, unclaimed)
      }
    } catch {
      log(`[autonomy] re-wake lỗi: ${(e && e.message) || e}`)
    }
  }
  const pollTick = async (rooms, signals = {}) => {
    const roomList = [...(rooms || [])]
    if (!roomList.length) {
      return { fetched: 0, newTickets: 0 }
    }
    // enabled=false → zero work: không fetch, không enqueue, không đụng throttle.
    const active = []
    for (const room of roomList) {
      const s = await readSettings(room)
      if (
        s &&
        s.enabled === true &&
        s.taskSource &&
        s.taskSource.projectId &&
        Array.isArray(s.taskSource.stateIds) &&
        s.taskSource.stateIds.length > 0
      ) {
        active.push({ room, settings: s })
      }
    }
    if (!active.length) {
      return { fetched: 0, newTickets: 0 }
    }
    // HOI-20 seam pollNow (nút "Thử lại ngay" panel): signals.force → reset mốc
    // nội bộ cho tick NÀY (bỏ throttle đúng 1 lần — mốc set lại ngay dưới).
    if (signals && signals.force === true) {
      lastPollAt = 0
    }
    // HOI-54 tick adaptive: room có ticket active (building/review/pr_open) →
    // poll nhanh hơn (2'). lastPollAt là mốc toàn cục giữ nguyên — min interval
    // của room active thắng, mọi room hưởng nhịp nhanh (1 mốc chung như cũ).
    let interval = pollIntervalMs
    if (intervalFor) {
      for (const a of active) {
        try {
          const ms = await intervalFor(a.room)
          if (ms && ms > 0 && ms < interval) {
            interval = ms
          }
        } catch {
          log(`[autonomy] intervalFor lỗi room #${a.room}: ${(e && e.message) || e}`)
        }
      }
    }
    if (now() - lastPollAt < interval) {
      return { fetched: 0, newTickets: 0, throttled: true }
    }
    lastPollAt = now()
    // HOI-21 mục 5: ngân sách TOÀN CỤC — tổng ticket chưa terminal qua MỌI room
    // ≤ maxConcurrent toàn cục. Settings chưa có key mới → nguồn = max
    // maxConcurrent của các room enabled. 1 room → đúng ngân sách per-room cũ.
    let globalActive = 0
    let globalMax = 0
    let globalBudgetKnown = true
    try {
      for (const a of active) {
        globalActive += await countActive(a.room)
        globalMax = Math.max(globalMax, a.settings.maxConcurrent || 0)
      }
    } catch {
      // HOI-24: count partial → ngân sách UNKNOWN, không dùng số dở để chặn
      // (fail-open giữ semantic đã duyệt HOI-21 mục 5).
      globalBudgetKnown = false
      log(`[autonomy] queue: lỗi đếm ngân sách toàn cục: ${(e && e.message) || e}`)
    }
    let totalFetched = 0
    let totalNew = 0
    for (const { room, settings } of active) {
      try {
        // maxConcurrent chạm → không enqueue thêm (queue; poll sau thử lại).
        const activeN = await countActive(room)
        if (activeN >= settings.maxConcurrent) {
          // Re-wake (ruling CEO 14/11): queued chưa có người nhận phải được captain
          // nhặt — không thì room kẹt vĩnh viễn (fetch bị chặn, wake cũ chỉ chạy
          // với ticket MỚI). Chỉ chạy ở tick fetch thật (throttle 7') → không lặp.
          await rewakeQueued(room)
          log(
            `[autonomy] room #${room} đầy (${activeN}/${settings.maxConcurrent} active) — bỏ qua tick này`
          )
          continue
        }
        // Ngân sách toàn cục hết → room này skip lần đó (không ticket mới).
        // HOI-24: trước khi skip, re-wake queued — ticket queued không bị bỏ đói
        // chỉ vì ngân sách toàn cục đầy (cùng ruling CEO 14/11 với room-full).
        if (globalBudgetKnown && globalMax > 0 && globalActive >= globalMax) {
          await rewakeQueued(room)
          log(`[autonomy] queue: hết ngân sách toàn cục (${globalActive}/${globalMax} đang chạy)`)
          continue
        }
        const issues = await fetchIssues({
          room,
          taskSource: settings.taskSource,
          updatedSince: settings.lastSeenIssueAt
        })
        // HOI-21 mục 4: fetch OK → reset counter rate-limit (poll sống lại).
        if (rlCount !== 0) {
          rlCount = 0
          rlLastAt = 0
        }
        totalFetched += issues.length
        let newest = settings.lastSeenIssueAt
        const insertedTickets = []
        for (const issue of issues) {
          const t = await enqueue({ room, provider: settings.taskSource.kind, issue })
          if (t) {
            insertedTickets.push(t)
            globalActive++
          } // đếm dần trong tick — room sau thấy ngân sách vừa hút
          // mốc chỉ tiến, không lùi (chống re-fetch issue cũ sau restart).
          if (issue.updatedAt && (!newest || Date.parse(issue.updatedAt) > Date.parse(newest))) {
            newest = issue.updatedAt
          }
        }
        if (newest !== settings.lastSeenIssueAt) {
          await writeSettings(room, { ...settings, lastSeenIssueAt: newest })
          log(`[autonomy] room #${room} lastSeenIssueAt → ${newest}`)
        }
        // HOI-46 B4 — backfill "mốc kẹt": issue updatedAt TRƯỚC lastSeenIssueAt
        // không bao giờ qua fetch incremental. Cứ N tick fetch thật: fetch 1 lần
        // KHÔNG updatedSince (stateIds/scope vẫn lọc như fetch thường) → enqueue
        // tự dedupe theo issueId → issue cũ chưa có ticket được import đúng 1
        // LẦN. lastSeenIssueAt KHÔNG đụng (nhánh này không ghi mốc). Fail-soft:
        // lỗi backfill chỉ log — tick chính vẫn sống.
        backfillTick++
        if (backfillEveryN > 0 && backfillTick >= backfillEveryN) {
          backfillTick = 0
          try {
            const all = await fetchIssues({
              room,
              taskSource: settings.taskSource,
              updatedSince: null
            })
            let recovered = 0
            for (const issue of all) {
              // Backfill vẫn tôn trọng ngân sách toàn cục — như nhánh fetch thường.
              if (globalBudgetKnown && globalMax > 0 && globalActive >= globalMax) {
                break
              }
              const t = await enqueue({ room, provider: settings.taskSource.kind, issue })
              if (t) {
                recovered++
                insertedTickets.push(t)
                globalActive++
              }
            }
            if (recovered > 0) {
              log(
                `[autonomy] room #${room} backfill: import ${recovered} issue cũ kẹt trước mốc lastSeenIssueAt`
              )
            }
          } catch {
            log(
              `[autonomy] room #${room} backfill lỗi (tick chính vẫn sống): ${(e && e.message) || e}`
            )
          }
        }
        totalNew += insertedTickets.length
        if (insertedTickets.length > 0) {
          log(`[autonomy] room #${room}: ${insertedTickets.length} ticket mới — wake captain`)
          await wake(room, insertedTickets) // đúng 1 lần/tick có ticket mới (không per-ticket)
          // Fix ngâm queue 15/11: ingest xong → tick cron NGAY (1 lần/batch).
          // Lỗi hook không được giết tick.
          if (onIngest) {
            try {
              await onIngest(room)
            } catch {
              log(`[autonomy] onIngest lỗi: ${(e && e.message) || e}`)
            }
          }
        } else {
          // HOI-25 (CEO 14/11 22:3x): room KHÔNG đầy + fetch thật "mới 0" —
          // queued chưa nhận vẫn phải được wake (không qua nhánh room-full/
          // budget-full thì re-wake cũ không bao giờ chạy). rewakeQueued tự skip
          // khi unclaimed rỗng; throttle fetch thật chung → không spam.
          await rewakeQueued(room)
        }
        // Slice 4: giám sát PR cùng throttle (merged→done); lỗi do monitorPrs
        // tự bắt — nhưng vẫn không được giết tick nếu văng ra.
        if (monitorPrs) {
          await monitorPrs(room).catch((e) =>
            log(`[autonomy-pr] lỗi tick: ${(e && e.message) || e}`)
          )
        }
        // HOI-21 mục 1 (pilot observability): sau mỗi FETCH THẬT → hook observe
        // (main post tin 🔄 vào room). Lỗi hook không được giết tick.
        if (observe) {
          try {
            const tickets = listActive ? await listActive(room) : []
            await observe(room, {
              fetched: issues.length,
              newTickets: insertedTickets.length,
              tickets
            })
          } catch {
            log(`[autonomy] observe lỗi: ${(e && e.message) || e}`)
          }
        }
      } catch {
        // Lỗi task source (rate-limit, auth, JSON hỏng…) → skip tick đó.
        if (isRateLimitError(e)) {
          rlCount++
          rlLastAt = now()
        }
        log(`[autonomy] room #${room} fetch lỗi: ${(e && e.message) || e}`)
      }
    }
    return { fetched: totalFetched, newTickets: totalNew }
  }
  // Header countdown (CEO 14/11): panel đếm ngược tới lần poll kế — main.mjs
  // publishRoomStatus đọc mốc qua getter này (throttle toàn cục → 1 mốc chung).
  return {
    pollTick,
    lastPollAtOf: () => lastPollAt,
    rateLimitOf: () => ({ count: rlCount, lastAt: rlLastAt })
  }
}
