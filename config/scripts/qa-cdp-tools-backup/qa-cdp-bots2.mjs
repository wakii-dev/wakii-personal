import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333')
try {
  const page = browser.contexts()[0].pages()[0]
  for (const [name, purpose] of [
    ['qa-alpha', 'Bot test mention group room'],
    ['qa-beta', 'Bot thu hai cho group room test']
  ]) {
    await page.getByText('Bots', { exact: true }).first().click({ timeout: 8000 })
    await page.waitForTimeout(500)
    // "+" icon at right of Bots header
    const plus = page
      .locator('button:has(svg)')
      .filter({ hasNearby: page.getByText('Bots', { exact: true }) })
    const cnt = await plus.count()
    if (cnt > 0) {
      await plus.first().click()
      console.log('clicked nearby plus')
    } else {
      await page.mouse.click(295, 205)
      console.log('clicked coord plus')
    }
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
} catch (e) {
  console.log(`ERR: ${e.message.slice(0, 300)}`)
} finally {
  await browser.close()
}
