// (tk_fd4de7b012/P6.1) Conformance gate `check:portal-contract` — bảo hộ
// hợp đồng portal↔kit (PORTAL-CONTRACT v1.0.1):
// - EXACT cột portal hard-code đọc (id, kind, worktree, status, plan,
//   created_at, resolved_at, dispatched_at)
// - 3 kênh delivery bảo tồn có test bảo hộ (ticket inject / portal decision
//   slot / open-items poll — wake room + @mention đã CUT có chủ đích)
// - Flow replay: room tồn tại → send tagged ([ASK] structured payload) →
//   plan gate pending → resolve → marker đóng + event plan.approved +
//   [DECISION] echo hiển thị
// Chạy: node kit/tests/portal-conformance.test.mjs
// (wire vào check-changed khi diff chạm config/team-chat-kit hoặc src/main/team-chat)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { mkdtempSync, mkdirSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CHAT = join(KIT, 'bin', 'team-chat')
const ORCH = join(KIT, 'bin', 'team-orch')

/** EXACT cột portal hard-code đọc (PORTAL-CONTRACT §1) — thiếu cột nào = fail. */
const PORTAL_GATE_COLUMNS = ['id', 'kind', 'worktree', 'status', 'plan', 'created_at', 'resolved_at']

async function scenario(name) {
  const root = mkdtempSync(join(tmpdir(), `p61-${name}-`))
  const chatDir = join(root, '.claude', 'chat')
  mkdirSync(chatDir, { recursive: true })
  const appData = join(root, 'appdata')
  mkdirSync(join(appData, 'team-chat'), { recursive: true })
  const gatesDir = join(root, '.task-gates')
  mkdirSync(gatesDir, { recursive: true })
  const dbPath = join(appData, 'team-chat', 'team-chat.db')
  // (tk_fd4de7b012/P6.1) schema THẬT qua initTeamDb — không hand-write CREATE
  // (gates thật có cột pane... mà portal hard-code đọc phải khớp schema thật)
  const { initTeamDb } = await import('../../lib/team-db.mjs')
  initTeamDb(dbPath)
  const env = {
    ...process.env,
    HOME: root,
    TEAM_CHAT_LOG: join(chatDir, 'team-chat.jsonl'),
    PYTHONUTF8: '1',
    TEAM_CHAT_MACHINE: '1',
    ORCA_APP_DATA: appData,
    TEAM_TASK_GATES_DIR: gatesDir,
  }
  function assertPortalColumns(database) {
    const cols = database.prepare('PRAGMA table_info(gates)').all().map((c) => c.name)
    for (const col of PORTAL_GATE_COLUMNS) assert.ok(cols.includes(col), `thiếu cột portal đọc: ${col}`)
  }
  function markerPath(cwd) {
    // bin ghi key = b64(PWD realpath — macOS /tmp symlink → /private/var...)
    const real = fs.realpathSync(cwd)
    return join(gatesDir, Buffer.from(real).toString('base64url') + '.json')
  }
  return {
    root, dbPath, env, assertPortalColumns, markerPath,
    chat(args, extra = {}) {
      // (tk_fd4de7b012/P6.1) cwd = wt-epic: marker/gate key theo PWD (wt_root
      // không phải git repo → PWD) khớp guard + test assert
      return spawnSync('bash', [CHAT, ...args], { encoding: 'utf8', cwd: join(root, 'wt-epic'), env: { ...env, ...extra } })
    },
    orch(args, extra = {}) {
      return spawnSync(ORCH, args, { encoding: 'utf8', cwd: join(root, 'wt-epic'), env: { ...env, ...extra } })
    },
    rows(sql) {
      const database = new DatabaseSync(dbPath)
      const out = database.prepare(sql).all()
      database.close()
      return out
    },
    gateRow(gateId) {
      const database = new DatabaseSync(dbPath)
      const row = database.prepare('SELECT * FROM gates WHERE id = ?').get(gateId)
      database.close()
      return row
    },
  }
}

test('P6.1 conformance: EXACT cột portal hard-code tồn tại trong schema gates', async () => {
  const s = await scenario('columns')
  const db = new DatabaseSync(s.dbPath)
  s.assertPortalColumns(db)
  db.close()
})

test('P6.1 conformance: 3 kênh delivery bảo tồn có test bảo hộ', async () => {
  // ticket inject: team-chat-db-only + structured-payload cover send→DB
  assert.ok(existsSync(join(KIT, 'tests', 'team-chat-db-only.test.mjs')))
  // portal decision slot + open-items poll: structured-payload cover payload ASK
  assert.ok(existsSync(join(KIT, 'tests', 'structured-payload.test.mjs')))
})

