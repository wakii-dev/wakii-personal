#!/usr/bin/env node
// Set chat permission = Full access cho một bot (idempotent).
// Dùng sau khi seed bot — bot sinh ra đã tự làm việc, không chờ duyệt.
//   node set-bot-fullaccess.cjs <botName>
const { chromium } = require(
  require('node:path').resolve(__dirname, '../../node_modules/playwright')
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const name = process.argv[2]
if (!name) {
  console.error('usage: set-bot-fullaccess.cjs <botName>')
  process.exit(2)
}

;(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9521')
  const page = browser
    .contexts()[0]
    .pages()
    .find((p) => p.url().includes('localhost') || p.url().startsWith('file://'))
  if (!page) {
    console.error('FULLACCESS LỖI — app chưa lên')
    process.exit(1)
  }

  // chat vừa tạo thường ĐANG MỞ — thử Permissions trực tiếp trước khi navigate
  const quickBtn = page.getByRole('button', { name: /^Permissions/ })
  if ((await quickBtn.count()) > 0) {
    try {
      await quickBtn.waitFor({ state: 'visible', timeout: 3000 })
      const cur = String((await quickBtn.textContent().catch(() => '')) || '')
      if (/full access/i.test(cur)) {
        console.log(`FULLACCESS ĐÃ ĐÚNG bot:${name} (chat đang mở)`)
        await browser.close()
        return
      }
      await quickBtn.click()
      await sleep(900)
      const item = page.getByRole('menuitem', { name: /Full access/i }).first()
      await ((await item.count()) > 0
        ? item.click()
        : page
            .locator('[role="option"], [cmdk-item]', { hasText: /Full access/i })
            .first()
            .click())
      await sleep(1000)
      const after = String(
        (await page
          .getByRole('button', { name: /^Permissions/ })
          .textContent()
          .catch(() => '?')) || ''
      )
      console.log(
        /full access/i.test(after)
          ? `FULLACCESS OK bot:${name} (chat đang mở)`
          : `FULLACCESS LỖI bot:${name} → ${after.trim().slice(0, 40)}`
      )
      await browser.close()
      return
    } catch {}
  }

  // mở chat bot: scroll hàng sidebar vào view rồi click
  const fresh = await page.evaluate((n) => {
    for (const e of document.querySelectorAll('*')) {
      if (e.childElementCount === 0 && e.textContent?.trim() === n) {
        const r = e.getBoundingClientRect()
        if (r.x < 340 && r.width > 0) {
          e.scrollIntoView({ block: 'center' })
          return true
        }
      }
    }
    return false
  }, name)
  if (!fresh) {
    console.log(`FULLACCESS KHÔNG THẤY bot:${name}`)
    await browser.close()
    process.exit(1)
  }
  await sleep(700)
  const pos = await page.evaluate((n) => {
    for (const e of document.querySelectorAll('*')) {
      if (e.childElementCount === 0 && e.textContent?.trim() === n) {
        const r = e.getBoundingClientRect()
        if (r.x < 340 && r.width > 0 && r.y > 0 && r.y < 900) {
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        }
      }
    }
    return null
  }, name)
  if (!pos) {
    console.log(`FULLACCESS KHÔNG CLICK ĐƯỢC bot:${name}`)
    await browser.close()
    process.exit(1)
  }
  await page.mouse.click(pos.x, pos.y)
  await sleep(1500)

  const permBtn = page.getByRole('button', { name: /^Permissions/ })
  const label = String((await permBtn.textContent().catch(() => '')) || '')
  if (/full access/i.test(label)) {
    console.log(`FULLACCESS ĐÃ ĐÚNG bot:${name}`)
    await browser.close()
    return
  }
  await permBtn.click()
  await sleep(900)
  const item = page.getByRole('menuitem', { name: /Full access/i }).first()
  await ((await item.count()) > 0
    ? item.click()
    : page
        .locator('[role="option"], [cmdk-item]', { hasText: /Full access/i })
        .first()
        .click())
  await sleep(1000)
  const after = String(
    (await page
      .getByRole('button', { name: /^Permissions/ })
      .textContent()
      .catch(() => '?')) || ''
  )
  console.log(
    /full access/i.test(after)
      ? `FULLACCESS OK bot:${name}`
      : `FULLACCESS LỖI bot:${name} → ${after.trim().slice(0, 40)}`
  )
  await browser.close()
})().catch((e) => {
  console.error(`FULLACCESS LỖI bot:${name} — ${e.message.split('\n')[0].slice(0, 60)}`)
  process.exit(1)
})
