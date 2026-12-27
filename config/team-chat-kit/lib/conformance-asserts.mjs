// (tk_2d5b70af60) 4 assert conformance mở rộng — mỗi assert bắt 1 lớp giả
// định từng gãy thật. Thuần hàm/trạng thái ít để test inject.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

/** ASSERT 1 — canonical path: dual-DB split-brain bắt ở segment tên dir.
 *  Canonical = ~/Library/Application Support/wakii/ (PORTAL-CONTRACT §1);
 *  orca/ hay orca-dev/ = DB CHÉO nhánh khác → fail-loud. */
export function assertCanonicalAppData(appDataPath) {
  const segs = String(appDataPath).replace(/\\/g, '/').split('/')
  if (segs.includes('orca') || segs.includes('orca-dev')) {
    throw new Error(
      `canonical path FAIL: '${appDataPath}' rơi vào orca//orca-dev/ — dual-DB split-brain; kỳ vọng .../Application Support/wakii/`
    )
  }
  if (!segs.includes('wakii')) {
    throw new Error(
      `canonical path FAIL: '${appDataPath}' không chứa segment wakii/ — sai canonical`
    )
  }
  return true
}

/** ASSERT 2 — CLI flag parity: flag kit bin truyền còn tồn tại ở bản orca CLI
 *  đang cài (case thật: worker-start --prompt vs --spec lệch bản). CLI trả
 *  help text; flag required thiếu → FAIL. CLI không chạy được → {skipped}. */
const CLI_FLAG_MAP = {
  'worker-start': ['spec', 'worktree', 'agent', 'task-title'],
  'task-update': ['id', 'status'],
}

export function assertCliFlagParity(runHelp = defaultRunHelp) {
  const missing = []
  let skipped = 0
  for (const [cmd, flags] of Object.entries(CLI_FLAG_MAP)) {
    let help = ''
    try {
      help = runHelp(cmd)
    } catch {
      skipped++
      continue // CLI không có ở máy này → fail-soft env (CI có CLI sẽ chạy)
    }
    for (const flag of flags) {
      if (!help.includes(`--${flag}`)) {
        missing.push(`${cmd} --${flag}`)
      }
    }
  }
  if (missing.length) {
    throw new Error(`CLI flag parity FAIL — flag kit cần đã đổi tên ở bản CLI mới: ${missing.join(', ')}`)
  }
  return { missing: [], skipped }
}

function defaultRunHelp(cmd) {
  return execFileSync('orca', ['orchestration', cmd, '--help'], {
    encoding: 'utf8',
    timeout: 15_000,
  })
}

/** ASSERT 3 — run-ownership: run có task ready/dispatched mà coordinator NULL
 *  = stranded Brain DAG (case reset). Đọc db {runs, tasks} inject; lỗi db →
 *  {skipped} (máy không có orchestration.db — conformance không đòi db thật). */
export function assertRunOwnership(db) {
  if (!db) {
    return { skipped: true }
  }
  const stranded = db
    .prepare(
      `SELECT r.id FROM runs r WHERE EXISTS (
         SELECT 1 FROM tasks t WHERE t.status IN ('ready','dispatched')
       ) AND (r.coordinator_handle IS NULL AND r.coordinator_pane_key IS NULL)`
    )
    .all()
  if (stranded.length) {
    throw new Error(
      `run-ownership FAIL — ${stranded.length} run có task ready/dispatched mà coordinator NULL: ${stranded.map((r) => r.id).join(', ')}`
    )
  }
  return { stranded: 0 }
}

/** ASSERT 4 — schema cặp phiên bản: cột portal đọc trong DDL migration kit
 *  (kit N) + dispatch_contexts live (harness M) khớp hợp đồng. DDL đọc từ
 *  source team-db-schema.mjs; dispatch_contexts từ db inject. */
export function assertSchemaPairs(schemaSourcePath, orchDb) {
  const issues = []
  const ddl = readFileSync(schemaSourcePath, 'utf8')
  for (const [table, cols] of Object.entries({
    gates: ['id', 'kind', 'worktree', 'status', 'plan', 'created_at', 'resolved_at'],
    rooms: ['id', 'status', 'worktree', 'feature', 'repo', 'created_at'],
  })) {
    const tableDdl = extractTable(ddl, table)
    if (!tableDdl) {
      issues.push(`kit migrations thiếu CREATE TABLE ${table}`)
      continue
    }
    for (const col of cols) {
      if (!new RegExp(`(\\(|,\\s*|\\n\\s*)${col}\\b`, 'i').test(tableDdl)) {
        issues.push(`kit ${table} mất cột portal '${col}'`)
      }
    }
  }
  if (orchDb) {
    try {
      const cols = orchDb
        .prepare('SELECT name FROM pragma_table_info(?)')
        .all('dispatch_contexts')
        .map((r) => r.name)
      for (const col of ['id', 'task_id', 'assignee_handle', 'status', 'dispatched_at', 'completed_at']) {
        if (!cols.includes(col)) {
          issues.push(`harness dispatch_contexts mất cột portal '${col}'`)
        }
      }
    } catch {
      issues.push('harness dispatch_contexts đọc lỗi (schema lệch cặp phiên bản?)')
    }
  }
  if (issues.length) {
    throw new Error(`schema pair FAIL (kit↔harness): ${issues.join('; ')}`)
  }
  return true
}

