import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExamForm } from '../src/exam-api';
import { saveExamDraft } from '../src/components/exam/examDraft';
import {
  EXAM_FLOW_TRANSITIONS,
  SKILL_DISPLAY,
  buildPartSummaries,
  canTransition,
  clearFlowState,
  draftRemainingSec,
  isExamFlowState,
  isExpiredAt,
  loadFlowState,
  resolveFlowState,
  saveFlowState,
  startTargetOf,
  useExamFlow,
} from '../src/components/exam-flow/useExamFlow';
import { formatExpiredDate } from '../src/components/exam-flow/ExpiredPage';

// WEAVER exam-flow — state machine màn hình quanh bài thi (port doltech
// DoEntranceTest + EntranceTestPageTypeEnum): transition table, resolve state
// từ attempt status/draft, persistence examDraft-compatible, resume helpers.

const FORM: ExamForm = {
  id: 'form-flow',
  title: 'IELTS mini',
  vertical: 'ielts',
  level: 'B1',
  durationSec: 1800, // 900s mỗi section
  questionCount: 3,
  mockAttemptId: 'attempt-flow',
  sections: [
    {
      id: 'sec-reading',
      title: 'Reading — passage A',
      questions: [
        { uuid: 'q1', type: 'S', semantic: 'single-choice', rendererId: 'single-choice', scorerKind: 'exact' },
        { uuid: 'q2', type: 'S', semantic: 'single-choice', rendererId: 'single-choice', scorerKind: 'exact' },
      ],
    },
    {
      id: 'sec-listening',
      title: 'Listening — section 1',
      questions: [
        { uuid: 'q3', type: 'S', semantic: 'single-choice', rendererId: 'single-choice', scorerKind: 'exact' },
      ],
    },
  ],
};

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('exam-flow — transition table (port EntranceTestPageTypeEnum)', () => {
  it('đủ 9 state', () => {
    expect(Object.keys(EXAM_FLOW_TRANSITIONS).sort()).toEqual(
      [
        'EXPIRED',
        'FINISH',
        'INTRODUCTION',
        'INTRO_QUESTION',
        'IN_PROGRESS',
        'LISTENING_PREPARATION',
        'QUESTION',
        'SPEAKING_PREPARATION',
        'SUBMITTED',
      ].sort(),
    );
  });

  it('happy path: INTRODUCTION → INTRO_QUESTION → QUESTION → FINISH → SUBMITTED', () => {
    expect(canTransition('INTRODUCTION', 'INTRO_QUESTION')).toBe(true);
    expect(canTransition('INTRO_QUESTION', 'QUESTION')).toBe(true);
    expect(canTransition('QUESTION', 'FINISH')).toBe(true);
    expect(canTransition('FINISH', 'SUBMITTED')).toBe(true);
  });

  it('device check: listening/speaking qua preparation rồi mới QUESTION', () => {
    expect(canTransition('INTRO_QUESTION', 'LISTENING_PREPARATION')).toBe(true);
    expect(canTransition('INTRO_QUESTION', 'SPEAKING_PREPARATION')).toBe(true);
    expect(canTransition('LISTENING_PREPARATION', 'QUESTION')).toBe(true);
    expect(canTransition('SPEAKING_PREPARATION', 'QUESTION')).toBe(true);
    expect(canTransition('INTRO_QUESTION', 'FINISH')).toBe(false); // không nhảy cóc
  });

  it('resume: IN_PROGRESS → QUESTION', () => {
    expect(canTransition('IN_PROGRESS', 'QUESTION')).toBe(true);
    expect(canTransition('IN_PROGRESS', 'INTRO_QUESTION')).toBe(false);
  });

  it('chặn nhảy cóc / lùi / terminal', () => {
    expect(canTransition('INTRODUCTION', 'QUESTION')).toBe(false); // phải qua INTRO_QUESTION
    expect(canTransition('INTRODUCTION', 'FINISH')).toBe(false);
    expect(canTransition('FINISH', 'QUESTION')).toBe(false); // không làm lại
    expect(canTransition('SUBMITTED', 'INTRODUCTION')).toBe(false); // terminal
    expect(EXAM_FLOW_TRANSITIONS.SUBMITTED).toEqual([]);
    expect(EXAM_FLOW_TRANSITIONS.EXPIRED).toEqual([]);
    expect(canTransition('EXPIRED', 'QUESTION')).toBe(false);
  });

  it('startTargetOf — port getNextPage: listening/speaking qua device check', () => {
    expect(startTargetOf('reading')).toBe('QUESTION');
    expect(startTargetOf('writing')).toBe('QUESTION');
    expect(startTargetOf('listening')).toBe('LISTENING_PREPARATION');
    expect(startTargetOf('speaking')).toBe('SPEAKING_PREPARATION');
  });
});

