import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.getByText('Back to app', { exact: false }).first().click({ timeout: 6000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/dark-chat-${Date.now()}.png` });
  console.log('back to app');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
