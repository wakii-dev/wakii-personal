// repo.memory.ts — in-memory PdfJobsRepo: shape của unit-test fake (không cần DB thật).
// Cùng ngữ nghĩa với PgJobsRepo: enqueue luôn sinh job mới ở queued; markDone set
// status/objectKey/renderMs/finishedAt; job không tồn tại → null.
import type { PdfJobRecord, PdfJobsRepo } from './repo.js';

export class MemoryPdfJobsRepo implements PdfJobsRepo {
  private readonly jobs = new Map<string, PdfJobRecord>();

  async enqueue(kind: string, payload: Record<string, unknown>): Promise<PdfJobRecord> {
    const job: PdfJobRecord = {
      id: crypto.randomUUID(),
      kind,
      payload: { ...payload },
      status: 'queued',
      objectKey: null,
      renderMs: null,
      createdAt: new Date().toISOString(),
      finishedAt: null,
    };
    this.jobs.set(job.id, job);
    return job;
  }

  async get(id: string): Promise<PdfJobRecord | null> {
    return this.jobs.get(id) ?? null;
  }

  async markDone(id: string, objectKey: string, renderMs: number): Promise<PdfJobRecord | null> {
    const job = this.jobs.get(id);
    if (!job) return null;
    job.status = 'done';
    job.objectKey = objectKey;
    job.renderMs = renderMs;
    job.finishedAt = new Date().toISOString();
    return job;
  }

  async ping(): Promise<void> {
    // no dependency — keep in sync with real deps once they land (rule 2)
  }
}
