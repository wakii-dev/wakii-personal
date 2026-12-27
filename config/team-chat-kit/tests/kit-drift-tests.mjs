#!/usr/bin/env node
// kit-drift tests — auto re-deploy kit khi kitHash lệch (task_b37797b93655).
// Spawn bin thật + import lib trên TEMP dirs — KHÔNG BAO GIỜ đụng ~/.claude
// thật (root override / env WAKII_CLAUDE_HOME). Chạy: node tests/kit-drift-tests.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, cpSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ok, strictEqual } from 'node:assert'

const testsDir = fileURLToPath(new URL('.', import.meta.url))
const pluginRoot = resolve(testsDir, '..')
const realKitRoot = join(pluginRoot, 'kit')
const libDir = join(pluginRoot, 'lib')
const BIN = join(realKitRoot, 'bin', 'kit-drift-deploy')

function tempDir(tag) {
  const dir = mkdtempSync(join(tmpdir(), `kit-drift-${tag}-`))
  if (!dir.startsWith(tmpdir())) {throw new Error('temp root ngoài tmpdir — dừng')}
  return dir
}

// Fixture plugin root: kit copy + lib copy — kit.json VÁ đủ entry provides cho
// mọi bin trên đĩa (kit.json tại tip đang thiếu 5 entry — lane smith đang giữ,
// lane này không đụng). Test phải độc lập với trạng thái kit.json của tip.
const fixtureRoot = tempDir('fixture')
cpSync(realKitRoot, join(fixtureRoot, 'kit'), { recursive: true })
cpSync(libDir, join(fixtureRoot, 'lib'), { recursive: true })
cpSync(join(pluginRoot, 'directives.json'), join(fixtureRoot, 'directives.json')) // story-prompts import ../directives.json
const srcKitRoot = join(fixtureRoot, 'kit')
const manifest = JSON.parse(readFileSync(join(srcKitRoot, 'kit.json'), 'utf8'))
{
  const declared = new Set(manifest.provides.filter(e => e?.type === 'bin').map(e => e.name))
  const { readdirSync } = await import('node:fs')
  for (const f of readdirSync(join(srcKitRoot, 'bin'), { withFileTypes: true })) {
    if (!f.isFile() || f.name.startsWith('.') || declared.has(f.name)) {continue}
    manifest.provides.push({ type: 'bin', name: f.name, description: 'fixture declaration cho test (đĩa thiếu entry)' })
  }
  writeFileSync(join(srcKitRoot, 'kit.json'), `${JSON.stringify(manifest, null, 2)  }\n`)
}
const sourceHash = String(manifest.kitHash || '').trim()
ok(sourceHash, 'kit.json nguồn phải có kitHash để test drift')

// Temp claude home: sidecar trỏ srcKitRoot FIXTURE (read-only) + marker lệch.
function driftClaudeRoot(tag, { markerText = `0.0.0:ffffffffffffffff`, withMarker = true, sidecarRaw } = {}) {
  const claude = tempDir(tag)
  mkdirSync(join(claude, 'bin'), { recursive: true })
  writeFileSync(join(claude, 'bin', '.kit-provides.json'), sidecarRaw ?? JSON.stringify({
    provides: ['hook-session-start'], srcKitRoot, kitHash: sourceHash,
  }))
  if (withMarker) {writeFileSync(join(claude, '.story-team-kit-version'), markerText)}
  return claude
}

let pass = 0
let fail = 0
const failures = []
async function check(caseId, name, fn) {
  try {
    await fn()
    pass++
    console.log(`  ok ${caseId} ${name}`)
  } catch (e) {
    fail++
    failures.push(`${caseId} ${name}: ${e && e.message}`)
    console.error(`FAIL ${caseId} ${name}: ${e && e.message}`)
  }
}

const { resolveKitDriftState, runKitDriftDeploy, markerKitHash } = await import(pathToFileURL(join(libDir, 'kit-drift.mjs')))

// ---- T0 markerKitHash pure -------------------------------------------------
await check('T0', 'marker "2.28.0:a1e20aad48c79788" → hash a1e20aad48c79788', () => {
  strictEqual(markerKitHash('2.28.0:a1e20aad48c79788\n'), 'a1e20aad48c79788')
})
await check('T0b', 'marker không hash (kit cũ "2.3.0") → rỗng', () => {
  strictEqual(markerKitHash('2.3.0'), '')
})
await check('T0c', 'marker rỗng/undefined → rỗng', () => {
  strictEqual(markerKitHash(''), '')
  strictEqual(markerKitHash(undefined), '')
})

// ---- T1 drift → deploy đúng 1 lần ------------------------------------------
await check('T1', 'drift: marker hash lệch nguồn → deploy, marker cập nhật, file copy', async () => {
  const claude = driftClaudeRoot('t1')
  const r1 = await runKitDriftDeploy({ root: claude })
  ok(r1.ok, `deploy lần 1 phải ok: ${JSON.stringify(r1)}`)
  strictEqual(r1.mode, 'deployed')
  strictEqual(readFileSync(join(claude, '.story-team-kit-version'), 'utf8').trim(), `${manifest.version}:${sourceHash}`)
  ok(existsSync(join(claude, 'bin', 'hook-session-start')), 'bin kit phải được copy vào claude root')
  // Sau deploy: state phải noop — không còn drift
  strictEqual(resolveKitDriftState(claude).mode, 'noop')
})

// ---- T2 khớp → noop KHÔNG ghi ----------------------------------------------
await check('T2', 'khớp: noop, không đụng marker (mtime giữ nguyên)', async () => {
  const claude = driftClaudeRoot('t2', { markerText: `${manifest.version}:${sourceHash}` })
  const marker = join(claude, '.story-team-kit-version')
  const before = statSync(marker).mtimeMs
  const r = await runKitDriftDeploy({ root: claude })
  ok(r.ok, `noop phải ok: ${JSON.stringify(r)}`)
  strictEqual(r.mode, 'noop')
  strictEqual(statSync(marker).mtimeMs, before, 'marker bị ghi lại trong khi khớp — vi phạm noop')
})

