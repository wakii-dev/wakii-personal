// @vitest-environment jsdom
// Engine spec — DoExercise state machine (batch 4): flow
// LOADING → INTRODUCTION → {QUESTION | BREAK | TEXT}* → CONCLUSION,
// MAX_REDO_ATTEMPT = 2 (redo = làm lại TOÀN bài), navigation next/back,
// progress + chấm đáp án theo value contract (checkExerciseAnswer).
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DoExercise, canAutoCheck, checkExerciseAnswer } from './DoExercise';
import { MAX_REDO_ATTEMPT } from '../types';
import {
  completionSentenceGapFill,
  completionWithHint,
  connectionReading,
  multipleChoice,
  predictingAnswersFullQuestion,
  singleAnswerGapFill,
  simplifySentence,
  vocabCategorize,
} from '../fixtures';
import type { ExerciseFlow } from '../types';

/** Flow mẫu: Introduction → 1 câu MC → Break → Text → 1 câu điền → Conclusion. */
function makeFlow(): ExerciseFlow {
  return {
    id: 'flow-1',
    conclusionTitle: 'Tuyệt vời!',
    steps: [
      { id: 'intro', type: 'INTRODUCTION', title: 'Bài tập hôm nay', description: 'Làm thử nhé' },
      { id: 'q1', type: 'QUESTION', question: multipleChoice },
      { id: 'break', type: 'BREAK', title: 'Giải lao', description: 'Nghỉ 1 phút' },
      { id: 'text', type: 'TEXT', title: 'Lý thuyết', body: 'Ngôi thứ 3 số ít thêm -es.' },
      { id: 'q2', type: 'QUESTION', question: singleAnswerGapFill },
    ],
  };
}

