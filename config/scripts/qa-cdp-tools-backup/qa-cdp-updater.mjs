import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.mouse.click(22, 958); // reopen menu if closed
  await page.waitForTimeout(1200);
  await page.getByText('Check for Updates', { exact: false }).first().click({ timeout: 6000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/updater-check-${Date.now()}.png` });
  console.log('clicked check for updates');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
