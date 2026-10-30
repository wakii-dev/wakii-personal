// forms.cache.ts — active test forms pre-warmed in memory (master plan
// Appendix C: "in-memory cache of ACTIVE test forms (start-herd killer)").
// Start-herd: 10k login + form fetch trong ~60s — KHÔNG cache thì mỗi fetch
// đập thẳng vào upstream (DB/question bank). Single-flight: N request đồng thời
// cho cùng formId → đúng 1 lần lên upstream (promise chia sẻ); negative result
// KHÔNG cache (form có thể được publish sau). Prewarm lúc boot cho active forms.
import type { MockForm } from './forms.data.js';

export type FormLoader = (formId: string) => Promise<MockForm | null>;

export interface FormCacheStats {
  entries: number;
}

export class FormCache {
  private readonly entries = new Map<string, Promise<MockForm | null>>();

  constructor(private readonly loader: FormLoader) {}

  /** Prewarm active forms lúc boot (gọi trước listen). */
  async prewarm(formIds: string[]): Promise<void> {
    await Promise.all(formIds.map((id) => this.get(id)));
  }

  /**
   * Single-flight get: đồng thời 200 caller cùng formId → loader chạy ĐÚNG 1
   * lần (test khóa hành vi — Appendix C cache-loader test). Loader trả null →
   * không cache negative, xóa entry để lần sau thử lại.
   */
  async get(formId: string): Promise<MockForm | null> {
    const existing = this.entries.get(formId);
    if (existing) return existing;
    const flight = this.loader(formId)
      .then((form) => {
        if (form === null) this.entries.delete(formId); // negative — không cache
        return form;
      })
      .catch((err) => {
        this.entries.delete(formId); // loader fail — lần sau retry
        throw err;
      });
    this.entries.set(formId, flight);
    return flight;
  }

  /** Đổi form (publish mới) — đăng ký lại loader cho lần get kế. */
  invalidate(formId: string): void {
    this.entries.delete(formId);
  }

  stats(): FormCacheStats {
    return { entries: this.entries.size };
  }
}