describe('DoExercise — flow (doltech do-exercise pages)', () => {
  it('LOADING → INTRODUCTION tự chuyển; nút "Ok! Let\'s linear it" → câu hỏi đầu', async () => {
    const user = userEvent.setup();
    render(<DoExercise flow={makeFlow()} />);
    // phase khởi tạo LOADING (reducer); effect flush → INTRODUCTION
    await waitFor(() => expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument());
    expect(screen.getByText('Bài tập hôm nay')).toBeInTheDocument();
    await user.click(screen.getByTestId('do-exercise-introduction-next'));
    expect(screen.getByTestId('do-exercise-question')).toBeInTheDocument();
    expect(screen.getByTestId('do-exercise-navbar')).toHaveTextContent('Câu 1/2');
  });

  it('QUESTION: trả lời → Kiểm tra bật → state màu → Tiếp tục qua BREAK', async () => {
    const user = userEvent.setup();
    render(<DoExercise flow={makeFlow()} />);
    await waitFor(() => expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument());
    await user.click(screen.getByTestId('do-exercise-introduction-next'));
    // chưa trả lời → Kiểm tra disabled
    expect(screen.getByTestId('do-exercise-check')).toBeDisabled();
    await user.click(screen.getByTestId('mc-option-o2'));
    await user.click(screen.getByTestId('do-exercise-check'));
    expect(screen.getByTestId('do-exercise-question-state')).toHaveTextContent('Chính xác!');
    await user.click(screen.getByTestId('do-exercise-next'));
    expect(screen.getByTestId('do-exercise-break')).toBeInTheDocument();
    expect(screen.getByText('Giải lao')).toBeInTheDocument();
  });

  it('BREAK → TEXT (Trở về bật) → QUESTION 2 → hết flow → CONCLUSION + onComplete', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<DoExercise flow={makeFlow()} onComplete={onComplete} />);
    await waitFor(() => expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument());
    await user.click(screen.getByTestId('do-exercise-introduction-next'));
    await user.click(screen.getByTestId('mc-option-o2'));
    await user.click(screen.getByTestId('do-exercise-check'));
    await user.click(screen.getByTestId('do-exercise-next'));
    // BREAK — footer Next (buttonLabel mặc định)
    await user.click(screen.getByTestId('do-exercise-break-next'));
    expect(screen.getByTestId('do-exercise-text')).toBeInTheDocument();
    expect(screen.getByTestId('do-exercise-text-body')).toHaveTextContent('Ngôi thứ 3 số ít');
    // TEXT — Trở về bật (về BREAK)
    expect(screen.getByTestId('do-exercise-back')).toBeEnabled();
    await user.click(screen.getByTestId('do-exercise-text-next'));
    // QUESTION 2 — có correctAnswers → Kiểm tra bật khi đã trả lời
    await user.type(screen.getByTestId('sagf-input-field'), 'whiteboard');
    await user.click(screen.getByTestId('do-exercise-check'));
    expect(screen.getByTestId('do-exercise-question-state')).toHaveTextContent('Chính xác!');
    await user.click(screen.getByTestId('do-exercise-next'));
    expect(screen.getByTestId('do-exercise-conclusion')).toBeInTheDocument();
    expect(screen.getByText('Tuyệt vời!')).toBeInTheDocument();
    await waitFor(() =>
      expect(onComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          flowId: 'flow-1',
          redoCount: 0,
          total: 2,
          correct: 2,
          answers: expect.objectContaining({ 'qe-mc': ['o2'], 'qe-sagf': 'whiteboard' }),
        }),
      ),
    );
  });

  it('Trở về ở câu đầu → về INTRODUCTION; từ trang sau về đúng trang trước', async () => {
    const user = userEvent.setup();
    render(<DoExercise flow={makeFlow()} />);
    await waitFor(() => expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument());
    await user.click(screen.getByTestId('do-exercise-introduction-next'));
    // câu đầu vẫn Trở về được (về INTRODUCTION — doltech toPrevPage)
    expect(screen.getByTestId('do-exercise-back')).toBeEnabled();
    await user.click(screen.getByTestId('do-exercise-back'));
    expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument();
    await user.click(screen.getByTestId('do-exercise-introduction-next'));
    await user.click(screen.getByTestId('mc-option-o1'));
    await user.click(screen.getByTestId('do-exercise-check'));
    await user.click(screen.getByTestId('do-exercise-next'));
    await user.click(screen.getByTestId('do-exercise-break-next'));
    await user.click(screen.getByTestId('do-exercise-back'));
    expect(screen.getByTestId('do-exercise-break')).toBeInTheDocument();
  });

  it('REDO: làm lại toàn bài tối đa MAX_REDO_ATTEMPT=2 lần rồi mất nút', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<DoExercise flow={makeFlow()} onComplete={onComplete} />);
    await waitFor(() => expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument());

    const finishOnce = async () => {
      await user.click(screen.getByTestId('do-exercise-introduction-next'));
      await user.click(screen.getByTestId('mc-option-o2'));
      await user.click(screen.getByTestId('do-exercise-check'));
      await user.click(screen.getByTestId('do-exercise-next'));
      await user.click(screen.getByTestId('do-exercise-break-next'));
      await user.click(screen.getByTestId('do-exercise-text-next'));
      await user.type(screen.getByTestId('sagf-input-field'), 'whiteboard');
      await user.click(screen.getByTestId('do-exercise-check'));
      await user.click(screen.getByTestId('do-exercise-next'));
      await waitFor(() => expect(screen.getByTestId('do-exercise-conclusion')).toBeInTheDocument());
    };

    await finishOnce();
    expect(screen.getByTestId('do-exercise-redo')).toHaveTextContent('còn 2 lần');
    await user.click(screen.getByTestId('do-exercise-redo'));
    // redo → về INTRODUCTION, đáp án xoá sạch
    await waitFor(() => expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument());
    expect(onComplete).toHaveBeenCalledTimes(1);

    await finishOnce();
    expect(screen.getByTestId('do-exercise-redo')).toHaveTextContent('còn 1 lần');
    await user.click(screen.getByTestId('do-exercise-redo'));
    await waitFor(() => expect(screen.getByTestId('do-exercise-introduction')).toBeInTheDocument());

    await finishOnce();
    // hết lượt — không còn nút redo + message max
    expect(screen.queryByTestId('do-exercise-redo')).not.toBeInTheDocument();
    expect(screen.getByTestId('do-exercise-conclusion-body')).toHaveTextContent(
      `làm lại tối đa ${MAX_REDO_ATTEMPT} lần`,
    );
    expect(onComplete).toHaveBeenCalledTimes(3);
    expect(onComplete).toHaveBeenLastCalledWith(expect.objectContaining({ redoCount: 2 }));
    expect(MAX_REDO_ATTEMPT).toBe(2);
  });
});

