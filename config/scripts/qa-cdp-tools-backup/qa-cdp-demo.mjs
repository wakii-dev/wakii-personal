import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9515')
try {
  for (const ctx of browser.contexts()) {
    for (const [i, page] of ctx.pages().entries()) {
      console.log(`page[${i}] ${page.url().slice(0, 80)}`)
      await page
        .screenshot({ path: `/tmp/qa-sweep-shots/demo-${Date.now()}-${i}.png` })
        .catch(() => {})
    }
  }
  console.log(`contexts: ${browser.contexts().length}`)
} finally {
  await browser.close()
}
