import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  const input = page.getByPlaceholder(/Ask anything/).first();
  await input.fill('Xin chào, đây là tin test dogfood từ QA sweep.', { timeout: 8000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/chat-typed-${Date.now()}.png` });
  // try Enter first
  await input.press('Enter');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/chat-sent-${Date.now()}.png` });
  console.log('done');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 300)); }
finally { await browser.close(); }
