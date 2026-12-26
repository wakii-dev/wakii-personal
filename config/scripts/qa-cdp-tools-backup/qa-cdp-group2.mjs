import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333')
try {
  const page = browser.contexts()[0].pages()[0]
  let ok = false
  for (let a = 0; a < 5 && !ok; a++) {
    await page.mouse.click(295, 205)
    await page.waitForTimeout(900)
    const ng = page.getByText('New group', { exact: false }).first()
    if (await ng.isVisible().catch(() => false)) {
      await ng.click()
      ok = true
    }
  }
  if (!ok) {
    throw new Error('menu never showed New group')
  }
  await page.waitForTimeout(2000)
  await page.screenshot({ path: `/tmp/qa-sweep-shots/group-dialog-${Date.now()}.png` })
  console.log('group dialog open')
} catch (e) {
  console.log(`ERR: ${e.message.slice(0, 250)}`)
} finally {
  await browser.close()
}
