#!/usr/bin/env node
/**
 * ui-kit gap analysis (Slice 0 Task 8) — numbers, not vibes.
 * Side A: antd components actually used in the LEGACY doltech repo.
 * Side B: components exported by @wakii/ui-kit (upstream npm, installed).
 * Output: docs/adr data + stdout table. Zero deps.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const LEGACY = process.argv[2] ?? '../doltech';
const KIT_DIR = execSync("find node_modules/.pnpm -maxdepth 1 -name '@wakii+ui-kit*' | head -1", { cwd: process.cwd() })
  .toString()
  .trim() + '/node_modules/@wakii/ui-kit';

// ── Side A: antd imports in legacy (named + default-form) ──
const antdUsage = new Map(); // component → count
function scanDir(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const e of entries) {
    if (e === 'node_modules' || e === '.next' || e === '.turbo' || e.startsWith('.')) continue;
    const p = path.join(dir, e);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) { scanDir(p); continue; }
    if (!/\.(ts|tsx)$/.test(e)) continue;
    const src = readFileSync(p, 'utf8');
    for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]antd['"]/g)) {
      for (const raw of m[1].split(',')) {
        const name = raw.trim().split(/\s+as\s+/)[0].trim();
        if (name && /^[A-Z]/.test(name)) antdUsage.set(name, (antdUsage.get(name) ?? 0) + 1);
      }
    }
    for (const m of src.matchAll(/from\s*['"]antd\/([a-z-]+)['"]/g)) {
      const name = m[1].replace(/(^|-)([a-z])/g, (_, a, b) => a ? b.toUpperCase() : b.toUpperCase());
      antdUsage.set(name, (antdUsage.get(name) ?? 0) + 1);
    }
  }
}
scanDir(path.resolve(LEGACY, 'apps'));
scanDir(path.resolve(LEGACY, 'libs'));

// ── Side B: ui-kit exports (src index or dist d.ts) ──
const kitExports = new Set();
const idxCandidates = ['src/index.ts', 'src/index.tsx', 'dist/index.d.ts', 'dist/index.d.mts'];
for (const c of idxCandidates) {
  try {
    const src = readFileSync(path.join(KIT_DIR, c), 'utf8');
    for (const m of src.matchAll(/export\s+(?:\{([^}]+)\}|default\s+(\w+))/g)) {
      if (m[1]) for (const raw of m[1].split(',')) {
        const n = raw.trim().split(/\s+as\s+/).pop().trim();
        if (n && /^[A-Z]/.test(n)) kitExports.add(n);
      }
    }
    if (kitExports.size) break;
  } catch { /* try next */ }
}

// ── Report ──
const ranked = [...antdUsage.entries()].sort((a, b) => b[1] - a[1]);
const covered = ranked.filter(([n]) => kitExports.has(n));
const gap = ranked.filter(([n]) => !kitExports.has(n));
const totalFiles = ranked.reduce((s, [, c]) => s + c, 0);
const coveredFiles = covered.reduce((s, [, c]) => s + c, 0);

console.log(`antd usage (legacy): ${ranked.length} components, ${totalFiles} import-sites`);
console.log(`ui-kit exports: ${kitExports.size} names`);
console.log(`COVERED: ${covered.length} comps / ${coveredFiles} sites (${Math.round((coveredFiles / totalFiles) * 100)}%)`);
console.log(`GAP:     ${gap.length} comps / ${gap.reduce((s, [, c]) => s + c, 0)} sites`);
console.log('\nTOP GAP (contribution backlog, theo tần suất):');
for (const [n, c] of gap.slice(0, 25)) console.log(`  ${String(c).padStart(5)}  ${n}${kitExports.size === 0 ? '  ⚠ ui-kit exports chưa đọc được — kiểm tra KIT_DIR' : ''}`);
console.log('\nCOVERED top:');
for (const [n, c] of covered.slice(0, 10)) console.log(`  ${String(c).padStart(5)}  ${n}`);
