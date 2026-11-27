// task_5a37ab65eea8 — alive-check wake đọc ROW STALE: gốc instance-leak là
// orcaCliEnv chỉ derive ORCA_USER_DATA_PATH KHI THIẾU. Worker kế thừa
// ORCA_USER_DATA_PATH prod rác + ORCA_APP_DATA dev → CLI (resolve daemon theo
// ORCA_USER_DATA_PATH — src/cli/runtime/launch-user-data-path.ts) nối nhầm
// daemon prod trong khi DB đọc dev → alive-check so khớp chéo instance.
// Hợp đồng: ORCA_APP_DATA (marker instance plugin được inject tường minh,
// plugin-worker-env.ts) phải THẮNG — pin cả hai var cùng một instance.
import { afterEach, describe, expect, it } from 'vitest'
import { orcaCliEnv } from './orca-cli-bin.mjs'

const DEV = '/tmp/dev-user-data'
const PROD = '/tmp/prod-user-data'
const saved = { ...process.env }
afterEach(() => { process.env = { ...saved } })

describe('orcaCliEnv instance pin', () => {
  it('ORCA_APP_DATA dev đè ORCA_USER_DATA_PATH prod kế thừa (không để lệch instance)', () => {
    const env = orcaCliEnv({ ORCA_APP_DATA: DEV, ORCA_USER_DATA_PATH: PROD })
    expect(env.ORCA_USER_DATA_PATH).toBe(DEV)
    expect(env.ORCA_APP_DATA).toBe(DEV)
  })

  it('chỉ ORCA_USER_DATA_PATH (pane shell) → giữ nguyên', () => {
    const env = orcaCliEnv({ ORCA_USER_DATA_PATH: PROD })
    expect(env.ORCA_USER_DATA_PATH).toBe(PROD)
    expect(env.ORCA_APP_DATA).toBeUndefined()
  })

  it('chỉ ORCA_APP_DATA (plugin worker) → derive USER_DATA_PATH cùng instance', () => {
    const env = orcaCliEnv({ ORCA_APP_DATA: DEV })
    expect(env.ORCA_USER_DATA_PATH).toBe(DEV)
  })

  it('không có var nào (prod) → không đụng', () => {
    const env = orcaCliEnv({})
    expect(env.ORCA_USER_DATA_PATH).toBeUndefined()
    expect(env.ORCA_APP_DATA).toBeUndefined()
  })
})
