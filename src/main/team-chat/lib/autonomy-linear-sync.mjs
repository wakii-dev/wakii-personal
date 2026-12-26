// HOI-46 B3 — Linear sync ngược: ticket đổi done (CEO merge → pollPrStates
// chuyển done) → set issue nguồn sang Done + comment 1 dòng mốc. Lib pure:
// runner inject được (mock vitest, KHÔNG gọi CLI thật trong test). Fire-and-
// forget phía caller (monitorPrs) — lỗi log, KHÔNG giết tick.
import { execFile } from 'node:child_process'
import { orcaCliEnv } from './orca-cli-bin.mjs'

// 1 dòng mốc vào issue nguồn: identifier + timestamp ISO.
export function buildDoneSyncText(ticket, { ts } = {}) {
  const id = (ticket && ticket.identifier) || '(không rõ)'
  return `✅ Autonomy: ticket ${id} DONE — ${new Date(ts || Date.now()).toISOString()}`
}

function defaultRunStatusSet(id, state) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'status', 'set', id, state],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear status set fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        resolve(stdout)
      }
    )
  })
}

function defaultRunComment(id, text) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.ORCA_BIN || 'orca',
      ['linear', 'comment', 'add', id, text],
      { encoding: 'utf8', timeout: 20_000, env: orcaCliEnv() },
      (e, stdout) => {
        if (e) {
          return reject(
            new Error(
              `orca linear comment add fail: ${
                String(stderr || '')
                  .trim()
                  .split('\n')
                  .findLast(Boolean) || e.message
              }`
            )
          )
        }
        resolve(stdout)
      }
    )
  })
}

// syncTicketDone(ticket): status set <identifier> Done rồi comment mốc.
// Thiếu identifier → throw (fail-loud, caller log). Status fail → comment
// KHÔNG chạy (throw sớm) — tick kế không retry (done chỉ qua 1 lần).
export function createLinearDoneSync({
  runStatusSet = defaultRunStatusSet,
  runComment = defaultRunComment,
  doneState = 'Done'
} = {}) {
  return async function syncTicketDone(ticket) {
    const id = ticket && ticket.identifier
    if (!id) {
      throw new Error('linear done sync: ticket thiếu identifier')
    }
    await runStatusSet(id, doneState)
    await runComment(id, buildDoneSyncText(ticket))
  }
}
