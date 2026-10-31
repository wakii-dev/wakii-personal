// useExamFlow — state machine màn hình quanh bài thi (WEAVER port doltech
// DoEntranceTest + EntranceTestPageTypeEnum). Vòng: INTRODUCTION (giới thiệu
// bài test) → INTRO_QUESTION (checklist chuẩn bị) → [LISTENING/SPEAKING_
// PREPARATION — kiểm tra thiết bị] → QUESTION (ExamRunner) → FINISH (đang
// chấm) → SUBMITTED. Guards: IN_PROGRESS (resume draft — doltech
// InprogressTestPage) + EXPIRED.
// Doltech đọc progress endpoint (status per skill + dueDate); wakii contract
// chưa có → map từ attempt status (open/pending|partial/scored) + draft
// localStorage. Flow state persist riêng theo pattern examDraft (cùng TTL/
// try-catch/JSON-guard, key `wakii-exam-flow-<formId>` — không đụng key draft
// `wakii-exam-draft-<formId>` của ExamRunner).
import { useCallback, useEffect, useState } from 'react';
import type { AttemptStatus, ExamForm } from '../../exam-api';
import { loadExamDraft, type ExamDraft } from '../exam/examDraft';
import { sectionDurationsSec, sectionSkillOf, type SectionSkill } from '../exam/examModel';

// ── States (port EntranceTestPageTypeEnum) ───────────────────────────────────

/** Trạng thái màn hình của flow — mirror doltech EntranceTestPageTypeEnum
 * (WAITING_AI_MARKING gộp vào SUBMITTED — wakii pending/partial đã nằm FINISH). */
export type ExamFlowState =
  | 'INTRODUCTION'
  | 'INTRO_QUESTION'
  | 'QUESTION'
  | 'LISTENING_PREPARATION'
  | 'SPEAKING_PREPARATION'
  | 'IN_PROGRESS'
  | 'FINISH'
  | 'SUBMITTED'
  | 'EXPIRED';

const EXAM_FLOW_STATES: readonly ExamFlowState[] = [
  'INTRODUCTION',
  'INTRO_QUESTION',
  'QUESTION',
  'LISTENING_PREPARATION',
  'SPEAKING_PREPARATION',
  'IN_PROGRESS',
  'FINISH',
  'SUBMITTED',
  'EXPIRED',
];

export function isExamFlowState(value: unknown): value is ExamFlowState {
  return typeof value === 'string' && (EXAM_FLOW_STATES as string[]).includes(value);
}

/**
 * Các edge UI được phép (port luồng DoEntranceTest setPageType):
 * INTRODUCTION → INTRO_QUESTION → QUESTION (trực tiếp hoặc qua kiểm tra thiết
 * bị nghe/ghi âm); IN_PROGRESS (resume) → QUESTION; QUESTION → FINISH →
 * SUBMITTED. EXPIRED/SUBMITTED là terminal.
 */
export const EXAM_FLOW_TRANSITIONS: Record<ExamFlowState, readonly ExamFlowState[]> = {
  INTRODUCTION: ['INTRO_QUESTION'],
  INTRO_QUESTION: ['QUESTION', 'LISTENING_PREPARATION', 'SPEAKING_PREPARATION'],
  LISTENING_PREPARATION: ['QUESTION'],
  SPEAKING_PREPARATION: ['QUESTION'],
  IN_PROGRESS: ['QUESTION'],
  QUESTION: ['FINISH'],
  FINISH: ['SUBMITTED'],
  SUBMITTED: [],
  EXPIRED: [],
};

