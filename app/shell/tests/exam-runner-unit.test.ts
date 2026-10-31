import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExamForm } from '../src/exam-api';
import {
  buildSubmitPayload,
  countAnswered,
  flattenWithOffsets,
  formatTimer,
  hasAnswer,
  paletteChipState,
  sectionDurationsSec,
  sectionSkillOf,
  toContractValue,
  toRendererValue,
} from '../src/components/exam/examModel';
import { clearExamDraft, loadExamDraft, saveExamDraft } from '../src/components/exam/examDraft';
import { useExamTimer } from '../src/components/exam/useExamTimer';

// WEAVER exam runner — pure state model: palette state machine, đánh số câu,
// adapter renderer↔contract, submit gating, draft TTL. Semantics port từ
// doltech QuestionBar/AllSectionQuestionBar/prepareDataForSubmit.

const FORM: ExamForm = {
  id: 'form-x',
  title: 'Mini',
  vertical: 'ielts',
  level: 'B1',
  durationSec: 600,
  questionCount: 4,
  mockAttemptId: 'attempt-x',
  sections: [
    {
      id: 'sec-reading',
      title: 'Reading',
      questions: [
        {
          uuid: 'q1',
          type: 'SINGLE_ANSWER',
          semantic: 'single-choice',
          rendererId: 'single-choice',
          scorerKind: 'exact',
          options: [
            { key: 'a', content: 'A' },
            { key: 'b', content: 'B' },
          ],
        },
        {
          uuid: 'q2',
          type: 'TFN_ANSWER',
          semantic: 'three-way',
          rendererId: 'three-way',
          scorerKind: 'exact',
          preset: 'true-false-not-given',
          statements: [{ id: 's1', text: 'St 1' }],
        },
        {
          uuid: 'q3',
          type: 'COMPLETION_SENTENCE_GAP_FILL',
          semantic: 'text-blank',
          rendererId: 'text-blank',
          scorerKind: 'normalized-compare',
          blanks: [{ id: 'b1', no: 1 }],
        },
      ],
    },
    {
      id: 'sec-listening',
      title: 'Listening',
      questions: [
        {
          uuid: 'q4',
          type: 'SINGLE_ANSWER',
          semantic: 'single-choice',
          rendererId: 'single-choice',
          scorerKind: 'exact',
          options: [{ key: 'x', content: 'X' }],
        },
      ],
    },
  ],
};

describe('examModel — skill & đánh số', () => {
  it('sectionSkillOf suy từ id/title theo convention sec-<skill>', () => {
    expect(sectionSkillOf({ id: 'sec-reading', title: 'Reading' })).toBe('reading');
    expect(sectionSkillOf({ id: 'sec-listening', title: 'Whatever' })).toBe('listening');
    expect(sectionSkillOf({ id: 'sec-speaking', title: 'Part 1' })).toBe('speaking');
    expect(sectionSkillOf({ id: 'xyz', title: 'Nothing here' })).toBe('reading'); // default
  });

  it('flattenWithOffsets đánh số câu chạy liên tục qua section (IELTS style)', () => {
    const flat = flattenWithOffsets(FORM);
    expect(flat.map((f) => f.no)).toEqual([1, 2, 3, 4]);
    expect(flat.map((f) => f.question.uuid)).toEqual(['q1', 'q2', 'q3', 'q4']);
    expect(flat[3]).toMatchObject({ sectionIndex: 1, questionIndex: 0 });
  });

  it('sectionDurationsSec chia đều durationSec (chưa có per-section duration)', () => {
    expect(sectionDurationsSec(FORM)).toEqual([300, 300]);
  });

  it('formatTimer MM:SSs — pad 2 chữ số (doltech ReadingTimeLimit)', () => {
    expect(formatTimer(599)).toBe('09:59s');
    expect(formatTimer(0)).toBe('00:00s');
    expect(formatTimer(65)).toBe('01:05s');
    expect(formatTimer(-3)).toBe('00:00s'); // không âm
  });
});

