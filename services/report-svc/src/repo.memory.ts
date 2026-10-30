// repo.memory.ts — in-memory ReportRepo: the shape of the unit-test fake AND the
// fallback when no database is wired. Same idempotency semantics as PgReportRepo
// (first write wins on eventId; KPIs recomputed from facts on read).
import type { AttemptFact, AttemptFactInput, DailyKpis, IngestResult, ReportRepo } from './repo.js';
import { rollupDay, utcDay } from './repo.js';

export class MemoryReportRepo implements ReportRepo {
  private readonly facts = new Map<string, AttemptFact>();

  async ingest(fact: AttemptFactInput): Promise<IngestResult> {
    const existing = this.facts.get(fact.eventId);
    if (existing) return { accepted: false, day: existing.day };
    const stored: AttemptFact = { ...fact, day: utcDay(fact.occurredAt) };
    this.facts.set(stored.eventId, stored);
    return { accepted: true, day: stored.day };
  }

  async kpisForDay(day: string): Promise<DailyKpis> {
    const ofDay = [...this.facts.values()].filter((f) => f.day === day);
    return rollupDay(ofDay, day);
  }

  async ping(): Promise<void> {
    // no dependency — keep in sync with real deps once they land (rule 2)
  }
}