// ---- T3 2 lần chạy liên tiếp không double-deploy ----------------------------
await check('T3', '2 lần liên tiếp: lần 1 deploy, lần 2 noop (không double-deploy)', async () => {
  const claude = driftClaudeRoot('t3')
  const marker = join(claude, '.story-team-kit-version')
  const r1 = await runKitDriftDeploy({ root: claude })
  strictEqual(r1.mode, 'deployed')
  const after1 = statSync(marker).mtimeMs
  const r2 = await runKitDriftDeploy({ root: claude })
  ok(r2.ok && r2.mode === 'noop', `lần 2 phải noop: ${JSON.stringify(r2)}`)
  strictEqual(statSync(marker).mtimeMs, after1, 'lần 2 ghi marker → double-deploy')
})

// ---- T4 sidecar thiếu/malformed → skip im -----------------------------------
await check('T4', 'sidecar malformed → skip, không ghi gì', async () => {
  const claude = driftClaudeRoot('t4', { sidecarRaw: 'không phải json{{' })
  const warns = []
  const r = await runKitDriftDeploy({ root: claude, warn: (m) => warns.push(m) })
  ok(r.ok, `skip phải ok (không phải lỗi): ${JSON.stringify(r)}`)
  strictEqual(r.mode, 'skip')
  strictEqual(warns.length, 0, 'skip im lặng nhưng lại cảnh báo')
  ok(!existsSync(join(claude, 'bin', 'hook-session-start')), 'skip mà copy file → sai')
})
await check('T4b', 'srcKitRoot mất (worktree xoá) → skip', () => {
  const claude = tempDir('t4b')
  mkdirSync(join(claude, 'bin'), { recursive: true })
  writeFileSync(join(claude, 'bin', '.kit-provides.json'), JSON.stringify({ srcKitRoot: join(claude, 'khong-ton-tai'), kitHash: 'aabbccdd' }))
  strictEqual(resolveKitDriftState(claude).mode, 'skip')
})

// ---- T5 nguồn kit.json hỏng → fail-loud 1 dòng ------------------------------
await check('T5', 'kit.json nguồn malformed → deploy fail, cảnh báo đúng 1 dòng', async () => {
  // Plugin root giả: kit riêng (manifest hỏng) + lib copy THẬT để installer import được
  const plugin = tempDir('t5')
  mkdirSync(join(plugin, 'kit', 'bin'), { recursive: true })
  writeFileSync(join(plugin, 'kit', 'kit.json'), 'broken{{{')
  writeFileSync(join(plugin, 'kit', 'bin', 'stub-tool'), '#!/bin/sh\n')
  cpSync(libDir, join(plugin, 'lib'), { recursive: true })
  const claude = tempDir('t5-claude')
  mkdirSync(join(claude, 'bin'), { recursive: true })
  writeFileSync(join(claude, 'bin', '.kit-provides.json'), JSON.stringify({ srcKitRoot: join(plugin, 'kit'), kitHash: 'aabbccdd' }))
  writeFileSync(join(claude, '.story-team-kit-version'), '0.0.0:ffffffffffffffff')
  const warns = []
  const r = await runKitDriftDeploy({ root: claude, warn: (m) => warns.push(m) })
  strictEqual(r.ok, false, 'deploy trên manifest hỏng phải báo fail')
  strictEqual(warns.length, 1, `cảnh báo phải đúng 1 dòng (nhận ${warns.length}): ${JSON.stringify(warns)}`)
  ok(warns[0].includes('kit-drift'), 'cảnh báo phải mang nhãn kit-drift')
})

// ---- T6 marker thiếu hẳn (máy chưa install xong) → drift --------------------
await check('T6', 'marker thiếu, sidecar còn → drift (re-deploy an toàn idempotent)', async () => {
  const claude = driftClaudeRoot('t6', { withMarker: false })
  strictEqual(resolveKitDriftState(claude).mode, 'drift')
})

// ---- T7 bin subprocess: drift deploy qua wrapper env, stdout sạch -----------
await check('T7', 'bin subprocess: drift → exit 0, stdout rỗng, marker cập nhật', () => {
  const claude = driftClaudeRoot('t7')
  const r = spawnSync(process.execPath, [BIN], {
    env: { ...process.env, WAKII_CLAUDE_HOME: claude },
    encoding: 'utf8', timeout: 60000,
  })
  strictEqual(r.status, 0, `bin phải exit 0 (stderr: ${r.stderr})`)
  strictEqual(r.stdout, '', 'bin khớp/noop không được in stdout (spam context)')
  strictEqual(readFileSync(join(claude, '.story-team-kit-version'), 'utf8').trim(), `${manifest.version}:${sourceHash}`)
})
await check('T7b', 'bin subprocess: khớp → exit 0, stdout rỗng, không ghi', () => {
  const claude = driftClaudeRoot('t7b', { markerText: `${manifest.version}:${sourceHash}` })
  const marker = join(claude, '.story-team-kit-version')
  const before = statSync(marker).mtimeMs
  const r = spawnSync(process.execPath, [BIN], {
    env: { ...process.env, WAKII_CLAUDE_HOME: claude },
    encoding: 'utf8', timeout: 60000,
  })
  strictEqual(r.status, 0)
  strictEqual(r.stdout, '')
  strictEqual(statSync(marker).mtimeMs, before)
})

console.log(`\nkit-drift-tests: ${pass} pass, ${fail} fail`)
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