describe('examModel — palette state machine', () => {
  it('current > answered > unanswered', () => {
    expect(paletteChipState(false, true)).toBe('current');
    expect(paletteChipState(true, true)).toBe('current'); // current vẫn current dù đã trả lời
    expect(paletteChipState(true, false)).toBe('answered');
    expect(paletteChipState(false, false)).toBe('unanswered');
  });

  it('hasAnswer: mảng rỗng/chuỗi rỗng/null = chưa trả lời', () => {
    expect(hasAnswer([])).toBe(false);
    expect(hasAnswer('')).toBe(false);
    expect(hasAnswer(undefined)).toBe(false);
    expect(hasAnswer(null)).toBe(false);
    expect(hasAnswer(['a'])).toBe(true);
    expect(hasAnswer('a')).toBe(true);
    expect(hasAnswer([{ blankId: 'b1', text: '' }])).toBe(true); // entry tồn tại
  });
});

describe('examModel — adapter renderer ↔ contract', () => {
  it('single-choice: renderer ["a"] → contract "a" và ngược lại', () => {
    expect(toContractValue('single-choice', ['a'])).toBe('a');
    expect(toRendererValue('single-choice', 'a')).toEqual(['a']);
  });

  it('text-blank: renderer {blankId,userAnswer} → contract {blankId,text}', () => {
    expect(toContractValue('text-blank', [{ blankId: 'b1', userAnswer: 'sun' }])).toEqual([
      { blankId: 'b1', text: 'sun' },
    ]);
    expect(toRendererValue('text-blank', [{ blankId: 'b1', text: 'sun' }])).toEqual([
      { blankId: 'b1', userAnswer: 'sun' },
    ]);
  });

  it('semantic khác passthrough nguyên vẹn', () => {
    const threeWay = [{ statementId: 's1', value: 'true' }];
    expect(toContractValue('three-way', threeWay)).toBe(threeWay);
    expect(toRendererValue('three-way', threeWay)).toBe(threeWay);
    const multi = ['a', 'b'];
    expect(toContractValue('multi-choice', multi)).toBe(multi);
  });

  it('empty value không bị convert (giữ undefined → bị lọc khỏi payload)', () => {
    expect(toContractValue('single-choice', [])).toEqual([]);
  });
});

describe('examModel — submit gating', () => {
  it('buildSubmitPayload lọc câu rỗng + convert contract shape theo thứ tự số câu', () => {
    const flat = flattenWithOffsets(FORM);
    const answers: Record<string, unknown> = {
      q1: ['a'], // single → 'a'
      q2: [], // rỗng → loại
      q3: [{ blankId: 'b1', userAnswer: 'communication' }], // → {blankId, text}
    };
    expect(buildSubmitPayload(flat, answers)).toEqual([
      { questionUuid: 'q1', value: 'a' },
      { questionUuid: 'q3', value: [{ blankId: 'b1', text: 'communication' }] },
    ]);
  });

  it('countAnswered đếm đúng', () => {
    const flat = flattenWithOffsets(FORM);
    expect(countAnswered(flat, { q1: ['a'], q2: ['x'], q3: [], q4: undefined })).toBe(2);
  });
});

describe('examDraft — resume localStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  it('save → load round-trip', () => {
    saveExamDraft({
      formId: FORM.id,
      answers: { q1: ['a'] },
      flags: { q1: true },
      sectionIndex: 1,
      questionIndex: 0,
      remainingBySection: { 'sec-reading': 123 },
      savedAt: Date.now(),
    });
    const draft = loadExamDraft(FORM.id);
    expect(draft).toMatchObject({
      formId: FORM.id,
      sectionIndex: 1,
      remainingBySection: { 'sec-reading': 123 },
    });
    expect(draft?.answers).toEqual({ q1: ['a'] });
    expect(draft?.flags).toEqual({ q1: true });
  });

  it('draft quá hạn 24h bị bỏ + xoá', () => {
    saveExamDraft({
      formId: FORM.id,
      answers: {},
      flags: {},
      sectionIndex: 0,
      questionIndex: 0,
      remainingBySection: {},
      savedAt: Date.now() - 25 * 60 * 60 * 1000,
    });
    expect(loadExamDraft(FORM.id)).toBeNull();
    expect(window.localStorage.getItem(`wakii-exam-draft-${FORM.id}`)).toBeNull();
  });

  it('JSON hỏng / sai shape → null (không throw)', () => {
    window.localStorage.setItem(`wakii-exam-draft-${FORM.id}`, '{not json');
    expect(loadExamDraft(FORM.id)).toBeNull();
    window.localStorage.setItem(
      `wakii-exam-draft-${FORM.id}`,
      JSON.stringify({ formId: 'khac' }), // formId không khớp
    );
    expect(loadExamDraft(FORM.id)).toBeNull();
  });

  it('clearExamDraft xoá sạch', () => {
    saveExamDraft({
      formId: FORM.id,
      answers: {},
      flags: {},
      sectionIndex: 0,
      questionIndex: 0,
      remainingBySection: {},
      savedAt: Date.now(),
    });
    clearExamDraft(FORM.id);
    expect(loadExamDraft(FORM.id)).toBeNull();
  });
});

