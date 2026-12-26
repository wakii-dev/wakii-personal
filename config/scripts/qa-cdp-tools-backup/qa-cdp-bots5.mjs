import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333')
try {
  const page = browser.contexts()[0].pages()[0]
  for (const [name, purpose] of [
    ['qa-alpha', 'Bot test mention group room'],
    ['qa-beta', 'Bot thu hai cho group room test']
  ]) {
    await page.mouse.click(295, 205) // open menu
    await page.waitForTimeout(1000)
    await page.mouse.click(325, 244) // "New bot" item
    await page.waitForTimeout(1500)
    await page.getByPlaceholder('Name').first().fill(name, { timeout: 8000 })
    await page
      .getByPlaceholder('Who it is and what it does')
      .first()
      .fill(purpose, { timeout: 8000 })
    await page
      .getByRole('button', { name: 'Create', exact: false })
      .first()
      .click({ timeout: 8000 })
    await page.waitForTimeout(3000)
    console.log(`created ${name}`)
  }
  await page.screenshot({ path: `/tmp/qa-sweep-shots/bots-created-${Date.now()}.png` })
  console.log('done')
} catch (e) {
  console.log(`ERR: ${e.message.slice(0, 300)}`)
} finally {
  await browser.close()
}
