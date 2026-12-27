import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333')
try {
  const page = browser.contexts()[0].pages()[0]
  const el = page
    .locator('[contenteditable="true"], textarea')
    .filter({ hasNot: page.locator('[aria-hidden="true"]') })
    .first()
  const box = await el.boundingBox()
  console.log(`editor box: ${JSON.stringify(box)}`)
  await el.click()
  await page.keyboard.insertText('Xin chào, tin test dogfood từ QA sweep.')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `/tmp/qa-sweep-shots/chat-typed-${Date.now()}.png` })
  await el.press('Enter')
  await page.waitForTimeout(4000)
  await page.screenshot({ path: `/tmp/qa-sweep-shots/chat-sent-${Date.now()}.png` })
  console.log('done')
} catch (e) {
  console.log(`ERR: ${e.message.slice(0, 300)}`)
} finally {
  await browser.close()
}
