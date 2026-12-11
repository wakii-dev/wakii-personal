import { runProcess } from '@orca/process-host'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import type { RecipeRunSeams, StepRunRecord } from './recipe-run-engine'

// Seam thật cho engine R2.0 (design §5): mọi mutation qua kit bins hiện có
// (team-orch / team-chat) giữ fail-loud; lifecycle line idempotent qua unique
// index events.event_id (pattern P1-3); gate mở cả marker lẫn DB gates — owner
// duyệt bằng team-orch gate-resolve sẵn có, không cần công cụ mới.

export type SqlParam = string | number | bigint | null | Uint8Array

export type TeamChatDbHandle = {
  all(sql: string, ...params: SqlParam[]): Record<string, unknown>[]
  run(sql: string, ...params: SqlParam[]): number
  close(): void
}

export type BinCommandResult = { code: number | null; stdout: string; stderr: string }
export type RunBinCommand = (program: string, args: string[]) => Promise<BinCommandResult>

const BUSY_REFUSAL = /TỪ CHỐI|đang sống/u
const TS_SLACK_MS = 2_000
const WORKER_DONE_KINDS = "('worker.done','worker_done','worker.done.v2')"

function openTeamChatDb(dbPath: string): TeamChatDbHandle {
  const db = new DatabaseSync(dbPath, { readOnly: false })
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  return {
    all(sql: string, ...params: SqlParam[]): Record<string, unknown>[] {
      return db.prepare(sql).all(...params) as Record<string, unknown>[]
    },
    run(sql: string, ...params: SqlParam[]): number {
      return Number(db.prepare(sql).run(...params).changes)
    },
    close(): void {
      db.close()
    }
  }
}

function base64UrlNoPad(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url')
}

type RecipeRunStoreLike = {
  checkpointStep(step: {
    runId: string
    stepId: string
    iteration: number
    status: 'done' | 'failed'
    dispatchId?: string
    output?: string
  }): void
}

function seatForRole(role: string, charter: ReadonlyMap<string, readonly string[]>): string {
  const seat = (charter.get(role) ?? [])[0]
  if (seat === undefined) {
    throw new Error(`Vai ${role} không có seat trong charter`)
  }
  return seat
}

function extractDispatchId(spawnOutput: string, seat: string): string {
  return (
    /ctx_[A-Za-z0-9_-]+/.exec(spawnOutput)?.[0] ??
    /term_[A-Za-z0-9]+/.exec(spawnOutput)?.[0] ??
    `recipe-dispatch:${seat}`
  )
}

/** Dựng seams thật. Charter/roomWorktree do caller resolve từ DB trước (preflight
 *  đã fail-loud vai thiếu seat). Seat chọn theo thứ tự charter — spawn-per-step,
 *  pane chưa tồn tại là chuyện thường. `run`/`openDb`/`sleep` inject được cho test. */
