// Regression task task_4386dd156236 — REG wipe nhầm (giờ DB workers — DB-only 10/11):
// entry sống qua prune · entry chết (2 tick + đủ tuổi) bị dọn · race 2 writer không mất hàng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createSupervisor } from './supervisor.mjs'
import { upsertWorkerFull, loadWorkersDb, withTeamDbVal, defaultDbPath } from './team-db.mjs'

const run = promisify(execFile)
const here = dirname(fileURLToPath(import.meta.url))
const helper = join(here, '..', 'kit', 'lib', 'workers-reg.py')

let dir, fakeOrca, appData
const dbRows = () => withTeamDbVal((db) => loadWorkersDb(db), {})
const rowOf = (pane) => dbRows()[pane]

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'workers-reg-'))
  fakeOrca = join(dir, 'orca')
  appData = join(dir, 'appdata')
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
  // DB schema do plugin init — workers-reg put/pop/pop-match chạy trên DB này
  initDbOnce()
  // resolveClaudePath cần lib/workers-reg.py dưới claude root của HOME fixture
  mkdirSync(join(dir, '.claude', 'lib'), { recursive: true })
  cpSync(helper, join(dir, '.claude', 'lib', 'workers-reg.py'))
})
const { initTeamDb } = await import('./team-db.mjs')
function initDbOnce() { initTeamDb(defaultDbPath()) }

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
  delete process.env.ORCA_BIN
  delete process.env.ORCA_APP_DATA
})

const seed = (pane, at, name = 'w') => {
  withTeamDbVal((db) => upsertWorkerFull(db, pane, { name, room: 'dev-cli-test', worktree: '/w', task: '', run: '', dispatch: '', provider: '', at }))
}

describe('workers-reg.py — put/pop/pop-match (DB workers)', () => {
  it('put ghi entry đủ field + at ms; pop xoá đúng pane', async () => {
    await run('python3', [helper, 'put', 'term_a', 'name=forge', 'room=dev-cli-test', 'worktree=/wt'])
    const e = rowOf('term_a')
    expect(e.name).toBe('forge')
    expect(Number.isInteger(e.at)).toBe(true)
    const { stdout } = await run('python3', [helper, 'pop', 'term_a'])
    expect(stdout.trim()).toBe('term_a')
    expect(rowOf('term_a')).toBeUndefined()
    const out2 = await run('python3', [helper, 'pop', 'term_a']).catch((e) => e)
    expect(out2.stdout.trim()).toBe('') // pop pane không có → không output, không lỗi
  })

  it('pop-match name=captain room=general — entry thiếu room tính là general', async () => {
    seed('term_c1', 1, 'captain')
    withTeamDbVal((db) => { db.prepare("UPDATE workers SET room = 'general' WHERE pane = 'term_c1'").run() })
    await run('python3', [helper, 'put', 'term_c2', 'name=captain']) // không room → meta, matches room=general
    seed('term_c3', 1, 'captain')
    withTeamDbVal((db) => { db.prepare("UPDATE workers SET room = 'other' WHERE pane = 'term_c3'").run() })
    seed('term_w', 1, 'worker')
    const { stdout } = await run('python3', [helper, 'pop-match', 'name=captain', 'room=general'])
    expect(stdout.split('\n').filter(Boolean).sort()).toEqual(['term_c1', 'term_c2'])
    expect(rowOf('term_c3')).toBeDefined()
    expect(rowOf('term_w')).toBeDefined()
  })
})

describe('race 2 writer — DB serialize (WAL + busy_timeout), không mất hàng', () => {
  it('10 put + 4 pop đồng thời → mọi pane đúng trạng thái trong DB', async () => {
    for (const p of ['term_x1', 'term_x2', 'term_x3', 'term_x4']) {
      seed(p, 1, 'old')
      withTeamDbVal((db) => { db.prepare("UPDATE workers SET room = 'r' WHERE pane = ?").run(p) })
    }
    const ops = []
    for (let i = 0; i < 10; i++) ops.push(run('python3', [helper, 'put', 'term_n' + i, 'name=w' + i, 'room=r']))
    for (const p of ['term_x1', 'term_x2', 'term_x3', 'term_x4']) ops.push(run('python3', [helper, 'pop', p]))
    await Promise.all(ops)
    for (let i = 0; i < 10; i++) expect(rowOf('term_n' + i)?.name).toBe('w' + i) // không mất hàng
    for (const p of ['term_x1', 'term_x2', 'term_x3', 'term_x4']) expect(rowOf(p)).toBeUndefined()
  })
})

describe('supervisor watchWorkers — prune chỉ khi pane chết thật (DB)', () => {
  const notices = []
  const fresh = () => {
    notices.length = 0
    withTeamDbVal((db) => { db.prepare('DELETE FROM workers').run() }) // mô tả cũ reset reg.json — DB tương đương
    return createSupervisor({ log: () => {} }, { appendLine: async (m) => { notices.push(m) } })
  }
  const tick = (sup) => sup.watchWorkers()
  const dbPane = (pane) => withTeamDbVal((db) => loadWorkersDb(db))[pane]

  it('entry sống qua prune — 2 tick vẫn còn (DB)', async () => {
    const sup = fresh()
    seed('term_alive', Date.now())
    await tick(sup); await tick(sup)
    expect(dbPane('term_alive').name).toBe('w')
    expect(notices).toEqual([])
  })

  it('entry mới (tuổi <2 phút) vắng 2 tick — GIỮ, không wipe nhầm (root cause 10/11)', async () => {
    const sup = fresh()
    seed('term_young', Date.now()) // vừa reg_put, pane chưa kịp hiện trong terminal list
    await tick(sup); await tick(sup)
    expect(dbPane('term_young')).toBeDefined()
  })

  it('entry chết (2 tick + tuổi ≥2 phút) bị dọn khỏi DB', async () => {
    const old = Date.now() - 3 * 60 * 1000
    const sup = fresh()
    seed('term_dead', old)
    await tick(sup) // tick 1: miss=1 — còn giữ
    expect(dbPane('term_dead')).toBeDefined()
    await tick(sup) // tick 2: xác nhận chết — dọn
    expect(dbPane('term_dead')).toBeUndefined()
    expect(notices.some((m) => m.text.includes('CHẾT'))).toBe(true)
  })
})
