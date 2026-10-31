// ExercisePage — host /exercise/:exerciseId cho engine DoExercise
// (@wakii/fe-shared/question-exercise — 55 renderer + state-machine
// LOADING→INTRODUCTION→QUESTION/BREAK/TEXT→CONCLUSION, MAX_REDO_ATTEMPT=2).
// Dữ liệu demo cục bộ (dictation demo) — nối exercise-svc sau: fetch flow
// theo :exerciseId rồi truyền vào <DoExercise flow={...}>.
import { useState } from 'react';
import { useParams } from 'react-router';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  DoExercise,
  type DictationQuestion,
  type ExerciseFlow,
  type ExerciseOutcome,
} from '@wakii/fe-shared/question-exercise';

function dictationDemo(id: string, title: string, words: [string, string][]): DictationQuestion {
  return {
    id,
    type: 'dictation',
    title,
    words: words.flatMap(([text, blank], index) => [
      { key: `${id}-t${index}`, value: text, type: 'TEXT' as const },
      ...(blank
        ? [{ key: `${id}-b${index}`, value: blank, type: 'BLANK' as const }]
        : []),
    ]),
  };
}

function demoFlow(exerciseId?: string): ExerciseFlow {
  return {
    id: exerciseId ?? 'shell-exercise-demo',
    steps: [
      {
        id: 'intro',
        type: 'INTRODUCTION',
        title: 'Bài tập nghe hôm nay',
        description: 'Nghe và điền từ còn thiếu vào chỗ trống.',
      },
      {
        id: 'q1',
        type: 'QUESTION',
        question: dictationDemo('shell-q1', 'Câu 1 — Nghe và điền', [
          ['The', 'sun'],
          ['is', 'shining'],
          ['today', ''],
        ]),
      },
      { id: 'break', type: 'BREAK', title: 'Giải lao', description: 'Nghỉ 1 phút rồi làm tiếp.' },
      {
        id: 'q2',
        type: 'QUESTION',
        question: dictationDemo('shell-q2', 'Câu 2 — Nghe và điền', [
          ['She', 'loves'],
          ['green', 'tea'],
          ['', ''],
        ]),
      },
    ],
  };
}

/** Tổng kết sau CONCLUSION — thay bằng navigate sang result surface sau. */
function OutcomeBanner({ outcome }: { outcome: ExerciseOutcome }) {
  return (
    <div style={{ display: 'grid', gap: 8, justifyItems: 'center', padding: 32 }}>
      <strong>
        {outcome.flowId}: {outcome.correct}/{outcome.total} câu đúng
        {outcome.redoCount > 0 ? ` (làm lại ${outcome.redoCount} lần)` : ''}
      </strong>
      <span style={{ color: colorsV2.neutral140, fontSize: 14 }}>Reload để làm lại demo.</span>
    </div>
  );
}

export function ExercisePage() {
  const { exerciseId } = useParams();
  const [outcome, setOutcome] = useState<ExerciseOutcome | null>(null);
  if (outcome) {
    return <OutcomeBanner outcome={outcome} />;
  }
  return <DoExercise flow={demoFlow(exerciseId)} onComplete={setOutcome} />;
}
