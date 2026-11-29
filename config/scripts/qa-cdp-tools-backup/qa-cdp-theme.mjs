import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.mouse.click(22, 958); // settings gear bottom-left
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/settings-1-${Date.now()}.png` });
  console.log('settings opened');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 200)); }
finally { await browser.close(); }
