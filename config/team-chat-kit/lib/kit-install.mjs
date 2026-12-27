// Kit install: đồng bộ kit/ ra ~/.claude (bins/skills/agents) + hooks + manifest
// validation + kitHash/intact check. Layer L3: kit-bins + kit-manifest + story-hooks ← kit-install.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, cpSync, rmSync, chmodSync, renameSync } from 'node:fs'
import { join, resolve, extname } from 'node:path'
import { KIT_ROOT, installedKitIntact } from './kit-bins.mjs'
import { validateKitManifest, notifyKitBlocked } from './kit-manifest.mjs'
import { mergeStoryHooks } from './story-hooks.mjs'
import { homeDir, chatDir } from './bus.mjs'
import { baseClaudeHome, defaultDbPath } from './claude-root.mjs'
import { initTeamDb } from './team-db.mjs'


// Skills đã retire khỏi kit nhưng còn nằm lại ~/.claude/skills từ các bản cài
// cũ — installKit dọn theo danh sách biết trước này. KHÔNG tự xoá skill ngoài
// danh sách (huashu-design, issue-fix-loop... là skill của user/khác, không
// thuộc kit). Bổ sung vào đây mỗi khi retire skill (2.15.0: 5 skills đầu tiên).
// 2.15.0 retire 5 + 2.16.0 Phase-1 retire 6 (moved vào kênh skills/ của repo) —
// BỔ SUNG VÀO ĐÂY MỖI KHI RETIRE (chỉ dẫn trong 2.16.1 từng bị bỏ qua cho 2.16.0)
const RETIRED_SKILL_DIRS = [
  'brainstorm', 'bridge-router', 'execute-plan', 'graph-engineering', 'gpt-taste',
  'design-taste-frontend', 'figma-orientation', 'frontend-design', 'image-to-code',
  'web-design-guidelines',
]

// Multi-home phân phối kit skills (CEO): kit skills vào homes của MỌI agent CLI
// phát hiện trên máy — format SKILL.md là chuẩn chung, mapping global path theo
// skills.sh (vercel-labs/skills docs/agents.md). Claude home đã cài ở copy loop
// chính. Detect home không tồn tại → skip im lặng; lỗi 1 home không chặn home khác.
export function agentSkillsHomeTargets(userHome) {
  return [
    { detect: join(userHome, '.codex'), target: join(userHome, '.agents', 'skills') }, // Codex/Zed/Cline/Pi dùng chung ~/.agents
    { detect: join(userHome, '.agents'), target: join(userHome, '.agents', 'skills') },
    { detect: join(userHome, '.gemini'), target: join(userHome, '.gemini', 'skills') },
    { detect: join(userHome, '.gemini', 'config'), target: join(userHome, '.gemini', 'config', 'skills') }, // Antigravity
    { detect: join(userHome, '.cursor'), target: join(userHome, '.cursor', 'skills') },
    { detect: join(userHome, '.copilot'), target: join(userHome, '.copilot', 'skills') },
    { detect: join(userHome, '.kiro'), target: join(userHome, '.kiro', 'skills') },
    { detect: join(userHome, '.config', 'opencode'), target: join(userHome, '.config', 'opencode', 'skills') },
    { detect: join(userHome, '.codeium', 'windsurf'), target: join(userHome, '.codeium', 'windsurf', 'skills') },
    { detect: join(userHome, '.config', 'agents'), target: join(userHome, '.config', 'agents', 'skills') }, // Universal/Amp/Replit
  ]
}

export function installKitSkillsToAgentHomes(userHome, kitRoot, log = () => {}) {
  const src = join(kitRoot, 'skills')
  if (!existsSync(src)) {return []}
  const done = []
  const seen = new Set()
  for (const { detect, target } of agentSkillsHomeTargets(userHome)) {
    if (!existsSync(detect) || seen.has(target)) {continue}
    seen.add(target)
    try {
      mkdirSync(target, { recursive: true })
      for (const ent of readdirSync(src, { withFileTypes: true })) {
        const to = join(target, ent.name)
        rmSync(to, { recursive: true, force: true })
        cpSync(join(src, ent.name), to, { recursive: true })
      }
      done.push(target)
    } catch (e) {
      log(`story-team-kit: agent home ${target} install skip — ${e && e.message}`)
    }
  }
  return done
}

