// render.ts — fake renderer: render thật (engine + upload MinIO) lands sau trong epic;
// hiện tại job settle gần-tức-thời thành `done` với object_key theo quy ước
// `pdf/<kind>/<id>.pdf` — đủ để contract 202 chạy trọn vòng đời qua API (pattern
// ai-grading-svc: startJob + fake provider). Fire-and-forget — lỗi render không
// giết request 202, chỉ log (job kẹt queued sẽ được worker thật xử lý sau).
import type { PdfJobRecord, PdfJobsRepo } from './repo.js';

/** Logger tối thiểu — cấu trúc pino match được, dễ inject trong test. */
export interface LogLike {
  error(obj: unknown, msg: string): void;
}

/** Quy ước object key — 1 chỗ duy nhất (repo.pg lưu y nguyên chuỗi này). */
export function objectKeyFor(job: Pick<PdfJobRecord, 'id' | 'kind'>): string {
  return `pdf/${job.kind}/${job.id}.pdf`;
}

export function startRender(
  repo: PdfJobsRepo,
  job: PdfJobRecord,
  opts: { delayMs?: number; log?: LogLike } = {},
): void {
  const startedAt = Date.now();
  void new Promise((resolve) => setTimeout(resolve, opts.delayMs ?? 0))
    .then(async () => {
      const renderMs = Math.max(0, Date.now() - startedAt);
      const updated = await repo.markDone(job.id, objectKeyFor(job), renderMs);
      if (!updated && opts.log) opts.log.error({ jobId: job.id }, 'render settle: job không còn tồn tại');
    })
    .catch((err: Error) => {
      if (opts.log) opts.log.error({ jobId: job.id, err: err.message }, 'fake render thất bại');
    });
}
