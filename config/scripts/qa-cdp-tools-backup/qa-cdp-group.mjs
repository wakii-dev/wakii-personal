import { chromium } from 'playwright'
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333')
try {
  const page = browser.contexts()[0].pages()[0]
  // create qa-alpha
  for (const [name, purpose] of [
    ['qa-alpha', 'Bot test mention group room'],
    ['qa-beta', 'Bot thu hai cho group room test']
  ]) {
    let opened = false
    for (let a = 0; a < 3 && !opened; a++) {
      await page.mouse.click(295, 205)
      await page.waitForTimeout(900)
      const nb = page.getByText('New bot', { exact: false }).first()
      if (await nb.isVisible().catch(() => false)) {
        await nb.click()
        opened = true
      }
    }
    if (!opened) {
      console.log(`menu failed for ${name}`)
      continue
    }
    await page.waitForTimeout(1200)
    const nameInput = page.getByPlaceholder('Name').first()
    await nameInput.fill(name, { timeout: 8000 })
    await page
      .getByPlaceholder('Who it is and what it does')
      .first()
      .fill(purpose, { timeout: 8000 })
    await page
      .getByRole('button', { name: 'Create', exact: false })
      .first()
      .click({ timeout: 8000 })
    await page.waitForTimeout(2500)
    console.log(`created ${name}`)
  }
  await page.screenshot({ path: `/tmp/qa-sweep-shots/bots3-${Date.now()}.png` })
  console.log('bots done')
} catch (e) {
  console.log(`ERR: ${e.message.slice(0, 250)}`)
} finally {
  await browser.close()
}
