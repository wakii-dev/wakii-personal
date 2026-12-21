import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  for (let a = 0; a < 3; a++) {
    await page.mouse.click(22, 958);
    await page.waitForTimeout(900);
    const item = page.getByText('Settings', { exact: false }).first();
    if (await item.isVisible().catch(() => false)) { await item.click(); break; }
  }
  await page.waitForTimeout(1500);
  const search = page.getByPlaceholder('Search settings').first();
  await search.click({ timeout: 6000 });
  await page.keyboard.insertText('theme');
  await page.waitForTimeout(1500);
  await page.getByText('Theme', { exact: true }).first().click({ timeout: 6000 });
  await page.waitForTimeout(1500);
  await page.getByText('Light', { exact: true }).first().click({ timeout: 6000, force: true });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/light-restored-${Date.now()}.png` });
  console.log('light restored');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
