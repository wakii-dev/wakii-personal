import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.getByPlaceholder('Search settings').first().click({ timeout: 6000 });
  await page.keyboard.insertText('theme');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/theme-search-${Date.now()}.png` });
  console.log('searched');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