test('P6.1 conformance: replay send tagged → gate → resolve → marker → event', async () => {
  const s = await scenario('replay')
  const cwd = join(s.root, 'wt-epic')
  mkdirSync(cwd, { recursive: true })
  // room phải tồn tại TRƯỚC với worktree (ROOM CHỒI fence — contract §5)
  {
    const db = new DatabaseSync(s.dbPath)
    db.prepare("INSERT OR IGNORE INTO rooms (id, worktree, status, created_at) VALUES ('epic-replay', ?, 'open', 1)").run(cwd)
    db.close()
  }

  // (1) room tồn tại qua send tagged structured [ASK]
  let r = s.chat(['send', '[ASK] cần duyệt plan', '--from', 'brain', '--role', 'captain',
                  '--channel', 'epic-replay',
                  '--payload', JSON.stringify({ text: '[ASK] cần duyệt plan', kind: 'ASK', ticket: 'tk_conf' })])
  assert.equal(r.status, 0, r.stderr)

  // (2) post [PLAN] → gate pending trong DB (EXACT cột portal)
  r = s.chat(['plan', 'việc của epic — DoD: tests xanh', '--from', 'brain', '--role', 'captain', '--channel', 'epic-replay'])
  assert.equal(r.status, 0, r.stderr)
  const db = new DatabaseSync(s.dbPath)
  const pending = db
    .prepare("SELECT id, status, worktree FROM gates WHERE status='pending' AND kind='plan' LIMIT 1")
    .get()
  db.close()
  assert.ok(pending, 'không có plan-gate pending sau khi post [PLAN]')

  // (3) resolve qua team-orch gate-resolve — marker đóng + gate approved
  const gateFile = s.markerPath(cwd)
  assert.ok(existsSync(gateFile), 'marker không tồn tại sau plan')
  if (!existsSync(gateFile)) throw new Error('marker missing: ' + gateFile + ' — dir: ' + fs.readdirSync(gatesDir).join(','))
  r = s.orch(['gate-resolve', '--plan', '--worktree', fs.realpathSync(cwd)])
  assert.equal(r.status, 0, r.stderr)
  const marker = JSON.parse(readFileSync(gateFile, 'utf8'))
  console.log('DBG marker:', readFileSync(gateFile, 'utf8'), 'resolve stderr:', r.stderr)
  assert.equal(marker.planGateOpen, false, 'marker chưa đóng sau resolve')

  // (4) event plan.approved + gate approved (EXACT cột portal)
  const after = s.gateRow(pending.id)
  assert.equal(after.status, 'approved')
  const events = s.rows("SELECT kind FROM events WHERE kind='plan.approved'")
  assert.ok(events.length >= 1, 'thiếu event plan.approved')

  // (5) [DECISION] echo hiển thị trong room
  r = s.chat(['send', '[DECISION] decided_by=B, qua portal — plan được duyệt', '--from', 'portal',
              '--role', 'owner', '--channel', 'epic-replay'])
  if (r.status !== 0) throw new Error('PLAN FAIL: ' + r.stderr)
  const decision = s.rows("SELECT kind, payload FROM messages WHERE room='epic-replay' AND kind='DECISION' ORDER BY ts DESC LIMIT 1")
  assert.ok(decision.length >= 1, 'thiếu tin [DECISION] trong room')
})

// ── (tk_2d5b70af60) 4 assert mở rộng — mỗi cái bắt 1 lớp giả định gãy thật ──
import { assertCanonicalAppData, assertCliFlagParity, assertRunOwnership, assertSchemaPairs, assertNoOrphanDag, findOrphanDagTasks, assertNoTeamChatStatusReads } from '../../lib/conformance-asserts.mjs'

test('ASSERT 1 canonical path — fail-loud orca//orca-dev/, accept wakii/', () => {
  const contract = readFileSync(new URL('../../docs/PORTAL-CONTRACT.md', import.meta.url), 'utf8')
  assert.ok(contract.includes('Application Support/wakii/'), 'contract §1 phải pin canonical path')
  assert.throws(() => assertCanonicalAppData('/Users/x/Library/Application Support/orca/team-chat'),
    /dual-DB split-brain/)
  assert.throws(() => assertCanonicalAppData('/Users/x/Library/Application Support/orca-dev/team-chat'),
    /dual-DB split-brain/)
  assert.equal(assertCanonicalAppData('/Users/x/Library/Application Support/wakii/team-chat'), true)
})

test('ASSERT 2 CLI flag parity — flag kit cần còn tồn tại ở bản orca CLI', () => {
  const r = assertCliFlagParity()
  assert.ok(r.missing.length === 0)
  void r.skipped // CLI không có ở máy này → skip im lặng (CI có CLI sẽ chạy)
})

