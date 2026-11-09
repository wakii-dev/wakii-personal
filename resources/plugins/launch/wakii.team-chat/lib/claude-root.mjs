// Root resolver claude-home (card IMPACT room #dev-cli-test — kiến trúc b):
// root = WAKII_CLAUDE_HOME → room-bind <repo>/.claude → ~/.claude. Overlay
// project>home: path thiếu ở project rớt home — derive từng path, KHÔNG
// copy-on-first-use (phase 2 cài agents/hooks vào <repo>/.claude riêng).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Windows GUI processes have USERPROFILE but often no HOME (the app scrubs
// worker env to an allowlist that may carry only one of the two) — always
// resolve the user root through this instead of process.env.HOME directly.
export function homeDir() {
  return process.env.HOME || process.env.USERPROFILE || ''
}

// Registry room→worktree + chat data ở base home (env override hoặc ~/.claude),
// KHÔNG room-bind chính nó — tránh vòng root↔rooms.json và tách bus với bin CLI
// chưa qua resolver (TEAM_* override riêng).
export function baseClaudeHome(env = process.env.WAKII_CLAUDE_HOME, home = homeDir()) {
  return env || join(home, '.claude')
}

export const chatDir = join(baseClaudeHome(), 'chat')

// Pure helper nhận root/rooms — đọc rooms.json từ base khi caller không truyền.
export function resolveClaudeRoot(opts = {}) {
  const { env = process.env.WAKII_CLAUDE_HOME, home = homeDir(), rooms } = opts
  if (env) return env
  let reg = rooms
  if (!reg) {
    try { reg = JSON.parse(readFileSync(join(baseClaudeHome(env, home), 'chat', 'rooms.json'), 'utf8')) } catch { reg = null }
  }
  if (reg && typeof reg === 'object') {
    const wts = [...new Set(Object.values(reg)
      .map((e) => (e && typeof e.worktree === 'string') ? e.worktree : '')
      .filter((w) => w && existsSync(join(w, '.claude'))))]
    // Singleton không có ngữ cảnh room — nhiều room worktree-bound là mơ hồ → home
    if (wts.length === 1) return join(wts[0], '.claude')
  }
  return join(home, '.claude')
}

// Singleton mặc định — resolve 1 lần/process (rooms.json không đổi giữa chừng).
let cachedRoot = ''
export function claudeRoot() { return cachedRoot || (cachedRoot = resolveClaudeRoot()) }

// Overlay project>home cho 1 path tương đối với .claude: có ở root → root,
// thiếu → rớt home (root === home thì dùng luôn, không check).
export function resolveClaudePath(rel, root = claudeRoot()) {
  const homeClaude = join(homeDir(), '.claude')
  const p = join(root, rel)
  return root === homeClaude || existsSync(p) ? p : join(homeClaude, rel)
}