function extractTable(sql, table) {
  const re = new RegExp(`CREATE TABLE (IF NOT EXISTS )?${table}\\s*\\(([^;]+);`, 'i')
  const m = re.exec(sql)
  return m ? m[0] : null
}

/** ASSERT 5 (tk_b80c956d4c / G3) — orphan DAG detect: task orchestration
 *  ready/dispatched/pending còn treo dưới ticket portal đã cancelled/failed
 *  (pattern thật: portal PG cancel không cascade sang orchestration wakii-side
 *  — orphan tích tụ câm sau 502 timeout). REPORT-ONLY: assert BÁO danh sách
 *  orphan thay vì câm — KHÔNG tự mutate/dọn; job dọn (nếu có) phải qua
 *  destructive guard chuẩn (dry-run + backup + scoped + re-verify). */
const ORPHAN_TASK_STATUSES = new Set(['ready', 'dispatched', 'pending'])
const ORPHAN_TICKET_STATUSES = new Set(['cancelled', 'failed'])

export function findOrphanDagTasks(orchTasks, cancelledTickets) {
  const dead = new Map(
    (cancelledTickets || [])
      .filter((t) => ORPHAN_TICKET_STATUSES.has(String(t.status || '').toLowerCase()))
      .map((t) => [String(t.id), String(t.status || '').toLowerCase()])
  )
  const orphans = []
  for (const task of orchTasks || []) {
    const status = String(task.status || '').toLowerCase()
    if (!ORPHAN_TASK_STATUSES.has(status)) {
      continue
    }
    const m = /^(tk_[A-Za-z0-9_-]+)\//.exec(String(task.task_title || task.title || ''))
    if (!m) {
      continue
    }
    const ticketStatus = dead.get(m[1])
    if (ticketStatus) {
      orphans.push({ ticket: m[1], ticketStatus, taskId: task.id, taskStatus: status, title: task.task_title || task.title })
    }
  }
  return orphans
}

export function assertNoOrphanDag(orchTasks, cancelledTickets) {
  const orphans = findOrphanDagTasks(orchTasks, cancelledTickets)
  if (orphans.length) {
    const lines = orphans
      .map((o) => `  ${o.ticket} (${o.ticketStatus}) ← task ${o.taskId} [${o.taskStatus}] ${o.title}`)
      .join('\n')
    throw new Error(
      `orphan DAG detect FAIL — ${orphans.length} task treo dưới ticket đã cancel/failed (portal PG không cascade orchestration):\n${lines}\n` +
      'report-only: KHÔNG tự dọn ở đây — dọn qua destructive guard chuẩn (dry-run + backup + scoped + re-verify)'
    )
  }
  return { orphans: [], checked: (orchTasks || []).length }
}

/** ASSERT 6 (P0-DUALDB tk_f6c40aaa35) — api/FE cấm đọc/trích trạng thái từ
 *  team-chat.db: state PHẢI derive từ orchestration.db (luật 1). team-chat.db
 *  chỉ còn vai trò messages/rooms/events. Quét nguồn api/FE: câu lệnh
 *  SELECT/UPDATE truy bảng state (gates/tickets/workers status) → FAIL liệt
 *  kê từng chỗ. Whitelist: tên bảng messages/rooms/events chỉ log. */
const TEAMCHAT_STATUS_TABLE_RE = /\b(FROM|UPDATE|JOIN)\s+(?:gates|tickets|workers)\b/i

export function assertNoTeamChatStatusReads(sources) {
  const offenders = []
  for (const [file, src] of Object.entries(sources || {})) {
    const lines = String(src).split('\n')
    lines.forEach((line, i) => {
      if (line.includes('guardrail-ignore') || line.includes('P0-allow') || line.trim().startsWith('//')) {
        return
      }
      if (TEAMCHAT_STATUS_TABLE_RE.test(line)) {
        offenders.push(`${file}:${i + 1}: ${line.trim().slice(0, 100)}`)
      }
    })
  }
  if (offenders.length) {
    throw new Error(
      `team-chat status read FAIL — ${offenders.length} chỗ api/FE đọc trạng thái từ team-chat.db (luật 1: state derive từ orchestration.db):\n${offenders.map((o) => `  ${o}`).join('\n')}`
    )
  }
  return { offenders: [], checked: Object.keys(sources || {}).length }
}
