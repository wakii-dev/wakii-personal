import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RecipeNode } from '../recipes'
import {
  createRecipeRunBinSeams,
  type BinCommandResult,
  type RunBinCommand
} from './recipe-run-bin-seams'

// Schema mirror tối thiểu của các bảng kit mà seams đọc/ghi — SQL thật chạy qua
// sqlite thật để bắt lệch cột ngay trong test.
const KIT_SCHEMA = `
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT, room TEXT, pane TEXT, payload TEXT, ts INTEGER, event_id TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_eid ON events(event_id) WHERE event_id <> '';
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT, sender TEXT, role TEXT, kind TEXT, payload TEXT, ts INTEGER
);
CREATE TABLE IF NOT EXISTS gates (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'plan', worktree TEXT NOT NULL,
  pane TEXT, task TEXT, room TEXT, status TEXT NOT NULL DEFAULT 'pending',
  plan TEXT, created_by TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER
);`

const FIXED_NOW = 1_000_000
const stepNode: Extract<RecipeNode, { type: 'step' }> = {
  type: 'step',
  id: 'implement',
  agentRef: 'engineering.implementer'
}

describe('createRecipeRunBinSeams', () => {
  let dir: string
  let dbPath: string
  let db: DatabaseSync
  let gatesDir: string
  let sentLines: string[]
  let runCalls: { program: string; args: string[]; options?: { cwd?: string } }[]

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'recipe-bin-seams-'))
    dbPath = join(dir, 'team-chat.db')
    db = new DatabaseSync(dbPath)
    db.exec('PRAGMA journal_mode = WAL;')
    db.exec(KIT_SCHEMA)
    gatesDir = join(dir, '.task-gates')
    sentLines = []
    runCalls = []
  })
  afterEach(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })

  function makeRun(responses: BinCommandResult[]): RunBinCommand {
    let workerStartCalls = 0
    return async (program, args, options) => {
      runCalls.push({ program, args, options })
      const base = join(dir, 'bin')
      if (program === join(base, 'team-chat')) {
        sentLines.push(args.join(' '))
        return { code: 0, stdout: '', stderr: '' }
      }
      if (program === 'orca-test' && args[0] === 'agent') {
        return {
          code: 0,
          stdout: JSON.stringify({
            result: {
              agents: [
                {
                  orcaSessionId: 'sess-1',
                  lastAssistantMessage: 'DONE --report assessment thật từ worker orchestration'
                }
              ]
            }
          }),
          stderr: ''
        }
      }
      if (program === 'orca-test' && args[1] === 'worker-read') {
        return {
          code: 0,
          stdout: JSON.stringify({
            result: {
              status: 'succeeded',
              transcript: {
                messages: [
                  { role: 'user', blocks: [{ type: 'text', text: 'brief' }] },
                  {
                    role: 'assistant',
                    blocks: [{ type: 'text', text: 'REPORT THẬT từ worker-read transcript' }]
                  }
                ]
              }
            }
          }),
          stderr: ''
        }
      }
      if (program === 'orca-test' && args[0] === 'orchestration' && args[1] === 'worker-list') {
        return {
          code: 0,
          stdout:
            'dispatchId=ctx_9f31 taskId=task_1 state=succeeded liveness=exited terminal=structworker_sess-1 terminalState=released',
          stderr: ''
        }
      }
      workerStartCalls += 1
      return responses[Math.min(workerStartCalls - 1, responses.length - 1)] ?? responses[0]!
    }
  }

  function makeSeams(
    run: RunBinCommand,
    charter = new Map([['engineering.implementer', ['dev']]]),
    from = 'captain'
  ) {
    return createRecipeRunBinSeams({
      room: 'orca',
      from,
      runId: 'run-1',
      charter,
      roomWorktree: '/wt/orca',
      dbPath,
      store: {
        checkpointStep: () => undefined
      },
      binDir: join(dir, 'bin'),
      orcaBin: 'orca-test',
      gatesDir,
      pollIntervalMs: 0,
      now: () => FIXED_NOW,
      sleep: async () => undefined,
      run,
      openDb: () => ({
        all: (sql: string, ...params: (string | number | null)[]) =>
          db.prepare(sql).all(...params) as Record<string, unknown>[],
        run: (sql: string, ...params: (string | number | null)[]) =>
          Number(db.prepare(sql).run(...params).changes),
        close: () => undefined
      })
    })
  }

  it('dispatchStep: seat bận → xếp hàng retry; settled đọc output từ tin DONE', async () => {
    db.exec(
      `INSERT INTO events (kind, room, payload, event_id, ts) VALUES ('worker.done', 'orca', '{"name":"dev","state":"done"}', 'e1', ${FIXED_NOW - 1000});
       INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES ('orca', 'dev', 'worker', 'done', 'DONE --did test --evidence ok', ${FIXED_NOW - 500});`
    )
    const seams = makeSeams(
      makeRun([
        { code: 1, stdout: 'TỪ CHỐI: dev đang sống (dispatch trước chưa DONE)', stderr: '' },
        { code: 0, stdout: 'spawn xong pane term_abc dispatch ctx_9f31', stderr: '' }
      ])
    )
    const settled = await seams.dispatchStep({
      node: stepNode,
      renderedPrompt: 'task text'
    })
    expect(settled).toEqual({
      dispatchId: 'ctx_9f31',
      output: 'DONE --did test --evidence ok'
    })
    const starts = runCalls.filter((call) => call.args[0] === 'worker-start')
    expect(starts).toHaveLength(2)
    expect(starts[0]?.args).toContain('--name')
    expect(starts[0]?.args).toContain('dev')
    expect(starts[0]?.args).toContain('--room')
    expect(starts[0]?.args).toContain('orca')
    expect(starts[0]?.args).toContain('--worktree')
    expect(starts[0]?.args).toContain('path:/wt/orca')
  })

  it('dispatchStep: worker orchestration — settle qua worker-list, output từ agent list (pilot finding #9)', async () => {
    const seams = makeSeams(
      makeRun([{ code: 0, stdout: 'spawn ok dispatch ctx_9f31', stderr: '' }])
    )
    const settled = await seams.dispatchStep({ node: stepNode, renderedPrompt: 'x' })
    expect(settled).toEqual({
      dispatchId: 'ctx_9f31',
      output: 'REPORT THẬT từ worker-read transcript'
    })
    const workerList = runCalls.find(
      (call) => call.program === 'orca-test' && call.args[0] === 'orchestration'
    )
    expect(workerList?.args).toContain('worker-list')
  })

  it('dispatchStep mồ côi (finding #5): worker-list đứng im in_progress, worker-read báo failed → throw không chờ vô hạn', async () => {
    const seams = createRecipeRunBinSeams({
      room: 'orca',
      from: '',
      runId: 'run-1',
      charter: new Map([['engineering.implementer', ['dev']]]),
      roomWorktree: '/wt/orca',
      dbPath,
      store: { checkpointStep: () => undefined },
      binDir: join(dir, 'bin'),
      orcaBin: 'orca-orphan',
      gatesDir,
      pollIntervalMs: 0,
      now: () => FIXED_NOW,
      sleep: async () => undefined,
      run: async (program, args) => {
        runCalls.push({ program, args })
        if (program === join(dir, 'bin', 'team-chat')) {
          sentLines.push(args.join(' '))
          return { code: 0, stdout: '', stderr: '' }
        }
        if (program === 'orca-orphan' && args[1] === 'worker-read') {
          return {
            code: 0,
            stdout: JSON.stringify({ result: { status: 'failed', transcript: { messages: [] } } }),
            stderr: ''
          }
        }
        if (program === 'orca-orphan' && args[0] === 'orchestration' && args[1] === 'worker-list') {
          return {
            code: 0,
            stdout: 'dispatchId=ctx_dead taskId=t1 state=ready outcome=in_progress liveness=live',
            stderr: ''
          }
        }
        return { code: 0, stdout: 'spawn ok dispatch ctx_dead', stderr: '' }
      },
      openDb: () => ({
        all: (sql: string, ...params: (string | number | null)[]) =>
          db.prepare(sql).all(...params) as Record<string, unknown>[],
        run: (sql: string, ...params: (string | number | null)[]) =>
          Number(db.prepare(sql).run(...params).changes),
        close: () => undefined
      })
    })
    await expect(seams.dispatchStep({ node: stepNode, renderedPrompt: 'x' })).rejects.toThrow(
      /failed|mồ côi/
    )
  })

  it('dispatchStep: from rỗng → KHÔNG truyền --from (session tự mang identity — pilot finding #6)', async () => {
    db.exec(
      `INSERT INTO events (kind, room, payload, event_id, ts) VALUES ('worker.done', 'orca', '{"name":"dev"}', 'e-nofrom', ${FIXED_NOW - 100});`
    )
    const seams = makeSeams(
      makeRun([{ code: 0, stdout: 'spawn ok dispatch ctx_nofrom', stderr: '' }]),
      undefined,
      ''
    )
    await seams.dispatchStep({ node: stepNode, renderedPrompt: 'x' })
    const start = runCalls.find((call) => call.args[0] === 'worker-start')
    expect(start?.args.includes('--from')).toBe(false)
  })

  it('dispatchStep: lỗi cứng (không phải refusal) → throw ngay, không retry', async () => {
    const seams = makeSeams(makeRun([{ code: 2, stdout: 'Lỗi cấu hình provider', stderr: '' }]))
    await expect(seams.dispatchStep({ node: stepNode, renderedPrompt: 'x' })).rejects.toThrow(
      /exit 2/
    )
    expect(runCalls.filter((call) => call.args[0] === 'worker-start')).toHaveLength(1)
  })

  it('roomLine: idempotent theo event_id — lặp lại không send thêm', () => {
    const seams = makeSeams(makeRun([]))
    seams.roomLine({ id: 'recipe:run-1:a:1:started', text: '▶ a bắt đầu', room: 'orca' })
    seams.roomLine({ id: 'recipe:run-1:a:1:started', text: '▶ a bắt đầu', room: 'orca' })
    expect(
      db
        .prepare("SELECT COUNT(*) AS n FROM events WHERE event_id = 'recipe:run-1:a:1:started'")
        .get()
    ).toMatchObject({ n: 1 })
    expect(sentLines).toHaveLength(1)
    expect(sentLines[0]).toContain('--channel orca')
  })

  it('humanGate: mở gates row + marker, chờ gate-wait CLOSED', async () => {
    const seams = makeSeams(
      makeRun([{ code: 0, stdout: 'team-orch: plan-gate CLOSED', stderr: '' }])
    )
    await expect(
      seams.humanGate({
        node: { type: 'human_gate', id: 'review', authorityRef: 'owner', prompt: 'Duyệt plan?' },
        runId: 'run-1'
      })
    ).resolves.toBe('approved')
    expect(
      db.prepare("SELECT status, room FROM gates WHERE id = 'recipe:run-1:review'").get()
    ).toMatchObject({ status: 'pending', room: 'orca' })
    const markerPath = join(
      gatesDir,
      `${Buffer.from('/wt/orca', 'utf8').toString('base64url')}.json`
    )
    expect(existsSync(markerPath)).toBe(true)
    expect(JSON.parse(readFileSync(markerPath, 'utf8'))).toMatchObject({ planGateOpen: true })
    const gateWait = runCalls.find((call) => call.args[0] === 'gate-wait')
    expect(gateWait?.args).toContain('/wt/orca')
  })

  it('humanGate: gate-wait chạy với cwd = room worktree (finding #14 — marker theo cwd)', async () => {
    const seams = makeSeams(makeRun([{ code: 1, stdout: '', stderr: 'timeout' }]))
    await expect(
      seams.humanGate({
        node: { type: 'human_gate', id: 'g', authorityRef: 'owner', prompt: 'Duyệt?' },
        runId: 'run-1'
      })
    ).rejects.toThrow()
    const gateWait = runCalls.find((call) => call.args[0] === 'gate-wait')
    expect(gateWait?.options).toEqual({ cwd: '/wt/orca' })
  })

  it('humanGate: gate-wait timeout → reject rõ lý do', async () => {
    const seams = makeSeams(
      makeRun([{ code: 1, stdout: '', stderr: 'team-orch: gate-wait timeout' }])
    )
    await expect(
      seams.humanGate({
        node: { type: 'human_gate', id: 'review', authorityRef: 'owner', prompt: 'Duyệt?' },
        runId: 'run-1'
      })
    ).rejects.toThrow(/chưa duyệt/)
  })

  it('escalateBlocked gửi [HỎI] vào đúng room', async () => {
    const seams = makeSeams(makeRun([]))
    await seams.escalateBlocked({ runId: 'run-1', stepId: 'implement', reason: 'seat rỗng' })
    expect(sentLines[0]).toContain('[HỎI]')
    expect(sentLines[0]).toContain('implement')
  })
})
