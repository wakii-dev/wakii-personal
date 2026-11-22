// forms.cache.test.ts — start-herd cache (Appendix C): 200 concurrent form
// fetches → ĐÚNG 1 upstream call (single-flight); prewarm → 0 upstream; negative
// không cache; invalidate buộc load lại.
import { describe, expect, it, vi } from 'vitest';
import { FormCache } from './forms.cache.js';
import { MOCK_FORM_IELTS, MOCK_FORMS, findForm } from './forms.data.js';

function countingLoader() {
  const calls: string[] = [];
  const loader = vi.fn(async (formId: string) => {
    calls.push(formId);
    return findForm(formId) ?? null;
  });
  return { loader, calls };
}

describe('FormCache — single-flight (Appendix C cache-loader test)', () => {
  it('200 concurrent get() cùng formId → loader chạy ĐÚNG 1 lần, cả 200 nhận cùng form', async () => {
    const { loader, calls } = countingLoader();
    // loader chờ 5ms để cả 200 get() chồng lên CÙNG flight trước khi resolve
    const slowLoader = vi.fn(async (formId: string) => {
      await new Promise<void>((r) => setTimeout(r, 5));
      return loader(formId);
    });
    const cache = new FormCache(slowLoader);

    const results = await Promise.all(Array.from({ length: 200 }, () => cache.get(MOCK_FORM_IELTS.id)));
    expect(slowLoader).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([MOCK_FORM_IELTS.id]);
    for (const form of results) {
      expect(form?.id).toBe(MOCK_FORM_IELTS.id);
    }
  });

  it('prewarm active forms → get() sau đó KHÔNG đụng upstream nữa', async () => {
    const { loader } = countingLoader();
    const cache = new FormCache(loader);
    await cache.prewarm(MOCK_FORMS.map((f) => f.id));
    expect(loader).toHaveBeenCalledTimes(MOCK_FORMS.length);

    await Promise.all(MOCK_FORMS.map((f) => cache.get(f.id)));
    expect(loader).toHaveBeenCalledTimes(MOCK_FORMS.length); // không tăng
  });

  it('loader null (form lạ) → KHÔNG cache negative — lần sau thử lại upstream', async () => {
    const { loader } = countingLoader();
    const cache = new FormCache(loader);
    const miss = await cache.get('form-khong-ton-tai');
    expect(miss).toBeNull();
    expect(await cache.get('form-khong-ton-tai')).toBeNull();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate → lần get kế load lại từ upstream', async () => {
    const { loader } = countingLoader();
    const cache = new FormCache(loader);
    await cache.get(MOCK_FORM_IELTS.id);
    cache.invalidate(MOCK_FORM_IELTS.id);
    await cache.get(MOCK_FORM_IELTS.id);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('loader throw → promise không treo, lỗi ném ra + entry bị xả (retry được)', async () => {
    let fail = true;
    const cache = new FormCache(async () => {
      if (fail) throw new Error('upstream down');
      return MOCK_FORM_IELTS;
    });
    await expect(cache.get(MOCK_FORM_IELTS.id)).rejects.toThrow('upstream down');
    fail = false;
    const form = await cache.get(MOCK_FORM_IELTS.id);
    expect(form?.id).toBe(MOCK_FORM_IELTS.id);
  });
});
