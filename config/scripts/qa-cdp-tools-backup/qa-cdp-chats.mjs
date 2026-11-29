import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9515');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.getByText('Chats', { exact: true }).first().click({ timeout: 6000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/chats-panel-${Date.now()}.png` });
  console.log('chats clicked');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
