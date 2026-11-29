import { pathToFileURL } from 'node:url'

// Commit guard (A1): chặn staged file rơi vào vùng runtime chat — .claude/chat/** và
// *.team-chat.db là state sống của room/worker, git auto-stage bắt nhầm là mất dữ liệu
// (memory: git auto-stage grabs .claude/chat). .git/info/exclude chỉ chặn untracked;
// guard này chặn cả file đã tracked bị stage nhầm. Fail-loud với hướng dẫn unstage.

/** Path khớp vùng cấm: .claude/chat/** hoặc *.team-chat.db (bất kỳ depth). */
export function isForbiddenChatScope(path) {
  const normalized = path.replaceAll('\\', '/')
  if (/(^|\/)\.claude\/chat(\/|$)/.test(normalized)) {
    return true
  }
  return /(^|\/)[^/]*\.team-chat\.db$/.test(normalized)
}

export function forbiddenStagedPaths(stagedPaths) {
  return stagedPaths.filter((path) => isForbiddenChatScope(path))
}

function main() {
  const staged = process.argv.slice(2)
  const forbidden = forbiddenStagedPaths(staged)
  if (forbidden.length === 0) {
    return
  }
  console.error(
    [
      'pre-commit: staged file rơi vào vùng runtime chat — KHÔNG commit:',
      ...forbidden.map((path) => `  ${path}`),
      '',
      'Đây là state sống của room/worker (.claude/chat/**, *.team-chat.db),',
      'không phải artifact repo. Unstage trước khi commit:',
      `  git restore --staged ${forbidden.join(' ')}`,
      '',
      'Nếu bạn thật sự cần commit path này (hiếm), dùng --no-verify là bị cấm —',
      'hỏi captain mở ticket riêng.'
    ].join('\n')
  )
  process.exit(1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
