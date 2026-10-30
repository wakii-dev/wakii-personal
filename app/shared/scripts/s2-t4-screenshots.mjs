// s2-t4-screenshots.mjs — browser proof S2-T4 (master plan §15 T4 Step 3):
// login flow mới (cookie + memory) trên stack compose :8080 — screenshots vào
// docs/superpowers/evidence/. Chạy: node app/shared/scripts/s2-t4-screenshots.mjs
// (resolves @playwright/test qua devDeps của app/shared).
// ⚠️ Chạy SAU khi proof API (scripts/smoke/s2-t4-proof.sh) ALL GREEN.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.GW || 'http://localhost:8080';
const OUT = 'docs/superpowers/evidence';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

// 1) Trang login mới (layout doltech) — chưa login
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.waitForSelector('#auth-email', { timeout: 15000 });
await page.waitForTimeout(600); // motion/banner settle
await page.screenshot({ path: `${OUT}/s2-t4-login-page.png`, fullPage: false });
console.log('shot 1: s2-t4-login-page.png');

// 2) Login → về trang chủ, nav chip email (session redux từ profile auth-svc)
await page.fill('#auth-email', 'alice@demo.local');
await page.fill('#auth-password', 'demo-password');
await page.getByRole('button', { name: 'Đăng nhập' }).click();
await page.waitForSelector('[data-testid="nav-user"]', { timeout: 15000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/s2-t4-logged-in.png`, fullPage: false });
console.log('shot 2: s2-t4-logged-in.png');

// 3) Hard rule §14.1-3 — localStorage TRỐNG token + cookie wakii_rt httpOnly
const storageProbe = await page.evaluate(() => ({
  bp_jwt: window.localStorage.getItem('bp.jwt'),
  bp_rt: window.localStorage.getItem('bp.rt'),
  localStorageKeys: Object.keys(window.localStorage),
  documentCookieReadable: document.cookie, // cookie httpOnly KHÔNG lộ ở đây
}));
const cookies = await context.cookies(); // ALL cookies — wakii_rt Path=/api/auth/v1 không path-match '/'
const rt = cookies.find((c) => c.name === 'wakii_rt');
const evidence = {
  localStorage: storageProbe,
  cookie: rt
    ? { name: rt.name, httpOnly: rt.httpOnly, sameSite: rt.sameSite, secure: rt.secure, path: rt.path, domain: rt.domain, expires: rt.expires > 0 ? 'session-persistent (Max-Age 30d)' : rt.expires }
    : 'MISSING',
};
console.log(JSON.stringify(evidence, null, 2));
const hardRuleOk = storageProbe.bp_jwt === null && storageProbe.bp_rt === null && rt?.httpOnly === true;
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#0d1117;color:#e6edf3;font:13px/1.5 ui-monospace,Menlo,monospace;padding:24px">
<div style="color:#8b949e;margin-bottom:12px">S2-T4 browser evidence — ${BASE} · hard rule §14.1-3: ${hardRuleOk ? '<span style="color:#3fb950">PASS — localStorage KHÔNG có token, refresh là cookie httpOnly</span>' : '<span style="color:#f85149">FAIL</span>'}</div>
<pre style="white-space:pre-wrap;margin:0">${JSON.stringify(evidence, null, 2).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</pre>`;
writeFileSync('/tmp/s2t4-evidence.html', html);
await page.setViewportSize({ width: 900, height: 640 });
await page.goto(`file:///tmp/s2t4-evidence.html`);
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/s2-t4-devtools-cookies.png` });
console.log(`shot 3: s2-t4-devtools-cookies.png (hardRuleOk=${hardRuleOk})`);

// 4) F5 — session sống nhờ re-hydrate từ refresh cookie (bootstrapSession)
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="nav-user"]', { timeout: 15000 });
await page.screenshot({ path: `${OUT}/s2-t4-reload-still-logged-in.png` });
console.log('shot 4: s2-t4-reload-still-logged-in.png (session re-hydrate từ cookie sau F5)');

await browser.close();
console.log(`HARD RULE: ${hardRuleOk ? 'PASS' : 'FAIL'}`);
process.exit(hardRuleOk ? 0 : 1);
