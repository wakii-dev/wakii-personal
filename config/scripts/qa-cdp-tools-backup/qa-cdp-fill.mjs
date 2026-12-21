import { chromium } from 'playwright';
const port = process.env.CDP_PORT || '9333';
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
try {
  const page = browser.contexts()[0].pages()[0];
  const nameInput = page.getByPlaceholder('Name').first();
  await nameInput.fill('qa-check', { timeout: 8000 });
  const purpose = page.getByPlaceholder('Who it is and what it does').first();
  await purpose.fill('QA dogfood bot created by mason sweep', { timeout: 8000 });
  await page.getByRole('button', { name: 'Create', exact: false }).first().click({ timeout: 8000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `/tmp/qa-sweep-shots/bot-created-${Date.now()}.png` });
  console.log('filled + created');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 300)); }
finally { await browser.close(); }