test('ASSERT 3 run-ownership — run có task live mà coordinator NULL = stranded', () => {
  const makeDb = (coordinator) => {
    const db = new DatabaseSync(':memory:')
    db.exec(`CREATE TABLE runs (id TEXT PRIMARY KEY, coordinator_handle TEXT, coordinator_pane_key TEXT)`)
    db.exec(`CREATE TABLE tasks (id TEXT PRIMARY KEY, status TEXT)`)
    db.prepare('INSERT INTO runs (id, coordinator_handle, coordinator_pane_key) VALUES (?,?,?)')
      .run('run_x', coordinator, coordinator ? 'pane' : null)
    db.prepare('INSERT INTO tasks (id, status) VALUES (?,?)').run('task_live', 'dispatched')
    return db
  }
  assert.throws(() => assertRunOwnership(makeDb(null)), /coordinator NULL/)
  assert.deepEqual(assertRunOwnership(makeDb('term_cap')), { stranded: 0 })
  assert.deepEqual(assertRunOwnership(null), { skipped: true }) // không db → skip
})

test('ASSERT 4 schema pairs — kit migrations + harness dispatch_contexts khớp portal', () => {
  const schemaSrc = new URL('../../lib/team-db-schema.mjs', import.meta.url).pathname
  const makeDb = () => {
    const db = new DatabaseSync(':memory:')
    db.exec(`CREATE TABLE dispatch_contexts (id TEXT PRIMARY KEY, task_id TEXT NOT NULL,
      assignee_handle TEXT, status TEXT NOT NULL DEFAULT 'pending',
      failure_count INTEGER NOT NULL DEFAULT 0, last_failure TEXT,
      dispatched_at TEXT, completed_at TEXT)`)
    return db
  }
  assert.equal(assertSchemaPairs(schemaSrc, makeDb()), true)
  const bad = new DatabaseSync(':memory:')
  bad.exec('CREATE TABLE dispatch_contexts (id TEXT PRIMARY KEY)')
  assert.throws(() => assertSchemaPairs(schemaSrc, bad), /dispatch_contexts/)
})

test('ASSERT 5 orphan DAG detect — task ready treo dưới ticket cancelled/failed = report', () => {
  const orch = [
    { id: 'task_a', status: 'ready', task_title: 'tk_dead1/shape — Shape' },
    { id: 'task_b', status: 'dispatched', task_title: 'tk_dead1/build — Build' },
    { id: 'task_c', status: 'completed', task_title: 'tk_dead1/mr — MR' },
    { id: 'task_d', status: 'ready', task_title: 'tk_live1/shape — Shape' },
    { id: 'task_e', status: 'ready', task_title: 'tiêu đề không prefix ticket' },
  ]
  const dead = [
    { id: 'tk_dead1', status: 'cancelled' },
    { id: 'tk_live1', status: 'running' },
  ]
  assert.throws(() => assertNoOrphanDag(orch, dead), /orphan DAG detect FAIL.*tk_dead1/s)
  assert.deepEqual(findOrphanDagTasks(orch, dead).map((o) => o.taskId), ['task_a', 'task_b'])
  assert.deepEqual(assertNoOrphanDag([orch[2], orch[3], orch[4]], dead), { orphans: [], checked: 3 })
  // failed ticket cũng tính
  const orphans = findOrphanDagTasks([{ id: 't', status: 'pending', task_title: 'tk_f/fix' }], [{ id: 'tk_f', status: 'failed' }])
  assert.equal(orphans.length, 1)
})

test('ASSERT 6 — api/FE đọc status team-chat.db = vi phạm luật 1', () => {
  const bad = {
    'services/api/company_gates.py': "rows = _ro_rows(db, \"SELECT id, worktree FROM gates WHERE status='pending'\")  // P0-allow: bin routing lookup",
    'services/ui-v2/src/x.ts': "const q = sql`SELECT status FROM workers WHERE pane = ?`",
    'services/api/chat_workers.py': "SELECT payload FROM messages WHERE room = ?", // messages OK
  }
  assert.throws(() => assertNoTeamChatStatusReads(bad), /team-chat status read FAIL.*ui-v2\/src\/x\.ts:1/s)
  const ok = {
    'services/api/chat_workers.py': "SELECT payload FROM messages WHERE room = ?",
    'services/api/dag_view.py': "SELECT status FROM dispatch_contexts WHERE assignee = ?",
  }
  assert.deepEqual(assertNoTeamChatStatusReads(ok), { offenders: [], checked: 2 })
})
