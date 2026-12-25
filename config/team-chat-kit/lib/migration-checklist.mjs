// (tk_d465e8149f / P2 Schema stability) Checklist migration team-chat.db —
// hợp đồng portal↔kit (PORTAL-CONTRACT §1 + F3): MỌI migration phải bump
// user_version (PRAGMA) theo max version, và schema cuối phải GIỮ cột portal
// đọc (deprecate rule: giữ tối thiểu 1 version trước khi xoá — xem
// docs/SCHEMA-CHANGELOG.md).
import { MIGRATIONS } from './team-db-schema.mjs'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Cột portal đọc trực tiếp (P0.1 contract) — mất cột = vỡ portal/F3. */
const PORTAL_COLUMNS = {
  gates: ['id', 'kind', 'worktree', 'status', 'plan', 'created_at', 'resolved_at'],
  messages: ['id', 'kind', 'payload', 'ts', 'room', 'sender', 'role'],
  rooms: ['id', 'status', 'worktree', 'feature', 'repo', 'created_at'],
}

/** Chạy checklist trên MIGRATIONS + source team-db.mjs. Trả {ok, issues[]}. */
export function migrationChecklist(teamDbSourcePath) {
  const issues = []

  // 1. version tuần tự 1..N, không trùng, không nhảy
  const versions = MIGRATIONS.map((m) => m.version)
  const seen = new Set()
  for (let i = 0; i < versions.length; i++) {
    const v = versions[i]
    if (seen.has(v)) {
      issues.push(`version ${v} bị trùng`)
    }
    if (v !== i + 1) {
      issues.push(`version không tuần tự: vị trí ${i + 1} có ${v}, kỳ vọng ${i + 1}`)
    }
    seen.add(v)
  }
  const latest = versions.length ? Math.max(...versions) : 0

  // 2. migrate() phải set PRAGMA user_version = latest sau loop (F3 đọc; v0 =
  //    kit chưa đánh version → portal skip — mất khả năng phát hiện schema cũ)
  const src = teamDbSourcePath
    ?? join(dirname(fileURLToPath(import.meta.url)), 'team-db.mjs')
  const code = readFileSync(src, 'utf8')
  if (!code.includes('PRAGMA user_version')) {
    issues.push('team-db.mjs migrate() chưa set PRAGMA user_version — portal assert F3 luôn skip v0')
  } else if (!code.includes('PRAGMA user_version =')) {
    issues.push('team-db.mjs có nhắc user_version nhưng không gán = latest')
  }

  // 3. schema cuối giữ cột portal — soi DDL các migration đã applied
  const finalSql = MIGRATIONS.map((m) => m.sql).join('\n')
  for (const [table, cols] of Object.entries(PORTAL_COLUMNS)) {
    const tableDdl = extractCreateTable(finalSql, table)
    if (!tableDdl) {
      issues.push(`bảng ${table} không tìm thấy CREATE TABLE trong migrations`)
      continue
    }
    for (const col of cols) {
      if (!columnInDdl(tableDdl, col)) {
        issues.push(`bảng ${table} mất cột portal '${col}' (deprecate rule: giữ 1 version trước khi xoá)`)
      }
    }
  }

  return { ok: issues.length === 0, issues, latest }
}

function extractCreateTable(sql, table) {
  const re = new RegExp(`CREATE TABLE (IF NOT EXISTS )?${table}\\s*\\(([^;]+);`, 'i')
  const m = re.exec(sql)
  return m ? m[0] : null
}

function columnInDdl(tableDdl, col) {
  // cột xuất hiện dưới dạng tên ở đầu dòng định nghĩa hoặc trong INDEX cùng khối
  const re = new RegExp(`(\\(|,\\s*|\\n\\s*)${col}\\b`, 'i')
  return re.test(tableDdl)
}