// ── MCP team-chat per-provider (CEO duyệt 12/11): sau kit-install, MỌI agent
// trong roster teamChat.agents có entry MCP team-chat trong client config của
// provider nó — env MCP_ROLE (tên *captain* → captain, còn lại → worker) +
// MCP_FROM = <agent name>; command = <deploy>/bin/team-chat-mcp-server.
// Merge JSON trong Node (KHÔNG spawn provider CLI từ app — house ruling
// kit-install: runProcess seam risk trên Windows; format mcpServers/mcp.servers
// xác định, merge giữ nguyên phần khác). Idempotent: entry cùng name → so
// command/args/env, khác thì update, giống thì skip. Fail không chặn install.

const MCP_TEAM_CHAT_BIN = join('bin', 'team-chat-mcp-server')
// captain + zcaptain (entry thay captain trong rooms.captain) → role captain.
const isCaptainAgent = (name) => name === 'captain' || name === 'zcaptain'
// Tên server trong config: captain/zcaptain giữ tên canonical `team-chat`
// (khớp docs captain.md + entry có sẵn), worker → `team-chat-<agent>`.
const mcpServerKey = (name) => (isCaptainAgent(name) ? 'team-chat' : `team-chat-${name}`)

// Agent không khai provider → defaultProvider roster (claude); zcaptain → zcode.
// Windows (bug CEO 13/11): không thực thi trực tiếp file node-script (shebang chỉ
// đúng trên unix) → command 'node' + args trỏ bin. Platform khác giữ nguyên.
export function agentMcpPlan(rosterAgents, defaultProvider, claudeHome, platform = process.platform) {
  const binPath = join(claudeHome, MCP_TEAM_CHAT_BIN)
  const isWin = platform === 'win32'
  const command = isWin ? 'node' : binPath
  const args = isWin ? [binPath] : []
  const plan = []
  for (const [name, info] of Object.entries(rosterAgents || {})) {
    if (!name || typeof name !== 'string') {continue}
    const provider = (info && typeof info.provider === 'string' && info.provider) || defaultProvider || 'claude'
    plan.push({
      name,
      provider,
      command,
      args,
      env: { MCP_ROLE: isCaptainAgent(name) ? 'captain' : 'worker', MCP_FROM: name },
    })
  }
  return plan
}

const sameMcpEntry = (a, b) =>
  a.command === b.command
  && JSON.stringify(Array.isArray(a.args) ? a.args : []) === JSON.stringify(Array.isArray(b.args) ? b.args : [])
  && JSON.stringify(a.env && typeof a.env === 'object' ? a.env : {}) === JSON.stringify(b.env && typeof b.env === 'object' ? b.env : {})