describe('checkExerciseAnswer — chấm theo value contract', () => {
  it('string family — đúng correctAnswers[0]', () => {
    expect(checkExerciseAnswer(singleAnswerGapFill, 'whiteboard')).toBe(true);
    expect(checkExerciseAnswer(singleAnswerGapFill, 'board')).toBe(false);
  });

  it('ordered-ids — set khớp correctAnswers (thứ tự không bắt buộc)', () => {
    expect(checkExerciseAnswer(simplifySentence, ['w2', 'w4', 'w5'])).toBe(true);
    expect(checkExerciseAnswer(simplifySentence, ['w2', 'w4'])).toBe(false);
  });

  it('pairs-map dropdown — từng questionKey khớp correctPairs', () => {
    expect(checkExerciseAnswer(predictingAnswersFullQuestion, { q1: 'a1', q2: 'a2' })).toBe(true);
    expect(checkExerciseAnswer(predictingAnswersFullQuestion, { q1: 'a3', q2: 'a2' })).toBe(false);
  });

  it('vocab-categorize — nhóm option khớp correctPairs (đảo vị trí trong nhóm vẫn đúng)', () => {
    expect(checkExerciseAnswer(vocabCategorize, { o1: 'cat1', o2: 'cat1', o3: 'cat2', o4: 'cat2' })).toBe(true);
    expect(checkExerciseAnswer(vocabCategorize, { o1: 'cat2', o2: 'cat1', o3: 'cat2', o4: 'cat2' })).toBe(false);
  });

  it('completion-with-hint — blankKey → optionKey', () => {
    expect(checkExerciseAnswer(completionWithHint, { b1: 'o1' })).toBe(true);
    expect(checkExerciseAnswer(completionWithHint, { b1: 'o2' })).toBe(false);
  });

  it('connection-reading — đủ mọi nhóm đúng', () => {
    const all = ['c1w1', 'c1w2', 'c1w3', 'c2w1', 'c2w2', 'c2w3'];
    expect(checkExerciseAnswer(connectionReading, all)).toBe(true);
    expect(checkExerciseAnswer(connectionReading, all.slice(0, 3))).toBe(false);
  });

  it('không có đáp án kèm theo / chưa trả lời → null', () => {
    expect(checkExerciseAnswer(singleAnswerGapFill, undefined)).toBe(null);
    const noAnswer = { ...multipleChoice, correctAnswers: undefined };
    expect(checkExerciseAnswer(noAnswer, ['o1'])).toBe(null);
  });
});

describe('canAutoCheck — question kèm đáp án (footer Kiểm tra/Tiếp tục)', () => {
  it('family có correctAnswers/correctPairs → true; free-entry/None → false', () => {
    expect(canAutoCheck(multipleChoice)).toBe(true);
    expect(canAutoCheck(singleAnswerGapFill)).toBe(true);
    expect(canAutoCheck(predictingAnswersFullQuestion)).toBe(true);
    expect(canAutoCheck(vocabCategorize)).toBe(true);
    expect(canAutoCheck(connectionReading)).toBe(true);
    expect(canAutoCheck(completionWithHint)).toBe(true);
    // không kèm đáp án → false
    expect(canAutoCheck({ ...multipleChoice, correctAnswers: undefined })).toBe(false);
    // điền tự do (scorer chấm) → false
    expect(canAutoCheck(completionSentenceGapFill)).toBe(false);
  });
});
