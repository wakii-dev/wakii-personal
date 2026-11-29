import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.mouse.click(949, 859);
  await page.waitForTimeout(500);
  await page.keyboard.insertText('Xin chào, tin test dogfood từ QA sweep.');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/chat-typed-${Date.now()}.png` });
  await page.mouse.click(1291, 911);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/chat-sent-${Date.now()}.png` });
  console.log('sent');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 300)); }
finally { await browser.close(); }