/** Transition UI hợp lệ? (server guard — FINISH/SUBMITTED/EXPIRED — force riêng). */
export function canTransition(from: ExamFlowState, to: ExamFlowState): boolean {
  return EXAM_FLOW_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Đích khi bắt đầu từ INTRO_QUESTION theo skill (port getNextPage InprogressTestPage:
 * listening → kiểm tra thiết bị nghe, speaking → kiểm tra micro, còn lại → QUESTION). */
export function startTargetOf(skill: SectionSkill): ExamFlowState {
  if (skill === 'listening') return 'LISTENING_PREPARATION';
  if (skill === 'speaking') return 'SPEAKING_PREPARATION';
  return 'QUESTION';
}

// ── Nhãn skill (port getSkillEnumTextByKey) ──────────────────────────────────

export const SKILL_DISPLAY: Record<SectionSkill, string> = {
  reading: 'Reading',
  listening: 'Listening',
  writing: 'Writing',
  speaking: 'Speaking',
};

// ── Part summaries (view-model cho Introduction/Preparation) ─────────────────

/** Một "part" của bài test theo skill — doltech progress[] per skill; wakii
 * group sections theo skill (sectionSkillOf) vì contract chưa có trường skill. */
export interface PartSummary {
  skill: SectionSkill;
  /** Tên hiển thị (Reading/Listening/…) — port getSkillEnumTextByKey. */
  name: string;
  /** Tổng số câu hỏi của part (writing/speaking: số bài viết/bài nói). */
  questionCount: number;
  /** Số section cùng skill — reading: số đoạn văn, listening: số bài nghe. */
  sectionCount: number;
  /** Tổng thời lượng phần này (giây) — chia đều từ form.durationSec. */
  durationSec: number;
}

/** Group sections theo skill theo thứ tự xuất hiện — dữ liệu cho info cards
 * (port progress[].map → CardIntroduction). */
export function buildPartSummaries(form: ExamForm): PartSummary[] {
  const durations = sectionDurationsSec(form);
  const order: SectionSkill[] = [];
  const bySkill = new Map<SectionSkill, PartSummary>();
  form.sections.forEach((section, index) => {
    const skill = sectionSkillOf(section);
    let part = bySkill.get(skill);
    if (!part) {
      part = {
        skill,
        name: SKILL_DISPLAY[skill],
        questionCount: 0,
        sectionCount: 0,
        durationSec: 0,
      };
      bySkill.set(skill, part);
      order.push(skill);
    }
    part.questionCount += section.questions.length;
    part.sectionCount += 1;
    part.durationSec += durations[index] ?? 0;
  });
  return order.map((skill) => bySkill.get(skill)!);
}

/** Giây còn lại của part đang làm theo draft — port remainTime InprogressTestPage:
 * reading countdown → remainingBySection (fallback duration section), skill
 * count-up (listening/speaking) → nguyên thời lượng section. */
export function draftRemainingSec(form: ExamForm, draft: ExamDraft | null): number {
  if (!draft || form.sections.length === 0) return 0;
  const durations = sectionDurationsSec(form);
  const sectionIndex = Math.min(Math.max(draft.sectionIndex, 0), form.sections.length - 1);
  const section = form.sections[sectionIndex];
  if (!section) return 0;
  if (sectionSkillOf(section) === 'reading') {
    return Math.max(draft.remainingBySection?.[section.id] ?? durations[sectionIndex] ?? 0, 0);
  }
  return durations[sectionIndex] ?? 0;
}

// ── Resolve state từ dữ liệu server (port DoEntranceTest onSuccess) ──────────

export interface ResolveFlowStateInput {
  attemptStatus?: AttemptStatus;
  /** Có draft làm bài dở (loadExamDraft) — tín hiệu "thoát giữa chừng". */
  hasDraft: boolean;
  /** Flow state persisted từ phiên trước (loadFlowState). */
  persistedState?: ExamFlowState | null;
  /** Hạn làm bài (ISO) — wakii contract chưa có dueDate → thường undefined. */
  expiresAt?: string | null;
  now?: number;
}

export function isExpiredAt(expiresAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!expiresAt) return false;
  const t = new Date(expiresAt).getTime();
  return Number.isFinite(t) && t < now;
}

/** Part states được honor khi reload: các màn chuẩn bị trước QUESTION.
 * (QUESTION không persist — resume đi qua IN_PROGRESS nhờ draft; FINISH/SUBMITTED
 * do server quyết định.) */
const PERSISTED_HONORED: readonly ExamFlowState[] = [
  'INTRO_QUESTION',
  'LISTENING_PREPARATION',
  'SPEAKING_PREPARATION',
];

/**
 * Xác định flow state từ dữ liệu hiện có — port thứ tự kiểm DoEntranceTest
 * onSuccess: (1) hết hạn → EXPIRED; (2) pending/partial → FINISH (đang chấm);
 * (3) scored → SUBMITTED; (4) open + draft → IN_PROGRESS (firstLoad resume);
 * (5) open + persisted prep → giữ nguyên; (6) còn lại → INTRODUCTION.
 */
