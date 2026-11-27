// HOI-46 TASK B2 — Regression sentinel: SAU merge → chạy smoke vitest nhanh
// (suite nhỏ lib plugin, runner inject). Đỏ → kết quả có text 🔴 regression +
// đề xuất revert để caller đăng vào room. Pure lib: KHÔNG chạy vitest thật —
// runSmoke inject (test mock). Lỗi runner → coi như fail với output = message lỗi.
export async function runSentinel(tickets, { runSmoke, log = () => {} } = {}) {
  const passed = []
  const failed = []
  for (const ticket of tickets || []) {
    try {
      const out = await runSmoke(ticket)
      if (out && out.ok) {
        passed.push(ticket)
        log('[autonomy-sentinel] smoke xanh cho ' + ticket.identifier)
      } else {
        failed.push({ ticket, output: (out && out.output) || '(smoke không trả output)' })
        log('[autonomy-sentinel] smoke ĐỎ cho ' + ticket.identifier)
      }
    } catch (e) {
      failed.push({ ticket, output: 'smoke runner lỗi: ' + ((e && e.message) || e) })
      log('[autonomy-sentinel] smoke runner lỗi cho ' + ticket.identifier)
    }
  }
  return { passed, failed }
}

// Text tin 🔴 vào room khi smoke đỏ sau merge — kèm đề xuất revert. Merge là
// human gate của CEO nên lib KHÔNG tự revert — chỉ đề xuất.
export function buildRegressionText(ticket, output) {
  const tail = String(output || '').trim().split('\n').filter(Boolean).slice(-5).join(' / ')
  return '🔴 Regression sau merge ' + ((ticket && ticket.identifier) || '?') + ' (' + ((ticket && ticket.prUrl) || 'pr_url trống') + ')'
    + ' — smoke vitest đỏ: ' + (tail || '(không có output)')
    + ' — ĐỀ XUẤT: git revert -m 1 trên merge commit của PR (CEO duyệt tay, sentinel KHÔNG tự revert).'
}
