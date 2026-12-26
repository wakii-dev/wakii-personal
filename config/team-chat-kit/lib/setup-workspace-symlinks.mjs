// setup-workspace-symlinks.mjs — Create .kiro/agents + .kiro/steering symlinks
// for a workspace on any platform. Call after workspace init.
// Tạo symlink .kiro/agents + .kiro/steering cho workspace trên mọi nền tảng.
// On Windows: tries real symlink (requires Developer Mode), falls back to junction.
// Windows: thử symlink thật (cần Developer Mode), lỗi thì dùng junction.
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

// Pairs: [ link path relative to worktree, target relative to link parent ]
const WORKSPACE_SYMLINKS = [
  { from: join('.kiro', 'agents'),   to: join('..', '.ai', 'agents') },
  { from: join('.kiro', 'steering'), to: join('..', '.ai', 'steering') },
]

function lstatSafe(p) {
  try { return lstatSync(p) } catch { return null }
}

function isTextSymlink(p, expected) {
  // Git stores symlinks as text files on Windows (core.symlinks=false)
  const st = lstatSafe(p)
  if (!st || !st.isFile()) {return false}
  try {
    return readFileSync(p, 'utf8').trim().replace(/\\/g, '/') === expected.replace(/\\/g, '/')
  } catch { return false }
}

export function setupWorkspaceSymlinks(worktreePath, { log = () => {} } = {}) {
  const results = []
  for (const { from, to } of WORKSPACE_SYMLINKS) {
    const linkPath = join(worktreePath, from)
    const targetAbs = resolve(dirname(linkPath), to)

    if (!existsSync(targetAbs)) {
      results.push({ link: from, status: 'target_missing', target: targetAbs })
      log(`symlink skip: target missing — ${targetAbs}`)
      continue
    }

    const st = lstatSafe(linkPath)
    if (st) {
      if (st.isSymbolicLink()) {
        results.push({ link: from, status: 'already_symlink' }); continue
      }
      // Git text-file symlink on Windows — replace with real one
      if (!isTextSymlink(linkPath, to)) {
        results.push({ link: from, status: 'exists_different' })
        log(`symlink skip: exists but not a text-symlink placeholder — ${linkPath}`)
        continue
      }
      try { rmSync(linkPath, { force: true }) } catch (e) {
        results.push({ link: from, status: 'error', error: `rm: ${e.message}` }); continue
      }
    } else {
      mkdirSync(dirname(linkPath), { recursive: true })
    }

    // Try real symlink first; fall back to junction on Windows
    for (const type of ['dir', 'junction']) {
      try {
        symlinkSync(to, linkPath, type)
        results.push({ link: from, status: 'created', type })
        log(`symlink created (${type}): ${linkPath} → ${to}`)
        break
      } catch (e) {
        if (type === 'junction') {
          results.push({ link: from, status: 'error', error: e.message })
          log(`symlink failed: ${linkPath} — ${e.message}`)
        }
      }
    }
  }
  return results
}