export function resolveFlowState(input: ResolveFlowStateInput): ExamFlowState {
  const { attemptStatus, hasDraft, persistedState = null, expiresAt, now = Date.now() } = input;
  if (isExpiredAt(expiresAt, now)) return 'EXPIRED';
  if (attemptStatus === 'pending' || attemptStatus === 'partial') return 'FINISH';
  if (attemptStatus === 'scored') return 'SUBMITTED';
  if (hasDraft) return 'IN_PROGRESS';
  if (persistedState && PERSISTED_HONORED.includes(persistedState)) return persistedState;
  return 'INTRODUCTION';
}

/** State do server ép (force, bypass transition table) — null = không ép. */
function serverGuardState(
  attemptStatus: AttemptStatus | undefined,
  expiresAt: string | null | undefined,
  now: number,
): ExamFlowState | null {
  if (isExpiredAt(expiresAt, now)) return 'EXPIRED';
  if (attemptStatus === 'pending' || attemptStatus === 'partial') return 'FINISH';
  if (attemptStatus === 'scored') return 'SUBMITTED';
  return null;
}

// ── Persistence — examDraft-compatible (mirror examDraft.ts pattern) ─────────

const FLOW_KEY_PREFIX = 'wakii-exam-flow-';
const FLOW_TTL_MS = 24 * 60 * 60 * 1000; // 24h — như DRAFT_TTL_MS của examDraft

function flowKey(formId: string): string {
  return `${FLOW_KEY_PREFIX}${formId}`;
}

/** Đọc flow state persisted — TTL 24h, JSON hỏng/sai shape → null + xoá. */
export function loadFlowState(formId: string): ExamFlowState | null {
  try {
    const raw = window.localStorage.getItem(flowKey(formId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: unknown; savedAt?: unknown };
    if (
      !parsed ||
      !isExamFlowState(parsed.state) ||
      typeof parsed.savedAt !== 'number' ||
      Date.now() - parsed.savedAt > FLOW_TTL_MS
    ) {
      window.localStorage.removeItem(flowKey(formId));
      return null;
    }
    return parsed.state;
  } catch {
    return null; // JSON hỏng / localStorage bị chặn → coi như chưa có
  }
}

/** Persist flow state (best-effort — không phá flow khi quota đầy). */
export function saveFlowState(formId: string, state: ExamFlowState): void {
  try {
    window.localStorage.setItem(flowKey(formId), JSON.stringify({ state, savedAt: Date.now() }));
  } catch {
    // best-effort
  }
}

export function clearFlowState(formId: string): void {
  try {
    window.localStorage.removeItem(flowKey(formId));
  } catch {
    // best-effort
  }
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export interface UseExamFlowOptions {
  formId: string;
  /** Attempt status hiện tại từ poll — lái guard FINISH/SUBMITTED/EXPIRED. */
  attemptStatus?: AttemptStatus;
  /** Hạn làm bài (ISO) — contract chưa có dueDate → thường bỏ trống. */
  expiresAt?: string | null;
}

export function useExamFlow({ formId, attemptStatus, expiresAt }: UseExamFlowOptions) {
  const [state, setState] = useState<ExamFlowState>(() =>
    resolveFlowState({
      attemptStatus,
      hasDraft: loadExamDraft(formId) !== null,
      persistedState: loadFlowState(formId),
      expiresAt,
    }),
  );

  const apply = useCallback(
    (next: ExamFlowState) => {
      setState(next);
      // Terminal/submit → xoá flow state (draft do ExamRunner tự clear khi nộp)
      if (next === 'FINISH' || next === 'SUBMITTED') {
        clearFlowState(formId);
      } else {
        saveFlowState(formId, next);
      }
    },
    [formId],
  );

  /** Transition UI — chỉ nhận edge có trong EXAM_FLOW_TRANSITIONS. */
  const transition = useCallback(
    (next: ExamFlowState): boolean => {
      if (!canTransition(state, next)) return false;
      apply(next);
      return true;
    },
    [state, apply],
  );

  // Server guard sync (port DoEntranceTest refetch onSuccess): attempt poll flip
  // pending/partial → FINISH, scored → SUBMITTED, hết hạn → EXPIRED. Force —
  // không đi qua transition table (QUESTION → SUBMITTED thẳng khi scored).
  useEffect(() => {
    const forced = serverGuardState(attemptStatus, expiresAt, Date.now());
    if (forced && forced !== state) apply(forced);
  }, [attemptStatus, expiresAt, state, apply]);

  return { state, transition };
}