describe('exam-flow — resolveFlowState (port DoEntranceTest onSuccess)', () => {
  it('mặc định INTRODUCTION khi chưa có gì', () => {
    expect(resolveFlowState({ attemptStatus: 'open', hasDraft: false })).toBe('INTRODUCTION');
    expect(resolveFlowState({ hasDraft: false })).toBe('INTRODUCTION'); // attempt chưa load
  });

  it('hết hạn thắng attempt status (doltech check isExpired trước)', () => {
    const now = Date.now();
    expect(
      resolveFlowState({
        attemptStatus: 'scored',
        hasDraft: true,
        expiresAt: new Date(now - 1000).toISOString(),
        now,
      }),
    ).toBe('EXPIRED');
  });

  it('pending/partial → FINISH (đang chấm)', () => {
    expect(resolveFlowState({ attemptStatus: 'pending', hasDraft: false })).toBe('FINISH');
    expect(resolveFlowState({ attemptStatus: 'partial', hasDraft: false })).toBe('FINISH');
  });

  it('scored → SUBMITTED', () => {
    expect(resolveFlowState({ attemptStatus: 'scored', hasDraft: false })).toBe('SUBMITTED');
  });

  it('open + draft → IN_PROGRESS (thoát giữa chừng — firstLoad doltech)', () => {
    expect(resolveFlowState({ attemptStatus: 'open', hasDraft: true })).toBe('IN_PROGRESS');
  });

  it('open + persisted prep state (không draft) → giữ nguyên màn chuẩn bị', () => {
    expect(
      resolveFlowState({ attemptStatus: 'open', hasDraft: false, persistedState: 'INTRO_QUESTION' }),
    ).toBe('INTRO_QUESTION');
    expect(
      resolveFlowState({
        attemptStatus: 'open',
        hasDraft: false,
        persistedState: 'LISTENING_PREPARATION',
      }),
    ).toBe('LISTENING_PREPARATION');
  });

  it('persisted QUESTION/FINISH không được honor (server/draft quyết định)', () => {
    expect(
      resolveFlowState({ attemptStatus: 'open', hasDraft: false, persistedState: 'QUESTION' }),
    ).toBe('INTRODUCTION');
    expect(
      resolveFlowState({ attemptStatus: 'open', hasDraft: false, persistedState: 'FINISH' }),
    ).toBe('INTRODUCTION');
  });

  it('isExpiredAt: null/undefined/ISO sai → false', () => {
    expect(isExpiredAt(null)).toBe(false);
    expect(isExpiredAt(undefined)).toBe(false);
    expect(isExpiredAt('not-a-date')).toBe(false);
    expect(isExpiredAt(new Date(Date.now() + 60_000).toISOString())).toBe(false);
  });
});

describe('exam-flow — persistence (examDraft-compatible)', () => {
  it('save → load round-trip; clear xoá sạch', () => {
    saveFlowState(FORM.id, 'INTRO_QUESTION');
    expect(loadFlowState(FORM.id)).toBe('INTRO_QUESTION');
    clearFlowState(FORM.id);
    expect(loadFlowState(FORM.id)).toBeNull();
  });

  it('TTL 24h — snapshot quá hạn bị bỏ + xoá', () => {
    window.localStorage.setItem(
      `wakii-exam-flow-${FORM.id}`,
      JSON.stringify({ state: 'INTRO_QUESTION', savedAt: Date.now() - 25 * 60 * 60 * 1000 }),
    );
    expect(loadFlowState(FORM.id)).toBeNull();
    expect(window.localStorage.getItem(`wakii-exam-flow-${FORM.id}`)).toBeNull();
  });

  it('JSON hỏng / state lạ / thiếu savedAt → null (không throw)', () => {
    window.localStorage.setItem(`wakii-exam-flow-${FORM.id}`, '{not json');
    expect(loadFlowState(FORM.id)).toBeNull();
    window.localStorage.setItem(
      `wakii-exam-flow-${FORM.id}`,
      JSON.stringify({ state: 'HACKED', savedAt: Date.now() }),
    );
    expect(loadFlowState(FORM.id)).toBeNull();
    window.localStorage.setItem(
      `wakii-exam-flow-${FORM.id}`,
      JSON.stringify({ state: 'QUESTION' }),
    );
    expect(loadFlowState(FORM.id)).toBeNull();
  });

  it('isExamFlowState guard', () => {
    expect(isExamFlowState('QUESTION')).toBe(true);
    expect(isExamFlowState('WAITING_AI_MARKING')).toBe(false); // state doltech đã gộp
    expect(isExamFlowState(42)).toBe(false);
  });

  it('localStorage bị chặn (setItem throw) → save không crash', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveFlowState(FORM.id, 'QUESTION')).not.toThrow();
    spy.mockRestore();
  });
});

