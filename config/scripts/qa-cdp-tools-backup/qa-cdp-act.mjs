import { chromium } from 'playwright';
const port = process.env.CDP_PORT || '9333';
const out = process.env.OUT_DIR || '/tmp/qa-sweep-shots';
const label = process.env.LABEL || 'act';
const selector = process.env.CLICK_SEL;
const text = process.env.CLICK_TEXT;
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
try {
  const page = browser.contexts()[0].pages()[0];
  if (text) {
    const el = page.getByText(text, { exact: false }).first();
    await el.click({ timeout: 8000 });
    console.log('clicked text: ' + text);
  } else if (selector) {
    await page.locator(selector).first().click({ timeout: 8000 });
    console.log('clicked: ' + selector);
  }
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/${label}-${Date.now()}.png` });
  console.log('shot saved');
} catch (e) { console.log('ERR: ' + e.message.slice(0, 300)); }
finally { await browser.close(); }
