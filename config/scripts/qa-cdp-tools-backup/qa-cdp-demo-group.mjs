import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9515')
try {
  const page = browser.contexts()[0].pages()[0]
  let ok = false
  for (let a = 0; a < 4 && !ok; a++) {
    await page.mouse.click(287, 241)
    await page.waitForTimeout(900)
    const ng = page.getByText('New group', { exact: false }).first()
    if (await ng.isVisible().catch(() => false)) {
      await ng.click()
      ok = true
    }
  }
  if (!ok) {
    throw new Error('no New group in menu')
  }
  await page.waitForTimeout(2000)
  await page.screenshot({ path: `/tmp/qa-sweep-shots/demo-group-dialog-${Date.now()}.png` })
  console.log('group dialog')
} catch (e) {
  console.log(`ERR: ${e.message.slice(0, 250)}`)
} finally {
  await browser.close()
}
