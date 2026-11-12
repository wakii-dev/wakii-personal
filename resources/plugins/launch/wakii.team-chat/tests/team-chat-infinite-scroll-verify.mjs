// Dev-app verify (CEO 10/11): team-chat panel đọc DB — unlimited tail +
// infinite scroll giữ scroll anchor + tin mới auto-scroll đáy. Chạy nền
// ORCA_BACKGROUND_LAUNCH=1 + CDP, không đụng profile thật.
// Usage: node resources/plugins/launch/wakii.team-chat/tests/team-chat-infinite-scroll-verify.mjs
import { spawn } from 'node:child_process'
import esbuild from 'esbuild'
import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const REPO = path.resolve(import.meta.dirname, '../../../../..')
const PLUGIN_DIR = path.join(REPO, 'resources/plugins/launch/wakii.team-chat')
const CDP_PORT = 9333
const EVIDENCE = path.join(REPO, 'docs/superpowers/evidence/team-chat-infinite-scroll')
const results = []
const report = (ok, name, detail = '') => {
  results.push({ ok, name, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

async function importTsModule(entryPath, outfile) {
  await esbuild.build({ entryPoints: [entryPath], outfile, bundle: true, format: 'esm', platform: 'node', target: 'node22', logLevel: 'silent' })
  return import(pathToFileURL(outfile))
}

// Mason đang sửa kit cùng worktree → cây plugin đổi liên tục. Rehash ngay
// trước launch để bootstrap không từ chối ('content does not match index').
async function rehashBundledIndex() {
  const { createRequire } = await import('node:module')
  const req = createRequire(path.join(REPO, 'config/scripts/kit-rehash-check.mjs'))
  const { hashPackagedPluginTree } = req('./desktop-distribution/runtime-verification/verify-packaged-plugin-resources.cjs')
  const hash = hashPackagedPluginTree(PLUGIN_DIR)
  const indexPath = path.join(REPO, 'resources/plugins/launch/bundled-plugins.json')
  const index = JSON.parse(readFileSync(indexPath, 'utf8'))
  const entry = index.plugins.find((p) => p.pluginKey === 'wakii.team-chat')
  if (entry && entry.contentHash !== hash) {
    entry.contentHash = hash
    writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n')
    console.log('rehashed bundled-plugins.json → ' + hash.slice(0, 12))
  }
}

async function seedDb(appData) {
  const dbPath = path.join(appData, 'team-chat', 'team-chat.db')
  const { initTeamDb, ensureRoom, insertMessage } = await import(pathToFileURL(path.join(PLUGIN_DIR, 'lib/team-db.mjs')))
  const db = initTeamDb(dbPath)
  const base = Date.now() - 1_000_000
  // 450 tin ~1KB → tổng ~460KB > cap slot 240KB: tail bị cắt cũ-nhất → infinite scroll có việc
  const big = 'z'.repeat(1000)
  ensureRoom(db, 'general')
  for (let i = 0; i < 450; i++) insertMessage(db, { room: 'general', from: 'seeder', role: 'worker', text: 'seed-' + i + ' ' + big, at: base + i * 1000 })
  db.close()
  return 450
}

async function seedProfile(userDataDir, isolatedHome, consents) {
  mkdirSync(userDataDir, { recursive: true })
  const profileModule = await importTsModule(
    path.join(REPO, 'tests/e2e/helpers/e2e-completed-onboarding-profile.ts'),
    path.join(userDataDir, '.onboarding-profile.mjs')
  )
  const profile = profileModule.getE2ECompletedOnboardingProfile()
  profile.settings = { ...profile.settings, pluginSystemEnabled: true, pluginConsents: consents, disabledPlugins: [], devPluginPaths: [] }
  await fs.writeFile(path.join(userDataDir, 'orca-data.json'), JSON.stringify(profile, null, 2))
}

async function collectConsents() {
  const fingerprint = await importTsModule(
    path.join(REPO, 'src/shared/plugins/approval/plugin-consent-fingerprint.ts'),
    path.join(mkdtempSync(path.join(tmpdir(), 'tc-fp-')), 'fingerprint.mjs')
  )
  const { fingerprintPluginConsent } = fingerprint
  // Consent fingerprint bundle = manifest + content identity (tree hash) —
  // thiếu tham số 2 → 'pending' vĩnh viễn (needsReconsent).
  const req = (await import('node:module')).createRequire(path.join(REPO, 'config/scripts/kit-rehash-check.mjs'))
  const { hashPackagedPluginTree } = req('./desktop-distribution/runtime-verification/verify-packaged-plugin-resources.cjs')
  const treeHash = hashPackagedPluginTree(PLUGIN_DIR)
  const consents = {}
  const launchDir = path.join(REPO, 'resources/plugins/launch')
  for (const entry of await fs.readdir(launchDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const manifestPath = path.join(launchDir, entry.name, 'orca-plugin.json')
    if (!existsSync(manifestPath)) continue
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
    const identity = entry.name === 'wakii.team-chat' ? treeHash : undefined
    consents[`${manifest.publisher}.${manifest.id}`] = fingerprintPluginConsent(manifest, identity)
  }
  return consents
}

async function waitCdp(timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)
      if (res.ok) return true
    } catch { /* chưa lên */ }
    await new Promise((r) => setTimeout(r, 2000))
  }
  return false
}

async function main() {
  mkdirSync(EVIDENCE, { recursive: true })
  const tempRoot = mkdtempSync(path.join(tmpdir(), 'tc-scroll-verify-'))
  const isolatedHome = path.join(tempRoot, 'home')
  const userDataDir = path.join(tempRoot, 'user-data')
  const appData = path.join(tempRoot, 'appdata')
  mkdirSync(isolatedHome, { recursive: true })
  mkdirSync(path.join(isolatedHome, '.claude', 'chat'), { recursive: true })

  await rehashBundledIndex()
  const workerAppData = path.join(isolatedHome, 'Library', 'Application Support', 'orca')
  mkdirSync(path.join(workerAppData, 'team-chat'), { recursive: true })
  const seeded = await seedDb(workerAppData)
  await seedProfile(userDataDir, isolatedHome, await collectConsents())
  console.log(`seeded ${seeded} messages, profile + consents at ${tempRoot}`)

  const child = spawn('pnpm', ['dev', '--', `--remote-debugging-port=${CDP_PORT}`], {
    cwd: REPO,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      HOME: isolatedHome,
      USERPROFILE: isolatedHome,
      ORCA_DEV_USER_DATA_PATH: userDataDir,
      ORCA_APP_DATA: appData,
      ORCA_BACKGROUND_LAUNCH: '1',
      ORCA_BYPASS_SINGLE_INSTANCE_LOCK: '1',
      ORCA_DISABLE_MACOS_LOGIN_SHELL: '1',
      PNPM_HOME: path.join(process.env.HOME || '/Users/hoivu', 'Library/pnpm')
    }
  })
  child.stdout.on('data', (d) => process.stdout.write(`[app] ${d}`.split('\n').filter(Boolean).slice(-1).join('\n') + '\n'))
  child.stderr.on('data', (d) => process.stdout.write(`[app:err] ${d}`.split('\n').filter(Boolean).slice(-1).join('\n') + '\n'))

  try {
    if (!(await waitCdp(300_000))) throw new Error('CDP không lên sau 5 phút')
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`)
    try {
      const pages = () => browser.contexts().flatMap((c) => c.pages())
      const withTimeout = (promise, ms) => Promise.race([promise, new Promise((r) => setTimeout(() => r(null), ms))])
      const findPanel = async () => {
        // Plugin frame = srcdoc iframe (url 'about:srcdoc') — detect theo marker DOM.
        // Evaluate có thể treo trên frame chưa có execution context — race 2s.
        for (const page of pages()) {
          for (const f of page.frames()) {
            const isPanel = await withTimeout(f.evaluate(() => !!document.getElementById('messages') && !!document.getElementById('count')).catch(() => null), 2000)
            if (isPanel) return { frame: f, page }
          }
        }
        return null
      }
      let panel = null
      let panelPage = null
      const deadline = Date.now() + 300_000
      let clicked = false
      while (Date.now() < deadline && !panel) {
        const hit = await findPanel()
        if (hit) { panel = hit.frame; panelPage = hit.page; break }
        if (!clicked || Date.now() % 60_000 < 3_000) {
          for (const page of pages()) {
            const btn = page.getByRole('button', { name: /team chat/i }).first()
            try {
              await btn.waitFor({ state: 'visible', timeout: 5000 })
              await btn.click()
              clicked = true
              console.log('clicked Team Chat activity bar button')
              break
            } catch { /* trang này chưa có nút — sang trang kế */ }
          }
        }
        await new Promise((r) => setTimeout(r, 3000))
      }
      if (!panel) {
        for (const page of pages()) {
          console.log('PAGE url=' + page.url())
          const labels = await page.evaluate(() => [...document.querySelectorAll('button,[role=button],[role=tab]')].map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 80)).catch((e) => ['EVAL-ERR ' + e.message])
          console.log('  buttons: ' + JSON.stringify(labels))
          console.log('  frames: ' + JSON.stringify(page.frames().map((f) => f.url())))
          const plist = await page.evaluate(async () => {
            try {
              const api = window.api && window.api.plugins
              if (!api || !api.list) return 'NO-PLUGINS-API'
              const list = await api.list()
              const p0 = (list || [])[0]
              return p0 ? JSON.stringify({ key: p0.pluginKey, status: p0.status, consentFingerprint: p0.consentFingerprint, needsReconsent: p0.needsReconsent, error: p0.error, bundled: p0.bundled, isDev: p0.isDev }) : 'EMPTY'
            } catch (e) { return 'LIST-ERR ' + e.message }
          })
          console.log('  plugins: ' + plist)
        }
        throw new Error('không thấy frame team-chat panel.html')
      }
      console.log('panel frame: ' + panel.url())

      const rowCount = () => panel.evaluate(() => document.querySelectorAll('#messages .row').length)
      const countText = () => panel.evaluate(() => document.getElementById('count').textContent)

      // Chờ tail render xong (poll ổn định 2 nhịp)
      let prev = -1
      let stable = 0
      for (let i = 0; i < 40 && stable < 2; i++) {
        const n = await rowCount()
        if (n === prev && n > 0) stable++
        else stable = 0
        prev = n
        await new Promise((r) => setTimeout(r, 2500))
      }
      const initialRows = await rowCount()
      report(initialRows > 100 && initialRows < seeded, 'unlimited tail — không còn FIFO 300, tail bị cap byte cắt', `rows=${initialRows}/${seeded} count="${await countText()}"`)
      await panel.evaluate(() => document.getElementById('messages').scrollTop = 0)
      await new Promise((r) => setTimeout(r, 500))
      await panelPage.screenshot({ path: path.join(EVIDENCE, '1-initial-tail.png') })

      // Scroll lên đỉnh → load trang cũ, giữ anchor
      const h0 = await panel.evaluate(() => { const m = document.getElementById('messages'); return { h: m.scrollHeight, top: m.scrollTop } })
      const firstVisibleBefore = await panel.evaluate(() => {
        const m = document.getElementById('messages')
        const rows = [...m.querySelectorAll('.row')]
        return rows.find((r) => r.offsetTop >= m.scrollTop)?.querySelector('.nm')?.textContent || ''
      })
      await panel.evaluate(() => { document.getElementById('messages').scrollTop = 0 })
      let loadedOlder = 0
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 2500))
        const n = await rowCount()
        if (n > initialRows) { loadedOlder = n; break }
      }
      report(loadedOlder > initialRows, 'infinite scroll — cuộn lên load trang cũ', `rows ${initialRows} → ${loadedOlder}`)
      const h1 = await panel.evaluate(() => { const m = document.getElementById('messages'); return { h: m.scrollHeight, top: m.scrollTop } })
      const expectedTop = h0.top + (h1.h - h0.h)
      report(Math.abs(h1.top - expectedTop) < 40, 'scroll anchor giữ viewport khi prepend', `top ${h0.top}→${h1.top} (expect ~${expectedTop})`)
      const firstVisibleAfter = await panel.evaluate(() => {
        const m = document.getElementById('messages')
        const rows = [...m.querySelectorAll('.row')]
        return rows.find((r) => r.offsetTop >= m.scrollTop)?.querySelector('.nm')?.textContent || ''
      })
      report(firstVisibleBefore === firstVisibleAfter && firstVisibleBefore !== '', 'dòng đang đọc không nhảy', `"${firstVisibleBefore}" → "${firstVisibleAfter}"`)
      await panelPage.screenshot({ path: path.join(EVIDENCE, '2-older-loaded-anchor.png') })

      // Cuộn tiếp tới hết bus → '— Đầu phòng —'
      let endSeen = false
      let finalRows = loadedOlder
      for (let i = 0; i < 12 && !endSeen; i++) {
        await panel.evaluate(() => { document.getElementById('messages').scrollTop = 0 })
        await new Promise((r) => setTimeout(r, 3000))
        finalRows = await rowCount()
        endSeen = await panel.evaluate(() => [...document.querySelectorAll('#messages .notice')].some((n) => n.textContent.includes('Đầu phòng')))
      }
      report(endSeen, 'hết bus hiện — Đầu phòng —', `rows=${finalRows}`)
      report(finalRows >= seeded, 'unlimited — đủ toàn bộ tin sau khi load hết', `rows=${finalRows}/${seeded}`)

      // Tin mới (ghi DB) → panel poll thấy + auto-scroll đáy
      // Quay đáy trước (đang đọc đầu phòng) — auto-scroll chỉ áp dụng khi ở đáy
      await panelPage.screenshot({ path: path.join(EVIDENCE, '3-end-of-room.png') })
      await panel.evaluate(() => { const m = document.getElementById('messages'); m.scrollTop = m.scrollHeight })
      await new Promise((r) => setTimeout(r, 1000))
      const { initTeamDb, insertMessage } = await import(pathToFileURL(path.join(PLUGIN_DIR, 'lib/team-db.mjs')))
      const db = initTeamDb(path.join(workerAppData, 'team-chat', 'team-chat.db'))
      insertMessage(db, { room: 'general', from: 'livesender', role: 'worker', text: 'live-tin-moi-cuoi', at: Date.now() })
      db.close()
      let liveSeen = false
      for (let i = 0; i < 10 && !liveSeen; i++) {
        await new Promise((r) => setTimeout(r, 2500))
        liveSeen = await panel.evaluate(() => document.getElementById('messages').textContent.includes('live-tin-moi-cuoi'))
      }
      const atBottom = await panel.evaluate(() => {
        const m = document.getElementById('messages')
        return m.scrollHeight - m.scrollTop - m.clientHeight < 80
      })
      report(liveSeen && atBottom, 'tin mới vào vẫn hiện + auto-scroll đáy', `seen=${liveSeen} atBottom=${atBottom}`)
      await panelPage.screenshot({ path: path.join(EVIDENCE, '4-live-message-bottom.png') })
    } finally {
      await browser.close()
    }
  } finally {
    try { process.kill(-child.pid, 'SIGTERM') } catch { /* đã chết */ }
    await new Promise((r) => setTimeout(r, 3000))
    try { process.kill(-child.pid, 'SIGKILL') } catch { /* đã chết */ }
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n=== ${results.length - failed.length}/${results.length} PASS ===`)
  if (failed.length) process.exit(1)
}

main().catch((e) => { console.error('VERIFY ERROR:', e); process.exit(1) })
