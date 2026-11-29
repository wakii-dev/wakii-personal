import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.mouse.click(295, 205);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/plus-menu-${Date.now()}.png` });
  console.log('shot');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
