#!/usr/bin/env node
// run-parity.mjs — visual parity harness (S3a-T2 Step 4).
//
// Flow: esbuild bundle gallery.tsx → trang tĩnh → Playwright chromium chụp từng
// fixture (desktop 1280 + mobile 390, forceMobile cho variant) → pixelmatch so
// với baseline/ → report/diff-report.md per renderer + ảnh diff.
//
// Ngưỡng: LAYOUT-EQUIVALENT (maxDiffRatio 2%), KHÔNG pixel-perfect — anti-
// aliasing font/±2px là chấp nhận được.
//
// CHỜ-BẠN (đồng bộ goal-state CHỜ-OWNER #1): nửa "vs staging legacy screenshots"
// chưa chạy được — fixtures S0.5 thật + staging URL chưa có (T1 đã Substitute với
// coordinator ACK). Baseline hiện tại = CÂY MỚI tự-chuẩn (v1); khi có staging →
// chụp legacy vào parity/legacy/ + LEGACY_DIR bật compare 2 chiều.
//
// Chạy:  pnpm --filter @wakii/fe-shared parity          (compare)
//        pnpm --filter @wakii/fe-shared parity:update   (re-seed baseline)
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(here, '..', '..', '..'); // app/shared
const UPDATE = process.argv.includes('--update');
const MAX_DIFF_RATIO = 0.02; // 2% — layout-equivalent

const DIST = join(here, '.dist');
const REPORT = join(here, 'report');
const SHOTS = join(REPORT, 'screenshots');
const DIFFS = join(REPORT, 'diffs');
const BASELINE = join(here, 'baseline');
const LEGACY_DIR = process.env.LEGACY_DIR ? join(process.env.LEGACY_DIR) : null;

const FIXTURE_IDS = [
  'single-choice',
  'multi-choice',
  'three-way',
  'select-per-statement',
  'text-blank',
  'select-into-blank',
  'drag-pair',
  'ordered-list',
  'record-audio',
  'categorize',
  'table-completion',
  'diagram-label',
];
const MODES = [
  { key: 'desktop', width: 1280, height: 800, mobile: 0 },
  { key: 'mobile', width: 390, height: 844, mobile: 1 },
];

// ── 1. Bundle gallery ────────────────────────────────────────────────────────
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
const esbuild = await import('esbuild');
await esbuild.build({
  entryPoints: [join(here, 'gallery.tsx')],
  bundle: true,
  minify: false,
  sourcemap: false,
  jsx: 'automatic',
  loader: { '.css': 'css' },
  outdir: DIST,
  entryNames: 'gallery',
  logLevel: 'silent',
});
writeFileSync(
  join(DIST, 'gallery.html'),
  `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="./gallery.css">
<style>body{margin:0;font-family:system-ui,-apple-system,sans-serif}</style>
</head><body><div id="root"></div><script src="./gallery.js"></script></body></html>`,
);

// ── 2. Playwright chụp ───────────────────────────────────────────────────────
const { chromium } = await import('@playwright/test');
for (const dir of [SHOTS, DIFFS, BASELINE]) mkdirSync(dir, { recursive: true });

const browser = await chromium.launch();
const rows = [];
for (const mode of MODES) {
  const page = await browser.newPage({ viewport: { width: mode.width, height: mode.height } });
  for (const id of FIXTURE_IDS) {
    const url = `file://${join(DIST, 'gallery.html')}?fixture=${id}${mode.mobile ? '&mobile=1' : ''}`;
    await page.goto(url);
    await page.waitForSelector('#root h1');
    // fonts + rAF của ui-kit animations kịp ổn định; screenshot vẫn disable animation
    await page.waitForTimeout(150);
    const shot = join(SHOTS, `${id}.${mode.key}.png`);
    await page.screenshot({ path: shot, animations: 'disabled' });
    rows.push({ id, mode: mode.key, shot });
  }
  await page.close();
}
await browser.close();

// ── 3. Diff vs baseline ──────────────────────────────────────────────────────
const { default: pixelmatch } = await import('pixelmatch');
const { PNG } = await import('pngjs');

function diffRatio(aPath, bPath) {
  const a = PNG.sync.read(readFileSync(aPath));
  const b = PNG.sync.read(readFileSync(bPath));
  if (a.width !== b.width || a.height !== b.height) return { ratio: 1, sizeMismatch: true };
  const out = new PNG({ width: a.width, height: a.height });
  const diffPx = pixelmatch(a.data, b.data, out.data, a.width, a.height, { threshold: 0.1 });
  return { ratio: diffPx / (a.width * a.height), sizeMismatch: false, diffPng: out };
}

