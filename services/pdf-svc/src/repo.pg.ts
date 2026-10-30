// repo.pg.ts — pg implementation của PdfJobsRepo over `pdf.jobs`
// (contracts/db/pdf-svc-schema.sql — canonical DDL; migration lúc boot tạo bảng).
// Table identifier đến từ generation và được assert safe-charset — identifier là
// phần duy nhất được interpolate (SQL identifier không bind được thành parameter),
// values luôn bind. payload đi qua $::jsonb (stringify tường minh — không dựa vào
// driver), đọc ra pg đã parse thành object.
import type { Pool, PoolClient } from 'pg';
import type { PdfJobRecord, PdfJobsRepo } from './repo.js';

interface JobRow {
  id: string;
  kind: string;
  payload: unknown;
  status: string;
  object_key: string | null;
  render_ms: number | null;
  created_at: Date | string;
  finished_at: Date | string | null;
}

function toJob(row: JobRow): PdfJobRecord {
  return {
    id: row.id,
    kind: row.kind,
    payload: (row.payload ?? {}) as Record<string, unknown>,
    status: row.status as PdfJobRecord['status'],
    objectKey: row.object_key,
    renderMs: row.render_ms,
    createdAt: new Date(row.created_at).toISOString(),
    finishedAt: row.finished_at ? new Date(row.finished_at).toISOString() : null,
  };
}

const COLS =
  'id, kind, payload, status, object_key "objectKey", render_ms "renderMs", ' +
  'created_at "createdAt", finished_at "finishedAt"';

export class PgJobsRepo implements PdfJobsRepo {
  private readonly pool: Pool;
  private readonly table: string;

  constructor(pool: Pool, table: string) {
    // identifier guard — tên bảng đến từ wiring, assert để chắc chắn
    if (!/^[a-z0-9_]+(\.[a-z0-9_]+)?$/.test(table)) {
      throw new Error('invalid table identifier: ' + table);
    }
    this.pool = pool;
    this.table = table;
  }

  async enqueue(kind: string, payload: Record<string, unknown>): Promise<PdfJobRecord> {
    const rows = await this.pool.query<JobRow>(
      'INSERT INTO ' + this.table + ' (kind, payload) VALUES ($1, $2::jsonb) ' +
        'RETURNING ' + COLS,
      [kind, JSON.stringify(payload)],
    );
    return toJob(rows.rows[0]);
  }

  async get(id: string): Promise<PdfJobRecord | null> {
    const rows = await this.pool.query<JobRow>('SELECT ' + COLS + ' FROM ' + this.table + ' WHERE id = $1', [id]);
    return rows.rows[0] ? toJob(rows.rows[0]) : null;
  }

  async markDone(id: string, objectKey: string, renderMs: number): Promise<PdfJobRecord | null> {
    const rows = await this.pool.query<JobRow>(
      'UPDATE ' + this.table + " SET status = 'done', object_key = $2, render_ms = $3, finished_at = now() " +
        'WHERE id = $1 RETURNING ' + COLS,
      [id, objectKey, renderMs],
    );
    return rows.rows[0] ? toJob(rows.rows[0]) : null;
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }
}

/** Exported for shutdown paths that need the raw pool/client. */
export type { PoolClient };
