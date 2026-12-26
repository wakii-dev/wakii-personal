import { chromium } from 'playwright'
const port = process.env.CDP_PORT || '9515'
const out = process.env.OUT_DIR || '/tmp/qa-sweep-shots'
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
try {
  for (const ctx of browser.contexts()) {
    for (const [i, page] of ctx.pages().entries()) {
      const url = page.url()
      console.log(`page[${i}] url=${url}`)
      try {
        await page.screenshot({ path: `${out}/page-${Date.now()}-${i}.png` })
      } catch (e) {
        console.log(`  shot fail: ${e.message.slice(0, 120)}`)
      }
    }
  }
} finally {
  await browser.close()
}
