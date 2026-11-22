// shell-hygiene — shell nền tự dọn (HOI-47): pure audit phân loại background process
// (watcher / caffeinate / loop) + đề xuất kill cái không có cap.
//
// Nguồn vấn đề: watcher/caffeinate/loop để lại treo (CEO bắt 13 shells treo 12/11).
//
// Đầu vào: processes = [{ pid, command, startedAt? }] — snapshot pgrep/ps đã parse.
//
// Phân loại (thứ tự check):
//   caffeinate — command có `caffeinate`; có cap nếu `-t <giây>` (timer tự hết).
//   watcher    — command có `timeout <n>` hoặc `--timeout=<n>` → đã cap.
//   loop       — command có `while`/`until` + `sleep`; cap nếu bọc timeout.
//   unknown    — không nhận diện được → KHÔNG đề xuất kill (an toàn trước).
//
// Trả [{ pid, command, kind, capped, action, reason }] — action 'keep' | 'kill';
// kill CHỈ là đề xuất — caller tự kill sau khi human/confirm, lib không đụng process thật.
export function auditShells(processes) {
  const list = Array.isArray(processes) ? processes : []
  return list.map((proc) => {
    if (!proc || typeof proc.command !== 'string') {
      return { pid: proc?.pid ?? null, command: '', kind: 'unknown', capped: false, action: 'keep', reason: 'khong-co-command' }
    }
    const cmd = proc.command
    const capped = /(?:^|\s)timeout\s+\d+/.test(cmd) || /--timeout=\d+/.test(cmd)
    if (/\bcaffeinate\b/.test(cmd)) {
      const timerCapped = /(?:^|\s)-[a-zA-Z]*t\s+\d+/.test(cmd)
      return timerCapped
        ? { pid: proc.pid, command: cmd, kind: 'caffeinate', capped: true, action: 'keep', reason: 'caffeinate -t tu het' }
        : { pid: proc.pid, command: cmd, kind: 'caffeinate', capped: false, action: capped ? 'keep' : 'kill', reason: capped ? 'boc timeout' : 'caffeinate khong han' }
    }
    if (capped) {
      return { pid: proc.pid, command: cmd, kind: 'watcher', capped: true, action: 'keep', reason: 'co timeout cap' }
    }
    if (/(\bwhile\b|\buntil\b)[^;]*;\s*do/.test(cmd) && /\bsleep\s/.test(cmd)) {
      return { pid: proc.pid, command: cmd, kind: 'loop', capped: false, action: 'kill', reason: 'loop khong cap' }
    }
    return { pid: proc.pid, command: cmd, kind: 'unknown', capped: false, action: 'keep', reason: 'khong nhan dien' }
  })
}
