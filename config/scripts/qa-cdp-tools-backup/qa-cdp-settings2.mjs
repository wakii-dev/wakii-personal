import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.mouse.click(22, 958);
    await page.waitForTimeout(1000);
    const item = page.getByText('Settings', { exact: false }).first();
    if (await item.isVisible().catch(() => false)) {
      await item.click();
      console.log('clicked Settings on attempt ' + attempt);
      break;
    }
  }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/settings-page-${Date.now()}.png` });
  console.log('done');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 250)); }
finally { await browser.close(); }
