// flags.ts — cutover flags S3a T6/T7 (dual-write soak + pilot cohort widening).
//
// Master plan §16 T7 Step 1: flag `exams-remote-pilot` — cohort theo user hash:
// staff → 1% → one class → one school → vertical-wide; mỗi bước widen PHẢI qua
// error-budget check (Sentry + p95 §12.4) trước. Rollback (T7 Step 2) = flag
// off: reads quay về legacy, data consistent nhờ dual-write.
//
// DoD captain brief 2026-10-31: **flags default-off local** — mọi flag dưới đây
// mặc định ở trạng thái an toàn TRƯỚC cutover (dualWrite=false, stage=off,
// readSource=legacy). Cấu hình qua env (conventions/06); production sẽ đọc từ
// flag service — seam giữ ở interface `CutoverFlags`, không rò env vào logic.
// Nguồn sự thật vận hành: docs/runbooks/s3a-cutover.md.
import { createHash } from 'node:crypto';

/** Thang widen cohort (T7 Step 1) — thứ tự là NGHIÊM ngặt, không nhảy cóc. */
export const PILOT_STAGES = ['off', 'staff', 'one-percent', 'cohort', 'vertical'] as const;
export type PilotStage = (typeof PILOT_STAGES)[number];

/**
 * Nguồn đọc attempts trong soak: 'legacy' (mặc định — T6 Step 2 "reads still
 * legacy") → 'new' khi vertical-wide (T7 Step 2 real exam on new stack).
 * Rollback = đổi ngược → reads legacy, không mất data (mirror đã ghi legacy).
 */
export const READ_SOURCES = ['legacy', 'new'] as const;
export type ReadSource = (typeof READ_SOURCES)[number];

export interface CutoverFlags {
  /** Mirror writes sang legacy qua bridge (outbox consumer `exams-legacy-mirror`). */
  dualWrite: boolean;
  pilotStage: PilotStage;
  /** Stage 'staff' — allowlist userId (csv env). */
  pilotStaff: string[];
  /** Stage 'cohort' — membership list userId/class/school id (csv env). */
  pilotCohorts: string[];
  readSource: ReadSource;
  /** Legacy bridge (SEAM — pattern auth-bridge S2 T3; legacy doltech CHƯA có
   *  endpoint này, ADR-0008 flagged). dualWrite=true BẮT BUỘC có URL. */
  legacyBridgeUrl?: string;
  legacyBridgeToken?: string;
}

export const DEFAULT_CUTOVER_FLAGS: Readonly<CutoverFlags> = {
  dualWrite: false,
  pilotStage: 'off',
  pilotStaff: [],
  pilotCohorts: [],
  readSource: 'legacy',
};

function csv(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function bool(value: string | undefined): boolean {
  return value === 'true' || value === '1';
}

/** Fail-fast parse (conventions/06) — giá trị sai thì throw, không silent. */
export function loadCutoverFlags(source: NodeJS.ProcessEnv = process.env): CutoverFlags {
  const stageRaw = source.EXAMS_PILOT_STAGE ?? 'off';
  if (!PILOT_STAGES.includes(stageRaw as PilotStage)) {
    throw new Error(`EXAMS_PILOT_STAGE invalid: "${stageRaw}" (off|staff|one-percent|cohort|vertical)`);
  }
  const readSourceRaw = source.EXAMS_READ_SOURCE ?? 'legacy';
  if (!READ_SOURCES.includes(readSourceRaw as ReadSource)) {
    throw new Error(`EXAMS_READ_SOURCE invalid: "${readSourceRaw}" (legacy|new)`);
  }
  const legacyBridgeUrl = source.EXAMS_LEGACY_BRIDGE_URL?.trim() || undefined;
  const dualWrite = bool(source.EXAMS_DUAL_WRITE);
  if (dualWrite && !legacyBridgeUrl) {
    throw new Error('EXAMS_DUAL_WRITE=true cần EXAMS_LEGACY_BRIDGE_URL (mirror không có đích — check runbook s3a-cutover.md)');
  }
  return {
    dualWrite,
    pilotStage: stageRaw as PilotStage,
    pilotStaff: csv(source.EXAMS_PILOT_STAFF),
    pilotCohorts: csv(source.EXAMS_PILOT_COHORT),
    readSource: readSourceRaw as ReadSource,
    legacyBridgeUrl,
    legacyBridgeToken: source.EXAMS_LEGACY_BRIDGE_TOKEN?.trim() || undefined,
  };
}

/**
 * Bucket 0..9999 (basis points) theo userId — deterministic (cùng user cùng
 * bucket qua restart/deploy), phân bố đều (sha256). 1% = bucket < 100.
 */
export function pilotBucket(userId: string): number {
  const hex = createHash('sha256').update(`exams-pilot:${userId}`).digest('hex').slice(0, 8);
  return Number.parseInt(hex, 16) % 10000;
}

/** Cohort check (T7 Step 1) — stage quyết định, hash chỉ dùng cho 'one-percent'. */
export function isPilotEligible(flags: CutoverFlags, userId: string): boolean {
  switch (flags.pilotStage) {
    case 'off':
      return false;
    case 'staff':
      return flags.pilotStaff.includes(userId);
    case 'one-percent':
      return pilotBucket(userId) < 100;
    case 'cohort':
      return flags.pilotCohorts.includes(userId);
    case 'vertical':
      return true;
  }
}

/**
 * Reads của user này đến từ đâu? Chỉ vertical-wide (real exam — T7 Step 2)
 * đọc new; mọi stage trước đọc legacy (soak — T6 Step 2). Caller xử
 * readSource='legacy' mà bridge không có (dev local) → serve new + warn lớn
 * ở boot (không im lặng — pattern DATABASE_URL thiếu của env.ts).
 */
export function resolveReadSource(flags: CutoverFlags, userId: string): ReadSource {
  if (flags.pilotStage === 'vertical' && isPilotEligible(flags, userId)) return 'new';
  return flags.readSource;
}
