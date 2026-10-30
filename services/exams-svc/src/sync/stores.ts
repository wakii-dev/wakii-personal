// stores.ts — Drizzle store cho sync surface (S3a T6): mirror log +
// reconciliation results + counts/samples. Port pattern db/repo.pg.ts — inject
// NodePgDatabase → unit-test không cần DB (logic phẳng, SQL chuẩn drizzle).
import { desc, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  attempts,
  legacyMirrorLog,
  reconciliationResults,
  results,
} from '../db/schema.js';
import type { ReconciliationResult } from './reconciliation.js';
import type { NewAttemptSample } from './reconciliation.js';

export class DrizzleSyncStore {
  constructor(private readonly db: NodePgDatabase) {}

  /** Mirror OK — idempotent theo attempt (replay không double-log). */
  async recordMirrored(attemptId: string, submissionId: string): Promise<void> {
    await this.db
      .insert(legacyMirrorLog)
      .values({ attemptId, submissionId })
      .onConflictDoNothing({ target: legacyMirrorLog.attemptId });
  }

  async insertReconciliationResult(row: ReconciliationResult): Promise<void> {
    await this.db.insert(reconciliationResults).values({
      id: row.id,
      ranAt: new Date(row.ranAt),
      status: row.status,
      attemptsNew: row.counts.attempts?.new ?? null,
      attemptsLegacy: row.counts.attempts?.legacy ?? null,
      resultsNew: row.counts.results?.new ?? null,
      resultsLegacy: row.counts.results?.legacy ?? null,
      sampledDiffs: row.sampledDiffs,
      details: row.details,
    });
  }

  async newCounts(): Promise<{ attempts: number; results: number }> {
    const [a] = await this.db.select({ n: sql<number>`count(*)::int` }).from(attempts);
    const [r] = await this.db.select({ n: sql<number>`count(*)::int` }).from(results);
    return { attempts: a?.n ?? 0, results: r?.n ?? 0 };
  }

  /** N attempt mới nhất (bảng cha — partition pruning không cần cho sample):
   *  raw_score qua LEFT JOIN results (attempt chưa chấm → null). */
  async recentAttempts(limit: number): Promise<NewAttemptSample[]> {
    const rows = await this.db
      .select({
        attemptId: attempts.id,
        status: attempts.status,
        submittedAt: attempts.submittedAt,
        rawScore: results.rawScore,
      })
      .from(attempts)
      .leftJoin(results, sql`${results.attemptId} = ${attempts.id}`)
      .orderBy(desc(attempts.submittedAt), desc(attempts.startedAt))
      .limit(limit);
    return rows.map((r) => ({
      attemptId: r.attemptId,
      status: r.status,
      submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
      rawScore: r.rawScore ?? null,
    }));
  }
}
