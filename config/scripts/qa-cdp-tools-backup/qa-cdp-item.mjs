import { chromium } from 'playwright';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
try {
  const page = browser.contexts()[0].pages()[0];
  await page.mouse.click(949, 859);
  await page.waitForTimeout(400);
  await page.keyboard.insertText('Giúp tôi lập kế hoạch test tính năng updater của app: liệt kê 3 bước cần kiểm tra, ghi vào item theo dõi.');
  await page.waitForTimeout(600);
  await page.mouse.click(1291, 911);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/item-task-sent-${Date.now()}.png` });
  console.log('sent');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 200)); }
finally { await browser.close(); }