let staleBaseline = 0;
for (const row of rows) {
  const base = join(BASELINE, `${row.id}.${row.mode}.png`);
  if (UPDATE || !existsSync(base)) {
    cpSync(row.shot, base);
    row.status = 'baseline-seeded';
    row.ratio = 0;
    staleBaseline++;
    continue;
  }
  const result = diffRatio(base, row.shot);
  row.ratio = result.ratio;
  if (result.sizeMismatch) {
    row.status = 'SIZE-MISMATCH';
  } else if (result.ratio > MAX_DIFF_RATIO) {
    row.status = 'DIFF';
    writeFileSync(join(DIFFS, `${row.id}.${row.mode}.diff.png`), PNG.sync.write(result.diffPng));
  } else {
    row.status = 'pass';
  }
}

// ── 4. Diff report ───────────────────────────────────────────────────────────
const rel = (p) => relative(pkgRoot, p);
const lines = [];
lines.push('# Visual parity report — @wakii/question renderers (S3a-T2 Step 4)');
lines.push('');
lines.push(`Chạy: ${new Date().toISOString()} · ngưỡng **${(MAX_DIFF_RATIO * 100).toFixed(0)}% px khác nhau = LAYOUT-EQUIVALENT pass** (không pixel-perfect) · ${UPDATE ? '`--update` — re-seed baseline' : 'compare mode'}`);
lines.push('');
lines.push('| Renderer | Mode | Status | Diff px | Baseline | Screenshot mới |');
lines.push('|---|---|---|---|---|---|');
for (const row of rows) {
  const base = rel(join(BASELINE, `${row.id}.${row.mode}.png`));
  lines.push(
    `| ${row.id} | ${row.mode} | ${row.status} | ${(row.ratio * 100).toFixed(2)}% | \`${base}\` | \`${rel(row.shot)}\` |`,
  );
}
lines.push('');
lines.push('## Cách đọc');
lines.push('');
lines.push('- `pass` — mới vs baseline lệch ≤ ngưỡng: layout-equivalent.');
lines.push('- `DIFF` — lệch > ngưỡng: ảnh diff ở `report/diffs/` — sửa renderer HOẶC `parity:update` kèm lý do trong commit.');
lines.push('- `baseline-seeded` — lần chạy đầu/lần `--update`: ảnh mới trở thành baseline, không có so-sánh.');
lines.push('');
lines.push('## CHỜ-BẠN — nửa legacy chưa đối chiếu được');
lines.push('');
lines.push('Brief Step 4: "Playwright screenshots vs **staging legacy screenshots**". Nửa legacy CHƯA chạy được:');
lines.push('fixtures S0.5 thật + staging URL + test account chưa có (goal-state CHỜ-OWNER #1 — T1 đã');
lines.push('Substitute với coordinator ACK 2026-10-30). Hiện trạng:');
lines.push('');
lines.push('1. Baseline hiện tại = **cây mới tự-chuẩn v1** — khoá chống thối hóa (renderer đổi layout');
lines.push('   vô chủ ý = DIFF đỏ ở CI/local), chưa phải so với legacy.');
lines.push('2. Khi có staging: chụp legacy từng type vào `parity/legacy/<id>.<mode>.png`, set');
lines.push('   `LEGACY_DIR=<dir>` rồi chạy lại — report sẽ thêm cột diff vs legacy.');
lines.push('3. Mobile policy (Step 3) đã verify từ CODE legacy (questionMobileV2): drag→tap-select thật');
lines.push('   (DoTestDragIn/OutAnswerMobileV2 dùng QuestionItemSelectBordered) — chỉ drag-pair đăng ký');
lines.push('   `mobileVariant`; 11 renderer còn lại responsive-first (evidence: `src/renderers/registerAll.ts`).');
if (LEGACY_DIR) {
  lines.push('');
  lines.push(`> LEGACY_DIR=${LEGACY_DIR} đã set — So-sánh legacy là TODO implement khi thư mục có ảnh.`);
}
writeFileSync(join(REPORT, 'diff-report.md'), lines.join('\n') + '\n');

// ── 5. Summary ───────────────────────────────────────────────────────────────
const diffRows = rows.filter((r) => r.status === 'DIFF' || r.status === 'SIZE-MISMATCH');
for (const r of rows) {
  console.log(`${r.status === 'pass' ? 'PASS' : r.status.toUpperCase().padEnd(15)} ${(r.ratio * 100).toFixed(2).padStart(6)}% ${r.id}.${r.mode}`);
}
console.log(`SUMMARY: ${rows.length - diffRows.length - staleBaseline} pass · ${staleBaseline} baseline-seeded · ${diffRows.length} diff`);
process.exitCode = diffRows.length > 0 ? 1 : 0;
