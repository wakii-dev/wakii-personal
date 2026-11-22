// repo.pg.ts — pg implementation of ReportRepo over the domain tables
// (report_svc.fact_attempts + report_svc.rollup_daily — contracts/db/report-svc-schema.sql).
// Table identifiers come from generation and are asserted to a safe charset —
// identifiers are interpolated (SQL identifiers cannot be bound as parameters),
// values always are. Ingest = ONE transaction: fact insert (ON CONFLICT DO
// NOTHING = idempotency) + that day's rollup refresh (recompute-from-facts —
// no incremental drift); commit AFTER both writes.
import type { Pool, PoolClient } from 'pg';
import type { AttemptFactInput, DailyKpis, IngestResult, ReportRepo } from './repo.js';
import { emptyKpis, utcDay } from './repo.js';

interface RollupRow {
  day: string;
  attempts: string;
  unique_users: string;
  completed_attempts: string;
  score_sum: string | null;
  score_count: string;
  passed_count: string;
  duration_sum: string | null;
  duration_count: string;
}

function toKpis(row: RollupRow): DailyKpis {
  const scoreCount = Number(row.score_count);
  const completed = Number(row.completed_attempts);
  const durationCount = Number(row.duration_count);
  return {
    day: row.day,
    attempts: Number(row.attempts),
    uniqueUsers: Number(row.unique_users),
    completedAttempts: completed,
    avgScore: scoreCount > 0 ? Number(row.score_sum) / scoreCount : null,
    passRate: completed > 0 ? Number(row.passed_count) / completed : null,
    avgDurationMs: durationCount > 0 ? Number(row.duration_sum) / durationCount : null,
  };
}

export class PgReportRepo implements ReportRepo {
  private readonly pool: Pool;
  private readonly factTable: string;
  private readonly rollupTable: string;

  constructor(pool: Pool, factTable: string, rollupTable: string) {
    for (const t of [factTable, rollupTable]) {
      if (!/^[a-z0-9_]+(\.[a-z0-9_]+)?$/.test(t)) throw new Error('invalid table identifier: ' + t);
    }
    this.pool = pool;
    this.factTable = factTable;
    this.rollupTable = rollupTable;
  }

  async ingest(fact: AttemptFactInput): Promise<IngestResult> {
    // day bucket derives HERE (same rule as MemoryReportRepo) — route never does date math
    const day = utcDay(fact.occurredAt);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const ins = await client.query(
        'INSERT INTO ' +
          this.factTable +
          ' (event_id, attempt_id, user_id, test_id, vertical, status, score, passed, duration_ms, occurred_at, day) ' +
          'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11::date) ' +
          'ON CONFLICT (event_id) DO NOTHING RETURNING event_id',
        [
          fact.eventId,
          fact.attemptId,
          fact.userId,
          fact.testId,
          fact.vertical,
          fact.status,
          fact.score,
          fact.passed,
          fact.durationMs,
          fact.occurredAt,
          day,
        ],
      );
      if ((ins.rowCount ?? 0) === 0) {
        // duplicate eventId — first write wins; report the day the fact landed in
        const dup = await client.query<{ day: string }>('SELECT day::text AS day FROM ' + this.factTable + ' WHERE event_id = $1', [
          fact.eventId,
        ]);
        await client.query('COMMIT');
        return { accepted: false, day: dup.rows[0].day };
      }
      // Refresh the day's rollup from the facts (aggregate truth, not increments).
      await client.query(
        'INSERT INTO ' +
          this.rollupTable +
          ' (day, attempts, unique_users, completed_attempts, score_sum, score_count, passed_count, duration_sum, duration_count, updated_at) ' +
          'SELECT $1::date, count(*), count(DISTINCT user_id), ' +
          "count(*) FILTER (WHERE status = 'completed'), " +
          'coalesce(sum(score), 0), count(score), ' +
          "count(*) FILTER (WHERE passed = true), " +
          'coalesce(sum(duration_ms), 0), count(duration_ms) ' +
          'FROM ' +
          this.factTable +
          ' WHERE day = $1::date ' +
          'ON CONFLICT (day) DO UPDATE SET attempts = EXCLUDED.attempts, unique_users = EXCLUDED.unique_users, ' +
          'completed_attempts = EXCLUDED.completed_attempts, score_sum = EXCLUDED.score_sum, score_count = EXCLUDED.score_count, ' +
          'passed_count = EXCLUDED.passed_count, duration_sum = EXCLUDED.duration_sum, duration_count = EXCLUDED.duration_count, ' +
          'updated_at = now()',
        [day],
      );
      await client.query('COMMIT');
      return { accepted: true, day };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async kpisForDay(day: string): Promise<DailyKpis> {
    const rows = await this.pool.query<RollupRow>(
      'SELECT day::text AS day, attempts, unique_users, completed_attempts, score_sum, score_count, ' +
        'passed_count, duration_sum, duration_count FROM ' +
        this.rollupTable +
        ' WHERE day = $1::date',
      [day],
    );
    return rows.rows[0] ? toKpis(rows.rows[0]) : emptyKpis(day);
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }
}

/** Exported for shutdown paths that need the raw pool/client. */
export type { PoolClient };