export function createRecipeRunBinSeams(args: {
  room: string
  from: string
  runId: string
  charter: ReadonlyMap<string, readonly string[]>
  roomWorktree: string
  dbPath: string
  store: Pick<RecipeRunStoreLike, 'checkpointStep'>
  binDir?: string
  orcaBin?: string
  gatesDir?: string
  pollIntervalMs?: number
  gateWaitTimeoutSecs?: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  run?: RunBinCommand
  openDb?: (dbPath: string) => TeamChatDbHandle
}): RecipeRunSeams {
  const binDir = args.binDir ?? join(homedir(), '.claude', 'bin')
  const gatesDir =
    args.gatesDir ??
    process.env.TEAM_TASK_GATES_DIR ??
    join(homedir(), '.claude', 'chat', '.task-gates')
  const pollIntervalMs = args.pollIntervalMs ?? 5_000
  const now = args.now ?? Date.now
  const sleep = args.sleep ?? ((ms: number) => new Promise((tick) => setTimeout(tick, ms)))
  const run: RunBinCommand =
    args.run ??
    (async (program, argv) => {
      const result = await runProcess({ program, args: argv, timeoutMs: null })
      return { code: result.code, stdout: result.stdout, stderr: result.stderr }
    })
  const openDb = args.openDb ?? openTeamChatDb
  const teamOrch = join(binDir, 'team-orch')
  const teamChat = join(binDir, 'team-chat')
  // Orca binary cho orchestration worker-list / agent list (finding #9) — shim
  // recipe-run đã export ORCA_BIN, captain context luôn có.
  const orcaBin = args.orcaBin ?? process.env.ORCA_BIN ?? 'orca'

  const sendRoomLine = async (text: string): Promise<void> => {
    const result = await run(teamChat, [
      'send',
      text,
      '--from',
      'recipe-runner',
      '--role',
      'system',
      '--channel',
      args.room
    ])
    if (result.code !== 0) {
      throw new Error(
        `team-chat send exit ${result.code}: ${(result.stderr || result.stdout).slice(0, 400)}`
      )
    }
  }

  const db = openDb(args.dbPath)

  const seams: RecipeRunSeams = {
    async dispatchStep({ node, renderedPrompt }) {
      const seat = seatForRole(node.agentRef, args.charter)
      // Pilot finding #6: trong agent session, orchestration từ chối --from (giả
      // mạo caller khác) — session tự mang identity; chỉ truyền --from khi có.
      // Pilot finding #7: orchestration chỉ mở Run mới (caller thành coordinator)
      // khi objective đi qua --spec; --task bị coi là task đã tồn tại → fence.
      const spawnArgs = [
        'worker-start',
        ...(args.from.length > 0 ? ['--from', args.from] : []),
        '--room',
        args.room,
        '--name',
        seat,
        '--spec',
        renderedPrompt,
        // Pilot finding #8: worktree sẵn có phải là selector path: — path trần
        // bị orchestration đọc là yêu cầu tạo worktree mới (invalid_argument).
        '--worktree',
        `path:${args.roomWorktree.replace(/^(?:path|explicit):/, '')}`
      ]
      let spawn: BinCommandResult | undefined
      for (;;) {
        spawn = await run(teamOrch, spawnArgs)
        if (spawn.code === 0) {
          break
        }
        const output = `${spawn.stdout}\n${spawn.stderr}`
        if (!BUSY_REFUSAL.test(output)) {
          throw new Error(
            `team-orch worker-start (${seat}) exit ${spawn.code}: ${output.slice(-400)}`
          )
        }
        await sleep(pollIntervalMs)
      }
      const startedAt = now() - TS_SLACK_MS
      const dispatchId = extractDispatchId(`${spawn.stdout}\n${spawn.stderr}`, seat)
      const readKitDoneMessage = (): string => {
        const doneMessage = db.all(
          'SELECT payload FROM messages WHERE room = ? AND sender = ? AND CAST(ts AS INTEGER) >= ? ORDER BY id DESC LIMIT 1',
          args.room,
          seat,
          startedAt
        )[0]
        return String(doneMessage?.payload ?? '')
      }
      for (;;) {
        // Đường 1 — worker kiểu kit: báo DONE qua events/messages của team-chat.
        const doneEvents = db.all(
          `SELECT payload FROM events WHERE kind IN ${WORKER_DONE_KINDS} AND room = ? AND CAST(ts AS INTEGER) >= ? ORDER BY id DESC LIMIT 50`,
          args.room,
          startedAt
        )
        if (doneEvents.some((row) => String(row.payload ?? '').includes(`"${seat}"`))) {
          return { dispatchId, output: readKitDoneMessage() }
        }
        // Đường 2 — worker orchestration (pilot finding #9): KHÔNG đụng kit REG,
        // settle qua worker-list theo dispatchId; output = lastAssistantMessage
        // của session structworker_<uuid>, fallback tin DONE kit.
        if (dispatchId.startsWith('ctx_')) {
          const list = await run(orcaBin, ['orchestration', 'worker-list'])
          if (list.code === 0) {
            const line = list.stdout
              .split('\n')
              .find((candidate) => candidate.startsWith(`dispatchId=${dispatchId} `))
            const state = line === undefined ? undefined : /(?:^| )state=(\S+)/.exec(line)?.[1]
            if (state === 'succeeded' || state === 'failed') {
              if (state === 'failed') {
                throw new Error(`dispatch ${dispatchId} của seat ${seat} failed (worker-list)`)
              }
              const terminal = /(?:^| )terminal=(\S+)/.exec(line ?? '')?.[1] ?? ''
              const sessionId = terminal.startsWith('structworker_')
                ? terminal.slice('structworker_'.length)
                : ''
              let output = readKitDoneMessage()
              if (output.length === 0 && sessionId.length > 0) {
                const agents = await run(orcaBin, ['agent', 'list', '--json'])
                if (agents.code === 0) {
                  try {
                    const parsed = JSON.parse(agents.stdout) as {
                      result?: {
                        agents?: { orcaSessionId?: string; lastAssistantMessage?: string }[]
                      }
                    }
                    output =
                      parsed.result?.agents?.find((agent) => agent.orcaSessionId === sessionId)
                        ?.lastAssistantMessage ?? ''
                  } catch {
                    // JSON hỏng → output rỗng, engine vẫn checkpoint + tiếp tục.
                  }
                }
              }
              return { dispatchId, output }
            }
          }
        }
        await sleep(pollIntervalMs)
      }
    },

    async humanGate({ node, runId }) {
      const gateId = `recipe:${runId}:${node.id}`
      db.run(
        `INSERT OR REPLACE INTO gates (id, kind, worktree, room, status, plan, created_by, created_at)
         VALUES (?, 'plan', ?, ?, 'pending', ?, 'recipe-runner', ?)`,
        gateId,
        args.roomWorktree,
        args.room,
        node.prompt,
        now()
      )
      mkdirSync(gatesDir, { recursive: true })
      writeFileSync(
        join(gatesDir, `${base64UrlNoPad(args.roomWorktree)}.json`),
        `${JSON.stringify({ taskId: gateId, planGateOpen: true, worktreePath: args.roomWorktree })}\n`
      )
      await sendRoomLine(
        `🛑 [GATE ${node.id}] ${node.prompt} — duyệt: team-orch gate-resolve --plan --worktree ${args.roomWorktree}`
      )
      const result = await run(teamOrch, [
        'gate-wait',
        '--worktree',
        args.roomWorktree,
        '--timeout',
        String(args.gateWaitTimeoutSecs ?? 86_400)
      ])
      if (result.code !== 0) {
        throw new Error(
          `human_gate ${node.id}: gate-wait exit ${result.code} — owner chưa duyệt trong ${args.gateWaitTimeoutSecs ?? 86_400}s`
        )
      }
      return 'approved'
    },

    roomLine({ id, text }) {
      // Pilot finding #2: DB thật dùng PARTIAL unique index (event_id WHERE <> '')
      // — ON CONFLICT(event_id) không khớp partial index; WHERE NOT EXISTS là
      // atomic và tương thích mọi dạng index.
      const inserted = db.run(
        `INSERT INTO events (kind, room, pane, payload, event_id, ts)
         SELECT 'recipe.lifecycle', ?, NULL, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM events WHERE event_id = ?)`,
        args.room,
        text,
        id,
        now(),
        id
      )
      if (inserted > 0) {
        void sendRoomLine(`⚙ ${text}`)
      }
    },

    async escalateBlocked({ runId, stepId, reason }) {
      await sendRoomLine(`[HỎI] recipe run ${runId} dừng ở ${stepId}: ${reason}`)
    },

    saveStepRun(record: StepRunRecord) {
      args.store.checkpointStep({
        runId: record.runId,
        stepId: record.stepId,
        iteration: record.iteration,
        status: 'done',
        dispatchId: record.dispatchId,
        output: record.output
      })
    }
  }
  return seams
}
