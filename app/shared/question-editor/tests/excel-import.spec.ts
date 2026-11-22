// Excel import — S3a-T3 Step 2. Khóa CẢ HAI hành vi legacy sau config:
//   k10  = runValidateImport — 1 lỗi client → api KHÔNG bao giờ được gọi;
//   g12  = runQueueImport — upload → poll tới done|failed (S0.5 drift,
//          artifact characterization/artifacts/drift-findings.md; ADR-0019).
import { describe, expect, it, vi } from 'vitest';

import {
  detectDelimiter,
  parseDelimited,
  parseOptionsCell,
  runQueueImport,
  runValidateImport,
  validateImport,
  type ExcelImportApi,
  type ImportJob,
} from '../src/excel-import';

const GOOD_CSV = [
  'type,content,options,correctAnswer,hint',
  'QuestionTypeEnum.SINGLE_ANSWER,"Capital of France is ___",A:Paris|B:London|C:Berlin,A,quốc gia châu Âu',
  'QuestionTypeEnum.TFN_ANSWER,"The Earth is flat.",,true,',
].join('\n');

function okApi(): ExcelImportApi & { importExcel: ReturnType<typeof vi.fn> } {
  return {
    importExcel: vi.fn(async ({ rows }: { rows: unknown[] }) => ({
      jobId: 'job-1',
      status: 'done' as const,
      imported: (rows as unknown[]).length,
    })),
    importStatus: vi.fn(),
  };
}

describe('parser', () => {
  it('detectDelimiter: tab > ; > ,', () => {
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(detectDelimiter('a;b;c')).toBe(';');
    expect(detectDelimiter('a,b,c')).toBe(',');
    expect(detectDelimiter('abc')).toBe(',');
  });

  it('parseDelimited: quote + comma trong cell + CRLF', () => {
    const rows = parseDelimited('a,"b,c"\r\n"d""e",f\r\n');
    expect(rows).toEqual([
      ['a', 'b,c'],
      ['d"e', 'f'],
    ]);
  });

  it('parseOptionsCell: key:tự gán khi thiếu', () => {
    expect(parseOptionsCell('A:Paris|B:London')).toEqual([
      { key: 'A', content: 'Paris' },
      { key: 'B', content: 'London' },
    ]);
    expect(parseOptionsCell('Paris|London')).toEqual([
      { key: 'A', content: 'Paris' },
      { key: 'B', content: 'London' },
    ]);
  });
});

describe('validate (k10 — inline)', () => {
  it('CSV sạch → ok + payloads qua QuestionUnionSchema', () => {
    const res = validateImport(GOOD_CSV);
    expect(res.ok).toBe(true);
    expect(res.payloads).toHaveLength(2);
  });

  it('type lạ → lỗi có số row; single-choice 2 đáp án → lỗi', () => {
    const bad = [
      'type,content,options,correctAnswer',
      'QuestionTypeEnum.NOT_A_TYPE,x,,',
      'QuestionTypeEnum.SINGLE_ANSWER,y,A:a|B:b,A|B',
    ].join('\n');
    const res = validateImport(bad);
    expect(res.ok).toBe(false);
    expect(res.errors?.map((e) => e.row)).toEqual([2, 3]);
    expect(res.payloads).toBeUndefined();
  });

  it('runValidateImport: có lỗi → API KHÔNG được gọi (k10 semantics)', async () => {
    const api = okApi();
    const res = await runValidateImport(api, 'type,content\nBAD,x');
    expect(res.ok).toBe(false);
    expect(api.importExcel).not.toHaveBeenCalled();
  });

  it('runValidateImport: sạch → import 1 lần, trả imported count', async () => {
    const api = okApi();
    const res = await runValidateImport(api, GOOD_CSV);
    expect(res.ok).toBe(true);
    expect(res.imported).toBe(2);
    expect(api.importExcel).toHaveBeenCalledTimes(1);
    expect(api.importExcel.mock.calls[0][0]).toMatchObject({ mode: 'validate' });
  });
});

describe('queue (g12 — upload + poll)', () => {
  function queuedApi(states: ImportJob[]): ExcelImportApi & { importExcel: ReturnType<typeof vi.fn>; importStatus: ReturnType<typeof vi.fn> } {
    let call = 0;
    return {
      importExcel: vi.fn(async () => states[0]),
      importStatus: vi.fn(async () => {
        call += 1;
        return states[Math.min(call, states.length - 1)];
      }),
    };
  }

  it('upload → poll queued → done (imported count từ job cuối)', async () => {
    const api = queuedApi([
      { jobId: 'job-9', status: 'queued' },
      { jobId: 'job-9', status: 'processing' },
      { jobId: 'job-9', status: 'done', imported: 5 },
    ]);
    const res = await runQueueImport(api, GOOD_CSV, { intervalMs: 1 });
    expect(res).toMatchObject({ mode: 'queue', ok: true, imported: 5 });
    expect(api.importExcel).toHaveBeenCalledTimes(1);
    expect(api.importStatus).toHaveBeenCalledWith('job-9');
  });

  it('job failed → lỗi surface từ server (server là bên validate)', async () => {
    const api = queuedApi([
      { jobId: 'job-9', status: 'queued' },
      { jobId: 'job-9', status: 'failed', errors: [{ row: 3, message: 'sai format' }] },
    ]);
    const res = await runQueueImport(api, GOOD_CSV, { intervalMs: 1 });
    expect(res.ok).toBe(false);
    expect(res.errors?.[0]).toEqual({ row: 3, message: 'sai format' });
  });

  it('header sai → chặn client (không có gì để queue)', async () => {
    const api = queuedApi([{ jobId: 'j', status: 'done', imported: 0 }]);
    const res = await runQueueImport(api, 'lorem,ipsum\n1,2', { intervalMs: 1 });
    expect(res.ok).toBe(false);
    expect(api.importExcel).not.toHaveBeenCalled();
  });
});
