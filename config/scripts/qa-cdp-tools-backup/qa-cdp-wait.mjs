import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333')
try {
  const page = browser.contexts()[0].pages()[0]
  for (let i = 0; i < 12; i++) {
    const working = await page.getByText('Working…', { exact: false }).count()
    if (working === 0) {
      break
    }
    await page.waitForTimeout(5000)
  }
  await page.screenshot({ path: `/tmp/qa-sweep-shots/bot-reply-${Date.now()}.png` })
  console.log('reply settled')
} catch (e) {
  console.log(`ERR: ${e.message.slice(0, 200)}`)
} finally {
  await browser.close()
}