describe('exam-flow — helpers', () => {
  it('buildPartSummaries group theo skill + tổng hợp số liệu', () => {
    const parts = buildPartSummaries(FORM);
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatchObject({
      skill: 'reading',
      name: SKILL_DISPLAY.reading,
      questionCount: 2,
      sectionCount: 1,
      durationSec: 900,
    });
    expect(parts[1]).toMatchObject({ skill: 'listening', questionCount: 1, durationSec: 900 });
  });

  it('draftRemainingSec: reading lấy remainingBySection, listening lấy trọn duration', () => {
    expect(
      draftRemainingSec(FORM, {
        formId: FORM.id,
        answers: {},
        flags: {},
        sectionIndex: 0,
        questionIndex: 0,
        remainingBySection: { 'sec-reading': 123 },
        savedAt: Date.now(),
      }),
    ).toBe(123);
    // draft ở section listening → duration 900s (count-up không trừ)
    expect(
      draftRemainingSec(FORM, {
        formId: FORM.id,
        answers: {},
        flags: {},
        sectionIndex: 1,
        questionIndex: 0,
        remainingBySection: {},
        savedAt: Date.now(),
      }),
    ).toBe(900);
  });

  it('draftRemainingSec: fallback duration section khi thiếu remaining; không draft → 0', () => {
    expect(
      draftRemainingSec(FORM, {
        formId: FORM.id,
        answers: {},
        flags: {},
        sectionIndex: 0,
        questionIndex: 0,
        remainingBySection: {},
        savedAt: Date.now(),
      }),
    ).toBe(900);
    expect(draftRemainingSec(FORM, null)).toBe(0);
  });

  it('formatExpiredDate — ISO → ' + 'HH:mm:ss DD MMM yyyy (vi-VN); sai → nguyên văn', () => {
    expect(formatExpiredDate('2026-10-29T10:30:00+07:00')).toMatch(/10:30:00/);
    expect(formatExpiredDate('garbage')).toBe('garbage');
    expect(formatExpiredDate(null)).toBe('');
  });
});

describe('exam-flow — useExamFlow hook', () => {
  it('khởi đầu INTRODUCTION; transition hợp lệ đi qua chain', () => {
    const { result } = renderHook(() => useExamFlow({ formId: FORM.id }));
    expect(result.current.state).toBe('INTRODUCTION');
    act(() => expect(result.current.transition('INTRO_QUESTION')).toBe(true));
    expect(result.current.state).toBe('INTRO_QUESTION');
    act(() => expect(result.current.transition('QUESTION')).toBe(true));
    expect(result.current.state).toBe('QUESTION');
    // persist theo từng bước
    expect(loadFlowState(FORM.id)).toBe('QUESTION');
  });

  it('transition bất hợp lệ → false, state giữ nguyên', () => {
    const { result } = renderHook(() => useExamFlow({ formId: FORM.id }));
    act(() => expect(result.current.transition('QUESTION')).toBe(false));
    expect(result.current.state).toBe('INTRODUCTION');
  });

  it('draft có sẵn → khởi đầu IN_PROGRESS', () => {
    saveExamDraft({
      formId: FORM.id,
      answers: { q1: ['a'] },
      flags: {},
      sectionIndex: 0,
      questionIndex: 0,
      remainingBySection: {},
      savedAt: Date.now(),
    });
    const { result } = renderHook(() => useExamFlow({ formId: FORM.id }));
    expect(result.current.state).toBe('IN_PROGRESS');
  });

  it('server guard force: attempt pending → FINISH (bypass transition table)', () => {
    const initialProps: { status?: 'open' | 'pending' | 'scored' } = { status: 'open' };
    const { result, rerender } = renderHook(
      ({ status }: { status?: 'open' | 'pending' | 'scored' }) =>
        useExamFlow({ formId: FORM.id, attemptStatus: status }),
      { initialProps },
    );
    expect(result.current.state).toBe('INTRODUCTION');
    rerender({ status: 'pending' });
    expect(result.current.state).toBe('FINISH');
    // FINISH xoá flow snapshot (draft do ExamRunner tự clear khi nộp)
    expect(loadFlowState(FORM.id)).toBeNull();
    rerender({ status: 'scored' });
    expect(result.current.state).toBe('SUBMITTED');
  });

  it('server guard scored khi đang QUESTION → SUBMITTED thẳng (nộp từ phiên khác)', () => {
    const initialProps: { status?: 'open' | 'scored' } = { status: 'open' };
    const { result, rerender } = renderHook(
      ({ status }: { status?: 'open' | 'scored' }) =>
        useExamFlow({ formId: FORM.id, attemptStatus: status }),
      { initialProps },
    );
    act(() => result.current.transition('INTRO_QUESTION'));
    act(() => result.current.transition('QUESTION'));
    rerender({ status: 'scored' });
    expect(result.current.state).toBe('SUBMITTED');
  });

  it('expiresAt qua rồi → EXPIRED force', () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const { result } = renderHook(() =>
      useExamFlow({ formId: FORM.id, attemptStatus: 'open', expiresAt: past }),
    );
    expect(result.current.state).toBe('EXPIRED');
  });
});