describe('useExamTimer — timer per section (doltech TimeLimit semantics)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reading (backward): đếm ngược từ duration, onTimeUp ĐÚNG 1 lần tại 0', () => {
    const onTimeUp = vi.fn();
    const { result } = renderHook(() =>
      useExamTimer({ direction: 'backward', durationSec: 3, onTimeUp }),
    );
    act(() => result.current.start());
    expect(result.current.seconds).toBe(3);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.seconds).toBe(2);
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current.seconds).toBe(0);
    expect(result.current.timeUp).toBe(true);
    expect(onTimeUp).toHaveBeenCalledTimes(1);
    // tick thêm không fire lần 2
    act(() => vi.advanceTimersByTime(3000));
    expect(onTimeUp).toHaveBeenCalledTimes(1);
    expect(result.current.running).toBe(false);
  });

  it('listening (forward): count-up, hết giờ khi elapsed ≥ duration', () => {
    const onTimeUp = vi.fn();
    const { result } = renderHook(() =>
      useExamTimer({ direction: 'forward', durationSec: 2, onTimeUp }),
    );
    act(() => result.current.start());
    expect(result.current.seconds).toBe(0);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.seconds).toBe(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.seconds).toBe(2);
    expect(result.current.timeUp).toBe(true);
    expect(onTimeUp).toHaveBeenCalledTimes(1);
  });

  it('stop() đóng băng; start() tiếp tục từ mốc đã dừng (resume)', () => {
    const { result } = renderHook(() => useExamTimer({ direction: 'backward', durationSec: 10 }));
    act(() => result.current.start());
    act(() => vi.advanceTimersByTime(3000));
    act(() => result.current.stop());
    expect(result.current.seconds).toBe(7);
    act(() => vi.advanceTimersByTime(5000)); // dừng — không trôi
    expect(result.current.seconds).toBe(7);
    act(() => result.current.start());
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.seconds).toBe(6);
  });

  it('reset() nạp mốc mới (đổi section) + có thể start lại', () => {
    const onTimeUp = vi.fn();
    const { result } = renderHook(() =>
      useExamTimer({ direction: 'backward', durationSec: 10, onTimeUp }),
    );
    act(() => result.current.start());
    act(() => vi.advanceTimersByTime(2000)); // còn 8
    act(() => result.current.reset(300)); // section mới 300s
    expect(result.current.seconds).toBe(300);
    expect(result.current.running).toBe(false);
    expect(result.current.timeUp).toBe(false);
    act(() => result.current.start());
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.seconds).toBe(299);
    expect(onTimeUp).not.toHaveBeenCalled();
  });

  it('initialSeconds resume draft — bắt đầu từ số giây đã lưu', () => {
    const { result } = renderHook(() =>
      useExamTimer({ direction: 'backward', durationSec: 600, initialSeconds: 123 }),
    );
    expect(result.current.seconds).toBe(123);
    act(() => result.current.start());
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.seconds).toBe(122);
  });

  it('progress = phần CÒN LẠI cho cả 2 hướng (doltech ProgressBarCircular %remaining)', () => {
    const backward = renderHook(() => useExamTimer({ direction: 'backward', durationSec: 100 }));
    expect(backward.result.current.progress).toBeCloseTo(1); // vòng đầy lúc bắt đầu
    const forward = renderHook(() => useExamTimer({ direction: 'forward', durationSec: 100 }));
    act(() => forward.result.current.start());
    act(() => vi.advanceTimersByTime(50_000));
    expect(forward.result.current.progress).toBeCloseTo(0.5); // đếm lên → rút nửa vòng
  });

  it('không chạy tự động trước start()', () => {
    const { result } = renderHook(() => useExamTimer({ direction: 'backward', durationSec: 5 }));
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.seconds).toBe(5);
    expect(result.current.running).toBe(false);
  });
});
