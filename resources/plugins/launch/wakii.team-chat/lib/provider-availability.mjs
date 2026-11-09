// Check CLI provider cài trên máy (CEO 9/11): dropdown panel đánh dấu [chưa cài].
// `command -v` là shell builtin → chạy qua sh (win32: where). Mỗi CLI 1 probe,
// lỗi/ENOENT/timeout → false (chưa cài).
import { execFile } from 'node:child_process'

export function probeCliInstalled(cli) {
  return new Promise((resolve) => {
    const win = process.platform === 'win32'
    const bin = win ? 'where' : '/bin/sh'
    const args = win ? [cli] : ['-c', 'command -v "$1"', 'sh', cli]
    execFile(bin, args, { timeout: 5000 }, (err) => resolve(!err))
  })
}

// {<provider>: <cli>} → {<provider>: bool}
export async function checkProviderAvailability(clis) {
  const entries = await Promise.all(
    Object.entries(clis).map(async ([name, cli]) => [name, await probeCliInstalled(cli)]),
  )
  return Object.fromEntries(entries)
}
