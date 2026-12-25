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