function atomicWriteJson(path, value) {
  const tmp = `${path  }.tmp`
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)  }\n`)
  renameSync(tmp, path)
}

// ~/.claude.json mcpServers (user scope) — 1 file cho mọi claude agent.
// File chưa tồn tại (máy cài mới, bug CEO 13/11) → tạo minimal rồi merge tiếp;
// JSON hỏng → skip NHƯNG log loud (orca.log + stdout warn).
function applyClaudeMcp(userHome, plan, log) {
  const cfgPath = join(userHome, '.claude.json')
  let cfg
  try {
    cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
  } catch (e) {
    if (e && e.code === 'ENOENT') {
      cfg = { mcpServers: {} }
      log(`story-team-kit: mcp claude — ${cfgPath} chưa tồn tại → tạo mới`)
    } else {
      const msg = `story-team-kit: mcp claude skip — ${cfgPath} không đọc được: ${e && e.message}`
      log(msg)
      console.warn(msg)
      return
    }
  }
  if (!cfg.mcpServers || typeof cfg.mcpServers !== 'object') {cfg.mcpServers = {}}
  let dirty = false
  for (const e of plan) {
    if (e.provider !== 'claude') {continue}
    const next = { type: 'stdio', command: e.command, args: e.args || [], env: e.env }
    const cur = cfg.mcpServers[mcpServerKey(e.name)]
    if (cur && typeof cur === 'object' && sameMcpEntry(cur, next)) {
      log(`story-team-kit: mcp ${mcpServerKey(e.name)} (claude) up-to-date`)
      continue
    }
    cfg.mcpServers[mcpServerKey(e.name)] = next
    dirty = true
    log(`story-team-kit: mcp ${mcpServerKey(e.name)} (claude) ${cur ? 'update' : 'thêm'} → ${cfgPath}`)
  }
  if (dirty) {atomicWriteJson(cfgPath, cfg)}
}

// ~/.zcode/cli/setting.json → mcp.servers (format stdio cùng trường). File vắng
// → skip (config zcode phải do zcode tự tạo lần đầu — tự dựng file một phần
// có thể mất defaults CLI).
function applyZcodeMcp(userHome, plan, log) {
  const cfgPath = join(userHome, '.zcode', 'cli', 'setting.json')
  if (!existsSync(cfgPath)) {
    log(`story-team-kit: mcp zcode skip — ${cfgPath} chưa tồn tại (zcode chưa chạy lần đầu)`)
    return
  }
  let cfg
  try {
    cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
  } catch (e) {
    log(`story-team-kit: mcp zcode skip — ${cfgPath} không đọc được: ${e && e.message}`)
    return
  }
  if (!cfg.mcp || typeof cfg.mcp !== 'object') {cfg.mcp = {}}
  if (!cfg.mcp.servers || typeof cfg.mcp.servers !== 'object') {cfg.mcp.servers = {}}
  let dirty = false
  for (const e of plan) {
    if (e.provider !== 'zcode') {continue}
    const next = { type: 'stdio', command: e.command, args: e.args || [], env: e.env }
    const cur = cfg.mcp.servers[mcpServerKey(e.name)]
    if (cur && typeof cur === 'object' && sameMcpEntry(cur, next)) {
      log(`story-team-kit: mcp ${mcpServerKey(e.name)} (zcode) up-to-date`)
      continue
    }
    cfg.mcp.servers[mcpServerKey(e.name)] = next
    dirty = true
    log(`story-team-kit: mcp ${mcpServerKey(e.name)} (zcode) ${cur ? 'update' : 'thêm'} → ${cfgPath}`)
  }
  if (dirty) {atomicWriteJson(cfgPath, cfg)}
}

// Roster nguồn: mirror ~/.claude/chat/roster.json (registry publish) — thiếu
// teamChat.agents → fallback roster mặc định 7 agent claude (log rõ).
const DEFAULT_ROSTER_AGENTS = ['captain', 'smith', 'weaver', 'forge', 'mason', 'scout', 'warden']

export function setupTeamChatMcp(userHome, claudeHome, log = () => {}, rosterFile = join(chatDir, 'roster.json')) {
  // Belt-and-braces (sự cố 29/11): installKit đã chặn MCP khi root override
  // (`if (!root)`), nhưng một bản kit ĐÃ CÀI cũ (sidecar srcKitRoot trỏ bản
  // trước guard) nạp lại installer cũ qua kit-drift → applyClaudeMcp ghi entry
  // binPath <temp>/bin vào ~/.claude.json THẬT; macOS dọn temp là server chết
  // vĩnh viễn (7 entry team-chat* ENOENT hôm nay). Chặn ở đây nữa: user home
  // thật + claudeHome KHÔNG phải base thật → không ghi gì. Test harness an toàn
  // (cả hai home đều temp → điều kiện không khớp).
  if (userHome === homeDir() && claudeHome !== baseClaudeHome()) {
    log(`story-team-kit: mcp setup skip — claudeHome override (${claudeHome}) với user home thật → không ghi config thật (chống leak path temp)`)
    return
  }
  let agents = null
  let defaultProvider = 'claude'
  try {
    const roster = JSON.parse(readFileSync(rosterFile, 'utf8'))
    if (roster.teamChat && roster.teamChat.agents && typeof roster.teamChat.agents === 'object') {
      agents = roster.teamChat.agents
    }
    if (typeof roster.defaultProvider === 'string' && roster.defaultProvider) {defaultProvider = roster.defaultProvider}
  } catch { /* mirror chưa có → fallback */ }
  if (!agents) {
    log('story-team-kit: mcp roster.json thiếu teamChat.agents — fallback 7 agent mặc định (claude)')
    agents = Object.fromEntries(DEFAULT_ROSTER_AGENTS.map((n) => [n, {}]))
  }
  const plan = agentMcpPlan(agents, defaultProvider, claudeHome)
  const appliers = { claude: applyClaudeMcp, zcode: applyZcodeMcp }
  for (const e of plan) {
    if (!appliers[e.provider]) {log(`story-team-kit: mcp ${e.name} skip — provider '${e.provider}' chưa có config applier`)}
  }
  for (const apply of Object.values(appliers)) {apply(userHome, plan, log)}
}

// ── Seed seat `portal` (máy ảo): bảng workers luôn có 1 row seat_portal sau
// install/upgrade. pane cố tình KHÔNG thuộc namespace `term_` (UNDONE classifier
// chỉ xét pane term_* — bin/team-chat-mcp-server); room='general' chỉ là giá trị
// NOT NULL — room fence chỉ áp sender có env pane (bin/team-chat). 1 row dùng
// cho mọi room vì guard flip/ghost-cleanup chỉ đụng row name='captain'
// (team-db.mjs). Idempotent upsert — chạy lại không sinh row trùng, hired_at
// refresh, ended_at=NULL hồi sinh row đã end. DB path resolve như
// workers-reg.py db_path (defaultDbPath → claude-root.mjs). Contract portal:
// CHỈ gửi --role owner (chat_rooms.py) và room phải pre-create có worktree
// (ensureRoom) trước khi send — classifier UNACK/chip (mcp-server openItemsDb
// + bin/team-chat) bỏ qua sender 'portal' phòng drift sinh phantom item.
export function seedPortalSeat(dbPath = defaultDbPath()) {
  const db = initTeamDb(dbPath)
  try {
    db.prepare(`INSERT INTO workers (pane, name, room, provider, hired_at, meta)
      VALUES ('seat_portal', 'portal', 'general', 'claude', ?, '{"seat":"portal","machine":true}')
      ON CONFLICT(pane) DO UPDATE SET name='portal', ended_at=NULL, hired_at=excluded.hired_at`)
      .run(Date.now())
  } finally { db.close() }
}

/** (tk_3e9655ac47 Core Bots) Seat Brain trong room epic-brain — idempotent,
 *  bot_id stamp từ env ORCA_BOT_ID (mặc định 'default'). Fail không chặn install. */
export function seedBrainSeat(dbPath = defaultDbPath()) {
  const db = initTeamDb(dbPath)
  try {
    db.prepare(`INSERT INTO workers (pane, name, room, provider, worktree, hired_at, meta)
      SELECT 'brain-captain', 'captain', 'epic-brain', 'claude', '', ?, '{"seat":"brain","bot_id":"' || (currentSetting('orca.bot_id') || '') || '"}'
      WHERE NOT EXISTS (SELECT 1 FROM workers WHERE name='captain' AND room='epic-brain' AND ended_at IS NULL)`)
      .run(Date.now())
  } finally { db.close() }
}

export function installKit(orca, { root, kitRoot: kitRootOverride } = {}) {
  try {
    const kitRoot = kitRootOverride || KIT_ROOT
    const manifestPath = join(kitRoot, 'kit.json')
    if (!existsSync(manifestPath)) {return true} // không bundle kit — silent no-op (plugin chạy riêng vẫn OK)
    let manifest
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    } catch (err) {
      notifyKitBlocked(orca, `kit.json malformed: ${err.message}`)
      return false
    }
    // Pre-flight TRƯỚC marker early-return: validate mỗi activate, marker chỉ skip copy.
    const problems = validateKitManifest(manifest, kitRoot)
    if (problems.length) {
      notifyKitBlocked(orca, problems.join(' | '))
      return false
    }
    const claude = root || baseClaudeHome()
    const marker = join(claude, '.story-team-kit-version')
    // Marker `version[:kitHash]` — hash lệch (đổi kit mà không bump version) cũng
    // phải recopy, không skip. kitHash vắng (kit cũ) → so version như trước.
    const kitHash = typeof manifest.kitHash === 'string' ? manifest.kitHash.trim() : ''
    const expectedMarker = kitHash ? `${manifest.version}:${kitHash}` : String(manifest.version)
    // Dọn orphan retired — chạy MỌI activate (kể cả khi marker khớp, non-fatal).
    for (const name of RETIRED_SKILL_DIRS) {
      try {
        rmSync(join(claude, 'skills', name), { recursive: true, force: true })
      } catch { /* dọn được cái nào hay cái đó */ }
    }
    // Sidecar install-coverage (LOCAL-5 SF-1): story-doctor chạy từ vị trí CÀI
    // không có kit.json — ghi provides/srcKitRoot/kitHash VÔ ĐIỀU KIỆN TRƯỚC
    // early-return để refresh mỗi activate, kể cả marker khớp. Atomic tmp+rename.
    try {
      const binDir = join(claude, 'bin')
      mkdirSync(binDir, { recursive: true })
      const sidecar = {
        provides: (manifest.provides || [])
          .filter(e => e && typeof e === 'object' && e.type === 'bin' && typeof e.name === 'string')
          .map(e => e.name).sort(),
        srcKitRoot: resolve(kitRoot),
        kitHash,
      }
      const scPath = join(binDir, '.kit-provides.json')
      const scTmp = `${scPath  }.tmp`
      writeFileSync(scTmp, `${JSON.stringify(sidecar, null, 2)  }\n`)
      renameSync(scTmp, scPath)
    } catch { /* sidecar chỉ phục vụ story-doctor — không chặn install */ }
    // Multi-home kit skills (CEO multi-home): chạy MỖI activate trước early-return
    // — home bị xoá/tạo mới vẫn được refresh. root override (test harness temp
    // dir) → KHÔNG đụng home thật của user.
    if (!root) {
      const homes = installKitSkillsToAgentHomes(homeDir(), kitRoot, (m) => orca.log(m))
      if (homes.length) {orca.log(`story-team-kit: kit skills đa home → ${homes.length} agent home`)}
      // MCP team-chat per-provider (CEO 12/11) — merge roster-driven vào config
      // claude/zcode. Chạy MỖI activate (trước early-return) — roster đổi vẫn
      // cập nhật; root override (test harness) KHÔNG đụng config thật.
      try {
        setupTeamChatMcp(homeDir(), claude, (m) => orca.log(m))
      } catch (e) {
        orca.log(`story-team-kit: mcp setup skip — ${e && e.message}`)
      }
      // Seed seat `portal` — chạy MỖI activate cùng MCP setup; fail không chặn
      // install (DB chưa init ở boot đầu → plugin/team-db init sau sẽ tạo).
      try {
        seedPortalSeat()
        orca.log('story-team-kit: seat portal seeded')
      } catch (e) {
        orca.log(`story-team-kit: seed seat portal skip — ${e && e.message}`)
      }
      try {
        seedBrainSeat()
        orca.log('story-team-kit: seat brain seeded')
      } catch (e) {
        orca.log(`story-team-kit: seed seat brain skip — ${e && e.message}`)
      }
    }
    // Shared bash helper (resolve-orca-bin.sh) → ~/.claude/lib: kit bins source it từ
    // ../lib. Copy MỌI activate (trước early-return) để máy cũ/mới đều có; non-fatal.
    // Shared bash helper for kit bins (cross-platform orca resolver); always refreshed.
    try {
      const helperSrc = join(kitRoot, '..', 'lib', 'resolve-orca-bin.sh')
      if (existsSync(helperSrc)) {
        const libDir = join(claude, 'lib')
        mkdirSync(libDir, { recursive: true })
        cpSync(helperSrc, join(libDir, 'resolve-orca-bin.sh'))
      }
      // HOI-56: plan-gate.mjs sống trong kit/lib (bảng extension + decision fn
      // hook plan-gate-db-hook import qua ../lib khi đã install) — copy mỗi
      // activate, non-fatal như helper trên.
      const pgSrc = join(kitRoot, 'lib', 'plan-gate.mjs')
      if (existsSync(pgSrc)) {
        const libDir = join(claude, 'lib')
        mkdirSync(libDir, { recursive: true })
        cpSync(pgSrc, join(libDir, 'plan-gate.mjs'))
      }
    } catch { /* helper thiếu → bins tự fallback ORCA_BIN=orca */ }
    // Windows .cmd shims: batch wrappers cho bash bin scripts — chạy MỌI activate
    // (trước early-return) để máy cũ cài thiếu wrapper cũng được vá không cần
    // bump kit version. Script tự dò bash qua %ProgramFiles% lúc gọi (runtime),
    // không hardcode path lúc build. Idempotent — overwrite an toàn.
    if (process.platform === 'win32') {
      const winBinDir = join(claude, 'bin')
      if (existsSync(winBinDir)) {
        for (const wEnt of readdirSync(winBinDir, { withFileTypes: true })) {
          if (!wEnt.isFile() || extname(wEnt.name)) {continue}
          try {
            const fp = join(winBinDir, wEnt.name)
            const shebang = readFileSync(fp, 'utf8').split('\n', 1)[0] || ''
            if (!/^#!\s*\S*?(?:env\s+)?(bash|sh)\b/.test(shebang)) {continue}
            const wrapper = `${[
              '@echo off',
              'set "BASH="',
              'if exist "%ProgramFiles%\\Git\\bin\\bash.exe" set "BASH=%ProgramFiles%\\Git\\bin\\bash.exe"',
              'if "%BASH%"=="" set "BASH=bash"',
              `"%BASH%" "%~dp0${wEnt.name}" %*`,
            ].join('\r\n')  }\r\n`
            writeFileSync(`${fp  }.cmd`, wrapper)
          } catch { /* non-fatal per shim */ }
        }
      }
    }
    if (existsSync(marker) && readFileSync(marker, 'utf8').trim() === expectedMarker && installedKitIntact(claude, kitRoot)) {return true}
    for (const name of ['skills', 'agents', 'bin']) {
      const src = join(kitRoot, name)
      if (!existsSync(src)) {continue}
      const dst = join(claude, name)
      mkdirSync(dst, { recursive: true })
      for (const ent of readdirSync(src, { withFileTypes: true })) {
        const from = join(src, ent.name), to = join(dst, ent.name)
        rmSync(to, { recursive: true, force: true })
        cpSync(from, to, { recursive: true })
        if (name === 'bin') {
          try { chmodSync(to, 0o755) } catch { /* non-fatal */ }
          // Windows .cmd shim: generate đồng thời với copy để first-install
          // cũng có wrapper ngay (không chờ activate kế).
          if (process.platform === 'win32' && ent.isFile() && !extname(ent.name)) {
            try {
              const shebang = readFileSync(to, 'utf8').split('\n', 1)[0] || ''
              if (/^#!\s*\S*?(?:env\s+)?(bash|sh)\b/.test(shebang)) {
                const wrapper = `${[
                  '@echo off',
                  'set "BASH="',
                  'if exist "%ProgramFiles%\\Git\\bin\\bash.exe" set "BASH=%ProgramFiles%\\Git\\bin\\bash.exe"',
                  'if "%BASH%"=="" set "BASH=bash"',
                  `"%BASH%" "%~dp0${ent.name}" %*`,
                ].join('\r\n')  }\r\n`
                writeFileSync(`${to  }.cmd`, wrapper)
              }
            } catch { /* non-fatal per shim */ }
          }
        }
      }
    }
    mkdirSync(claude, { recursive: true })
    writeFileSync(marker, expectedMarker)
    // Hooks auto-install (SF-2 + GH-87 SF-1): merge 3 wrapper entries + guard
    // manifests vào settings.json trong Node (KHÔNG spawn bash bin từ worker —
    // runProcess seam risk trên Windows). CÙNG semantics với bin — negative
    // harness cross-check 2 đường deep-equal. Fail không chặn install: bin đã
    // copy, hook wrapper tự nuốt missing-bin.
    const merged = mergeStoryHooks(claude, kitRoot)
    if (merged.ok) {orca.log(`story-team-kit v${manifest.version}: hooks ${merged.changed ? 'merged' : 'up-to-date'}`)}
    else {orca.log(`story-team-kit v${manifest.version}: hooks merge skip — ${merged.error}`)}
    // Verify gates config (FI-380 review plan): seed mặc định lần đầu —
    // evidence/realMode/checklist ON, smoke OFF (cần infra). Panel toggle
    // đè qua op verify-config; bins fail-open dùng default nếu file lỗi.
    const vcfgPath = join(claude, 'story-kit.json')
    if (!existsSync(vcfgPath)) {
      writeFileSync(vcfgPath, `${JSON.stringify({ verify: {
        evidenceGate: true, realModeRule: true, reviewerChecklist: true, runtimeSmoke: false, tddMode: true } }, null, 2)  }\n`)
      orca.log('story-team-kit: verify config seeded (story-kit.json)')
    }
    orca.log(`story-team-kit self-installed: v${manifest.version}`)
    return true
  } catch (err) {
    // lỗi bất ngờ (đĩa/permission) — cũng fail-loud, KHÔNG throw trong activate
    notifyKitBlocked(orca, `self-install failed: ${err.message}`)
    return false
  }
}

// ── Crash diagnostics (CEO ruling 1/11: 'thêm log') — mọi lỗi chết worker phải
// để lại stack trong log app trước khi supervisor thấy 'Stopped after an error'.
process.on('uncaughtException', (e) => {
  try { console.error('[wakii.team-chat] UNCAUGHT:', e && e.stack || e) } catch {}
})
process.on('unhandledRejection', (e) => {
  try { console.error('[wakii.team-chat] UNHANDLED:', (e && e.stack) || e) } catch {}
})

