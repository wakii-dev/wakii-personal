// repo.ts — repository contract for the reporting domain: attempt facts
// (fact_attempts) + daily aggregates (rollup_daily). The route layer depends ONLY
// on this interface → unit tests inject an in-memory fake (pattern node-svc /
// ai-grading-svc). Contract-first: contracts/openapi/report-svc.yaml +
// contracts/db/report-svc-schema.sql are the source of truth.

/** Terminal state of an attempt outcome fact. */
export type AttemptStatus = 'completed' | 'abandoned';

/** Attempt-fact input — grain: 1 row per attempt outcome, dedupe key = eventId. */
export interface AttemptFactInput {
  /** UUIDv4 — the learner-behavior envelope id (contracts/events/learner-behavior-events.md): khóa idempotency. */
  eventId: string;
  attemptId: string;
  userId: string;
  testId: string | null;
  vertical: string | null;
  status: AttemptStatus;
  score: number | null;
  passed: boolean | null;
  durationMs: number | null;
  /** ISO date-time (UTC-anchored). */
  occurredAt: string;
}

export interface AttemptFact extends AttemptFactInput {
  /** UTC bucket YYYY-MM-DD derived from occurredAt — the rollup key. */
  day: string;
}

export interface IngestResult {
  /** true = new fact stored; false = duplicate eventId (idempotent no-op, no double count). */
  accepted: boolean;
  day: string;
}

export interface DailyKpis {
  day: string;
  attempts: number;
  uniqueUsers: number;
  completedAttempts: number;
  /** avg score over facts with a score — null when none. */
  avgScore: number | null;
  /** passedCount / completedAttempts — null when no completed attempts. */
  passRate: number | null;
  /** avg durationMs over facts with a duration — null when none. */
  avgDurationMs: number | null;
}

export interface ReportRepo {
  /** Idempotent ingest — same eventId never double counts (pg: 1 tx: fact insert + day rollup refresh). */
  ingest(fact: AttemptFactInput): Promise<IngestResult>;
  /** KPIs for a UTC day — zero-shaped when the day has no facts (route never 404s). */
  kpisForDay(day: string): Promise<DailyKpis>;
  /** Readiness probe — SELECT 1 (conventions/02 rule 2). */
  ping(): Promise<void>;
}

/** UTC day bucket of an ISO date-time — the ONLY place day math happens (TZ-safe: no local timezone). */
export function utcDay(isoDateTime: string): string {
  return new Date(isoDateTime).toISOString().slice(0, 10);
}

/** Zero-shaped KPI row — empty day never 404s (GET /report/v1/kpis contract). */
export function emptyKpis(day: string): DailyKpis {
  return { day, attempts: 0, uniqueUsers: 0, completedAttempts: 0, avgScore: null, passRate: null, avgDurationMs: null };
}

/** Pure aggregate over facts of one day — memory impl + tests; the pg impl mirrors it in SQL. */
export function rollupDay(facts: AttemptFact[], day: string): DailyKpis {
  if (facts.length === 0) return emptyKpis(day);
  const users = new Set(facts.map((f) => f.userId));
  const completed = facts.filter((f) => f.status === 'completed');
  const scored = facts.filter((f) => f.score !== null);
  const timed = facts.filter((f) => f.durationMs !== null);
  return {
    day,
    attempts: facts.length,
    uniqueUsers: users.size,
    completedAttempts: completed.length,
    avgScore: scored.length > 0 ? scored.reduce((s, f) => s + (f.score ?? 0), 0) / scored.length : null,
    passRate: completed.length > 0 ? completed.filter((f) => f.passed === true).length / completed.length : null,
    avgDurationMs: timed.length > 0 ? timed.reduce((s, f) => s + (f.durationMs ?? 0), 0) / timed.length : null,
  };
}
