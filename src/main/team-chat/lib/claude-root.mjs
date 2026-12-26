// Root resolver claude-home (card IMPACT room #dev-cli-test — kiến trúc b):
// root = WAKII_CLAUDE_HOME → room-bind <repo>/.claude → ~/.claude. Overlay
// project>home: path thiếu ở project rớt home — derive từng path, KHÔNG
// copy-on-first-use (phase 2 cài agents/hooks vào <repo>/.claude riêng).
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// Windows GUI processes have USERPROFILE but often no HOME (the app scrubs
// worker env to an allowlist that may carry only one of the two) — always
// resolve the user root through this instead of process.env.HOME directly.
export function homeDir() {
  return process.env.HOME || process.env.USERPROFILE || ''
}

// Registry room→worktree + chat data ở base home (env override hoặc ~/.claude),
// KHÔNG room-bind chính nó — tránh vòng root↔rooms registry (DB) và tách bus với
// bin CLI chưa qua resolver (TEAM_* override riêng).
export function baseClaudeHome(env = process.env.WAKII_CLAUDE_HOME, home = homeDir()) {
  return env || join(home, '.claude')
}

export const chatDir = join(baseClaudeHome(), 'chat')

// Pure helper nhận root/rooms — mặc định đọc worktree room từ team-chat.db
// (DB-only CEO 10/11 — đọc bảng rooms). DB hỏng → home (best-effort như cũ).
export function resolveClaudeRoot(opts = {}) {
  const { env = process.env.WAKII_CLAUDE_HOME, home = homeDir(), rooms } = opts
  if (env) {
    return env
  }
  let reg = rooms
  if (!reg) {
    try {
      // DB path qua ORCA_APP_DATA env (KHÔNG env claude-root — 2 domain override khác nhau)
      const db = new DatabaseSync(resolveDbPath(), { readOnly: true })
      const rows = db
        .prepare("SELECT worktree FROM rooms WHERE worktree IS NOT NULL AND worktree <> ''")
        .all()
      db.close()
      reg = rows.map((r) => ({ worktree: r.worktree }))
    } catch {
      reg = null
    }
  }
  if (reg && typeof reg === 'object') {
    const wts = [
      ...new Set(
        (Array.isArray(reg) ? reg : Object.values(reg))
          .map((e) => (e && typeof e.worktree === 'string' ? e.worktree : ''))
          .filter((w) => w && existsSync(join(w, '.claude')))
      )
    ]
    // Singleton không có ngữ cảnh room — nhiều room worktree-bound là mơ hồ → home
    if (wts.length === 1) {
      return join(wts[0], '.claude')
    }
  }
  return join(home, '.claude')
}

// Singleton mặc định — resolve 1 lần/process (rooms registry không đổi giữa chừng).
let cachedRoot = ''
export function claudeRoot() {
  return cachedRoot || (cachedRoot = resolveClaudeRoot())
}

// DB sống trong APP DATA của Wakii (CEO ruling 10/11), KHÔNG ~/.claude/chat —
// không fallback chatDir. ORCA_APP_DATA override (app/daemon set khi spawn bins).
// Sống ở đây (path domain) để claude-root đọc rooms từ DB mà không cycle team-db.
export function resolveDbPath(
  env = process.env.ORCA_APP_DATA,
  platform = process.platform,
  home = homeDir()
) {
  if (env) {
    return join(env, 'team-chat', 'team-chat.db')
  }
  if (platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'orca', 'team-chat', 'team-chat.db')
  }
  if (platform === 'win32') {
    return join(
      process.env.APPDATA || join(home, 'AppData', 'Roaming'),
      'orca',
      'team-chat',
      'team-chat.db'
    )
  }
  return join(
    process.env.XDG_CONFIG_HOME || join(home, '.config'),
    'orca',
    'team-chat',
    'team-chat.db'
  )
}

export function defaultDbPath() {
  return resolveDbPath()
}

// Overlay project>home cho 1 path tương đối với .claude: có ở root → root,
// thiếu → rớt home (root === home thì dùng luôn, không check).
export function resolveClaudePath(rel, root = claudeRoot()) {
  const homeClaude = join(homeDir(), '.claude')
  const p = join(root, rel)
  return root === homeClaude || existsSync(p) ? p : join(homeClaude, rel)
}
