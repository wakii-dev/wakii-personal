const { chromium } = require('C:/Users/hoivk/Documents/wakii/node_modules/playwright')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9522', { timeout: 15000 })
  const ctx = browser.contexts()[0]
  const page = ctx
    .pages()
    .find((p) => p.url().startsWith('file://') || p.url().includes('localhost'))
  if (!page) {
    console.error('no page')
    process.exit(1)
  }

  // 1. click bug-hunter trong sidebar bot list
  const item = page.locator('text=bug-hunter').first()
  await item.click({ timeout: 8000 })
  console.log('clicked bug-hunter item')
  await sleep(1500)

  // 2. tìm composer (textarea hoặc contenteditable) đang visible
  const composers = page.locator('textarea, [contenteditable="true"]')
  const n = await composers.count()
  console.log('composer candidates:', n)
  let target = null
  for (let i = 0; i < n; i++) {
    const c = composers.nth(i)
    if (await c.isVisible().catch(() => false)) {
      const ph = await c.getAttribute('placeholder').catch(() => null)
      console.log('visible composer', i, 'placeholder:', ph)
      target = c
    }
  }
  if (!target) {
    console.error('NO visible composer — chat chưa mở?')
    process.exit(1)
  }

  // 3. type task + Enter
  const task = `Bug-hunt cho bản merge org-base vừa build (2.3.26+): Hunt bugs trong các file merge-fix gần đây — commit c9c2ef19, 03f2479, a2459feb (git show từng commit). Trọng tâm: (1) các file restore từ backup có mismatch với org callers, (2) placeholder native addon (windows-notifications/journal-file-lock) có crash runtime không, (3) connector-params ReplyText pagesAsFiles. Báo bugs tìm được vào chat này, đánh mức P0/P1/P2. KHÔNG sửa code — chỉ report.`
  await target.fill(task)
  await sleep(300)
  await target.press('Enter')
  console.log('task sent to bug-hunter')
  process.exit(0)
})().catch((e) => {
  console.error('ERR:', e.message)
  process.exit(1)
})
