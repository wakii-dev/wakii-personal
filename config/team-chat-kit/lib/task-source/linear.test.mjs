// Env-injection test (spec 2026-11-14-linear-adapter-env-injection): mọi seam
// spawn `orca linear *` phải nhận options.env từ orcaCliEnv() — host dev plugin
// chỉ có ORCA_APP_DATA → orcaCliEnv derive ORCA_USER_DATA_PATH đúng instance,
// CLI không đọc nhầm data dir PROD (credential decrypt fail 14/11). Mock
// execFile, capture options.env — KHÔNG spawn thật.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const execFileCalls = []
vi.mock('node:child_process', () => ({
  execFile: (bin, args, options, cb) => {
    execFileCalls.push({ bin, args, options })
    // mô phỏng callback成功 shape {ok, result} cho list/project-list/team-states
    const stdout = args[0] === 'comment' ? 'ok' : JSON.stringify({ ok: true, result: args[0] === 'list' ? { issues: [] } : args[0] === 'team' ? { states: [] } : { projects: [] } })
    if (typeof options === 'function') options = cb, cb = options
    queueMicrotask(() => cb(null, stdout, ''))
  },
}))

async function loadModule() {
  execFileCalls.length = 0
  return import('./linear.mjs?env-test')
}

describe('linear adapter env injection', () => {
  let mod
  beforeEach(() => {
    process.env.ORCA_APP_DATA = '/tmp/fake-instance-data'
    delete process.env.ORCA_USER_DATA_PATH
  })
  afterEach(() => {
    delete process.env.ORCA_APP_DATA
    delete process.env.ORCA_USER_DATA_PATH
  })

  it('fetchIssues spawn nhận env đúng instance (ORCA_USER_DATA_PATH derive từ ORCA_APP_DATA)', async () => {
    mod = await loadModule()
    const src = mod.createLinearSource()
    await src.fetchIssues({ projectId: 'p1', stateIds: [], updatedSince: null })
    expect(execFileCalls).toHaveLength(1)
    const env = execFileCalls[0].options.env
    expect(env.ORCA_USER_DATA_PATH).toBe('/tmp/fake-instance-data')
    expect(env.ORCA_APP_DATA).toBe('/tmp/fake-instance-data')
  })

  it('comment spawn nhận env đúng instance', async () => {
    mod = await loadModule()
    const src = mod.createLinearSource()
    await src.comment('issue-1', 'xin chào')
    expect(execFileCalls).toHaveLength(1)
    expect(execFileCalls[0].options.env.ORCA_USER_DATA_PATH).toBe('/tmp/fake-instance-data')
  })

  it('listProjects spawn nhận env đúng instance', async () => {
    mod = await loadModule()
    const src = mod.createLinearSource()
    await src.listProjects()
    expect(execFileCalls).toHaveLength(1)
    expect(execFileCalls[0].options.env.ORCA_USER_DATA_PATH).toBe('/tmp/fake-instance-data')
  })

  it('listStates spawn nhận env đúng instance', async () => {
    mod = await loadModule()
    const src = mod.createLinearSource()
    await src.listStates('ENG')
    expect(execFileCalls).toHaveLength(1)
    expect(execFileCalls[0].options.env.ORCA_USER_DATA_PATH).toBe('/tmp/fake-instance-data')
  })
})
