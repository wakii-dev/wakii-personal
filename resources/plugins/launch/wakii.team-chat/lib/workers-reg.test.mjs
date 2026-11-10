// Regression task task_4386dd156236 — REG .workers.json wipe nhầm:
// entry sống qua prune · entry chết (2 tick + đủ tuổi) bị dọn · race 2 writer không mất hàng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createSupervisor } from './supervisor.mjs'
import { upsertWorkerFull, loadWorkersDb, withTeamDbVal } from './team-db.mjs'

const run = promisify(execFile)
const here = dirname(fileURLToPath(import.meta.url))
const helper = join(here, '..', 'kit', 'lib', 'workers-reg.py')

let dir, fakeOrca, regPath, appData
const regRead = () => JSON.parse(readFileSync(regPath, 'utf8'))

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'workers-reg-'))
  fakeOrca = join(dir, 'orca')
  regPath = join(dir, 'claude', 'chat', '.workers.json')
  appData = join(dir, 'appdata')
  mkdirSync(dirname(regPath), { recursive: true })
  mkdirSync(appData, { recursive: true })
  writeFileSync(regPath, '{}')
  writeFileSync(fakeOrca, `#!/bin/bash
case "$1 $2" in
  "terminal list") echo '{"result":{"terminals":[{"handle":"term_alive","lastOutputAt":${Date.now()}}]}}' ;;
  *) echo '{"result":{}}' ;;
esac
`)
  chmodSync(fakeOrca, 0o755)
  process.env.HOME = dir
  process.env.ORCA_BIN = fakeOrca
  process.env.ORCA_APP_DATA = appData
  process.env.TEAM_WORKERS_REG = regPath
  // resolveClaudePath cần lib/workers-reg.py dưới claude root của HOME fixture
  mkdirSync(join(dir, '.claude', 'lib'), { recursive: true })
  cpSync(helper, join(dir, '.claude', 'lib', 'workers-reg.py'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
  delete process.env.ORCA_BIN
  delete process.env.ORCA_APP_DATA
  delete process.env.TEAM_WORKERS_REG
})

const seed = (pane, at, name = 'w') => {
  withTeamDbVal((db) => upsertWorkerFull(db, pane, { name, room: 'dev-cli-test', worktree: '/w', task: '', run: '', dispatch: '', provider: '', at }))
}

describe('workers-reg.py — put/pop/pop-match', () => {
  it('put ghi entry đủ field + at ms; pop xoá đúng pane', async () => {
    await run('python3', [helper, 'put', 'term_a', 'name=forge', 'room=dev-cli-test', 'worktree=/wt'])
    const reg = regRead()
    expect(reg.term_a.name).toBe('forge')
    expect(Number.isInteger(reg.term_a.at)).toBe(true)
    const { stdout } = await run('python3', [helper, 'pop', 'term_a'])
    expect(stdout.trim()).toBe('term_a')
    expect(regRead().term_a).toBeUndefined()
    const out2 = await run('python3', [helper, 'pop', 'term_a']).catch((e) => e)
    expect(out2.stdout.trim()).toBe('') // pop pane không có → không output, không lỗi
  })

  it('pop-match name=captain room=general — entry thiếu room tính là general', async () => {
    writeFileSync(regPath, JSON.stringify({
      term_c1: { name: 'captain', room: 'general', at: 1 },
      term_c2: { name: 'captain', at: 1 },
      term_c3: { name: 'captain', room: 'other', at: 1 },
      term_w: { name: 'worker', room: 'general', at: 1 },
    }))
    const { stdout } = await run('python3', [helper, 'pop-match', 'name=captain', 'room=general'])
    expect(stdout.split('\n').filter(Boolean).sort()).toEqual(['term_c1', 'term_c2'])
    expect(regRead().term_c3).toBeDefined()
    expect(regRead().term_w).toBeDefined()
  })
})

describe('race 2 writer — flock, không mất hàng', () => {
  it('10 put + 4 pop đồng thời → mọi pane đúng trạng thái, file JSON hợp lệ', async () => {
    writeFileSync(regPath, JSON.stringify(Object.fromEntries(
      ['term_x1', 'term_x2', 'term_x3', 'term_x4'].map((p) => [p, { name: 'old', room: 'r', at: 1 }]))))
    const ops = []
    for (let i = 0; i < 10; i++) ops.push(run('python3', [helper, 'put', 'term_n' + i, 'name=w' + i, 'room=r']))
    for (const p of ['term_x1', 'term_x2', 'term_x3', 'term_x4']) ops.push(run('python3', [helper, 'pop', p]))
    await Promise.all(ops)
    const reg = regRead()
    for (let i = 0; i < 10; i++) expect(reg['term_n' + i]?.name).toBe('w' + i) // không mất hàng
    for (const p of ['term_x1', 'term_x2', 'term_x3', 'term_x4']) expect(reg[p]).toBeUndefined()
    expect(existsSync(regPath + '.tmp')).toBe(false) // write atomic — không rác tmp
  })
})

describe('supervisor watchWorkers — prune chỉ khi pane chết thật', () => {
  const notices = []
  const fresh = () => {
    notices.length = 0
    return createSupervisor({ log: () => {} }, { appendLine: async (m) => { notices.push(m) } })
  }
  const tick = (sup) => sup.watchWorkers()
  const dbPane = (pane) => withTeamDbVal((db) => loadWorkersDb(db))[pane]
  // Seed JSON như bash reg_put đã ghi — prune phải đi qua helper (flock) xoá đúng pane
  const seedJson = (pane, at) => {
    const reg = regRead()
    reg[pane] = { name: 'w', room: 'dev-cli-test', worktree: '/w', at }
    writeFileSync(regPath, JSON.stringify(reg))
  }

  it('entry sống qua prune — 2 tick vẫn còn (JSON + DB)', async () => {
    seed('term_alive', Date.now())
    seedJson('term_alive', Date.now())
    const sup = fresh()
    await tick(sup); await tick(sup)
    expect(dbPane('term_alive').name).toBe('w')
    expect(regRead().term_alive).toBeDefined()
    expect(notices).toEqual([])
  })

  it('entry mới (tuổi <2 phút) vắng 2 tick — GIỮ, không wipe nhầm (root cause 10/11)', async () => {
    seed('term_young', Date.now()) // vừa reg_put, pane chưa kịp hiện trong terminal list
    seedJson('term_young', Date.now())
    const sup = fresh()
    await tick(sup); await tick(sup)
    expect(dbPane('term_young')).toBeDefined()
    expect(regRead().term_young).toBeDefined()
  })

  it('entry chết (2 tick + tuổi ≥2 phút) bị dọn cả JSON + DB', async () => {
    const old = Date.now() - 3 * 60 * 1000
    seed('term_dead', old)
    seedJson('term_dead', old)
    const sup = fresh()
    await tick(sup) // tick 1: miss=1 — còn giữ
    expect(dbPane('term_dead')).toBeDefined()
    expect(regRead().term_dead).toBeDefined()
    await tick(sup) // tick 2: xác nhận chết — dọn
    expect(dbPane('term_dead')).toBeUndefined()
    expect(regRead().term_dead).toBeUndefined()
    expect(notices.some((m) => m.text.includes('CHẾT'))).toBe(true)
  })
})
