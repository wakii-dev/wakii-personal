const { chromium } = require('/Users/mac/Documents/wakii-organization/node_modules/playwright')
const { execSync } = require('node:child_process')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const [name, purpose] = [process.argv[2], process.argv[3]]
const host = process.argv[4] || 'wakii-docker-1'
const container = process.argv[5] || 'wakii-server'
;(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9521')
  const page = browser
    .contexts()[0]
    .pages()
    .find((p) => p.url().includes('localhost'))
  await page.keyboard.press('Escape').catch(() => {})
  await sleep(800)
  for (let i = 0; i < 4; i++) {
    const box = await page.locator('[aria-label="New bot or group"]').first().boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await sleep(1000)
    try {
      await page.getByRole('menuitem', { name: 'New bot', exact: true }).click({ timeout: 3000 })
      break
    } catch {
      await sleep(600)
    }
  }
  const dlg = page.locator('[role="dialog"]')
  await dlg.locator('input[placeholder="Name"]').waitFor({ state: 'visible', timeout: 8000 })
  const combo = dlg.locator('input[role="combobox"]').first()
  await combo.click()
  await sleep(1200)
  await combo.fill(host)
  await sleep(1200)
  await page
    .getByRole('option', { name: new RegExp(host) })
    .first()
    .click({ timeout: 8000 })
  await sleep(2000)
  await dlg.locator('input[placeholder="Name"]').fill(name)
  await dlg.locator('textarea').fill(purpose)
  await sleep(500)
  await dlg.getByRole('button', { name: /^Create/ }).click()
  await sleep(4000)
  try {
    const out = execSync(`docker exec ${container} /opt/orca-server/bin/orca-ide bot list`, {
      encoding: 'utf8',
      timeout: 30000
    })
    console.log(
      out.includes(`bot:${name} `) ? `OK ${name}@docker-1` : `SAI ${name} — không trên server`
    )
  } catch (e) {
    console.log(`SAI ${name} — ${e.message.slice(0, 50)}`)
  }
  await browser.close()
})().catch((e) => {
  console.error(`SAI ${name} — ${e.message.split('\n')[0].slice(0, 70)}`)
  process.exit(1)
})
