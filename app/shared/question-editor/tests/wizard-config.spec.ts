// WizardConfig contract — brief S3a-T3 Step 1: type literal là hợp đồng mà
// MỌI legacy type đã implement (deep-read §3.9). Test khóa: 4 bước api bắt
// buộc, market prop-only, queue cần importStatus, review required cần
// submitReview+approve (ADR-0019).
import { describe, expect, it } from 'vitest';

import {
  defaultStepsFor,
  IELTS_READING_CONFIG,
  parseWizardConfig,
  WizardConfigSchema,
} from '../src/wizard-config';

describe('wizard-config', () => {
  it('parse config tối thiểu (4 api bắt buộc, không mở rộng)', () => {
    const cfg = parseWizardConfig({
      steps: ['basicInfo', 'content', 'preview', 'publishFor'],
      contentEditor: 'flat',
      api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
    });
    // defaults áp: reviewMode required, excelImportMode validate
    expect(cfg.reviewMode).toBe('required');
    expect(cfg.excelImportMode).toBe('validate');
  });

  it('market là prop tuỳ chọn (legacy MarketEnum — 1 component set, 3 props)', () => {
    for (const market of ['DOL', 'GLOBAL', 'CHINA']) {
      expect(() =>
        WizardConfigSchema.parse({
          steps: ['basicInfo'],
          contentEditor: 'flat',
          market,
          api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
        }),
      ).not.toThrow();
    }
    expect(() =>
      WizardConfigSchema.parse({
        steps: ['basicInfo'],
        contentEditor: 'flat',
        market: 'JAPAN',
        api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
      }),
    ).toThrow();
  });

  it('từ chối steps trùng + contentEditor lạ + thiếu api', () => {
    expect(() =>
      WizardConfigSchema.parse({
        steps: ['basicInfo', 'basicInfo'],
        contentEditor: 'flat',
        api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
      }),
    ).toThrow(/steps không được trùng/);
    expect(() =>
      WizardConfigSchema.parse({
        steps: ['basicInfo'],
        contentEditor: 'magic',
        api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
      }),
    ).toThrow();
    expect(() =>
      WizardConfigSchema.parse({ steps: ['basicInfo'], contentEditor: 'flat', api: {} }),
    ).toThrow();
  });

  it("excelImportMode 'queue' yêu cầu api.importStatus", () => {
    expect(() =>
      WizardConfigSchema.parse({
        steps: ['basicInfo', 'excelImport'],
        contentEditor: 'flat',
        excelImportMode: 'queue',
        api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
      }),
    ).toThrow(/importStatus/);
  });

  it("reviewMode KHÔNG ép URL governance ở schema (transport in-memory không cần) — HTTP api enforce lúc gọi", () => {
    // config tối thiểu không có submitReview/approve vẫn parse OK
    expect(() =>
      parseWizardConfig({
        steps: ['basicInfo'],
        contentEditor: 'flat',
        api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
      }),
    ).not.toThrow();
    // legacy-import hợp lệ như thường
    expect(() =>
      parseWizardConfig({
        steps: ['basicInfo', 'preview', 'publishFor'],
        contentEditor: 'flat',
        reviewMode: 'legacy-import',
        api: { create: '/c', update: '/u', publish: '/p', detail: '/d' },
      }),
    ).not.toThrow();
  });

  it('defaultStepsFor — Simulation B: ielts reading = [basicInfo, content, preview, publishFor]', () => {
    expect(defaultStepsFor({})).toEqual(['basicInfo', 'content', 'preview', 'publishFor']);
    expect(defaultStepsFor({ hasImport: true })).toEqual([
      'basicInfo',
      'excelImport',
      'content',
      'preview',
      'publishFor',
    ]);
    expect(defaultStepsFor({ pickExisting: true })).toEqual([
      'basicInfo',
      'selectExisting',
      'preview',
      'publishFor',
    ]);
  });

  it('IELTS_READING_CONFIG hợp lệ — contentEditor section, market DOL, review required', () => {
    const cfg = parseWizardConfig(IELTS_READING_CONFIG);
    expect(cfg.contentEditor).toBe('section');
    expect(cfg.market).toBe('DOL');
    expect(cfg.reviewMode).toBe('required');
    expect(cfg.steps).toContain('excelImport');
    expect(cfg.autosaveMs).toBe(15_000);
  });
});
