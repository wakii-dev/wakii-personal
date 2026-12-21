import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.getByText('Dark', { exact: true }).first().click({ timeout: 6000, force: true });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/dark-app-${Date.now()}.png` });
  console.log('dark applied');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
