// repo.ts — repository contract của domain pdf render: bảng pdf.jobs. Contract-first:
// canonical DDL contracts/db/pdf-svc-schema.sql + migration services/pdf-svc/migrations/
// (pattern node-svc) là nguồn sự thật; route layer chỉ phụ thuộc interface này → unit
// tests inject in-memory fake (pattern node-svc / ai-grading-svc / report-svc).

/** Vòng đời job: queued → done | failed (CHECK ở DDL khớp đúng bộ này). */
export type PdfJobStatus = 'queued' | 'done' | 'failed';

export interface PdfJobRecord {
  /** uuid — DB sinh (DEFAULT gen_random_uuid()). */
  id: string;
  /** Loại tài liệu cần render — free-form ngắn (contract: minLength 1, maxLength 50). */
  kind: string;
  /** Tham số render per-kind (jsonb object) — pdf-svc không hiểu sâu nội dung. */
  payload: Record<string, unknown>;
  status: PdfJobStatus;
  /** Object key trong object-store (MinIO sau) — null cho tới khi done. */
  objectKey: string | null;
  /** Ms đo được của lần render — null cho tới khi done. */
  renderMs: number | null;
  /** ISO-8601 UTC. */
  createdAt: string;
  /** ISO-8601 UTC — set khi job rời queued. */
  finishedAt: string | null;
}

export interface PdfJobsRepo {
  /** Tạo job ở trạng thái queued. */
  enqueue(kind: string, payload: Record<string, unknown>): Promise<PdfJobRecord>;
  /** Đọc 1 job theo id — null khi không tồn tại. */
  get(id: string): Promise<PdfJobRecord | null>;
  /** Renderer gọi khi render xong: status done + object_key + render_ms + finished_at.
   *  Job đã biến mất → null (không revive). */
  markDone(id: string, objectKey: string, renderMs: number): Promise<PdfJobRecord | null>;
  /** Readiness probe — SELECT 1 (conventions/02 rule 2). */
  ping(): Promise<void>;
}
