// 55/55. connection-reading — port doltech ConnectionReadingPage
// (BlockItemConnectionReadingSentences — ConnectionReadingSentencesAnswer:
// ExerciseOptionPick per sentence: chip tròn 24×24 gray20/black70 + word flow
// wrap gap 8 WordTile; bấm từ nối tiếp — sai nhóm → incorrect 800ms reset
// (doltech playCorrectionSound + removeCurrentUserAnswers), đủ nhóm đúng →
// khoá correct + tự submit khi nối xong tất cả (wakii: khoá, KHÔNG tự submit —
// engine giữ nút Kiểm tra)).
//
// Value contract (HOI-9): ordered-ids — các word key đã chọn theo thứ tự bấm
// (nhóm đúng đã khoá vẫn nằm trong mảng).
import { useState } from 'react';

import type { ExerciseRendererProps } from '../registry';
import type { ConnectionReadingQuestion } from '../types';
import { asOrderedIds } from '../types';
import { colorsV2 } from '../../../dol-theme';
import { ExerciseCard, ExerciseHeading, WordTile, useExerciseStyles } from './shared';

export function ConnectionReading({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as ConnectionReadingQuestion;
  const picked = asOrderedIds(value);
  const [flash, setFlash] = useState<'correct' | 'incorrect' | null>(null);
  const groups = q.correctGroups ?? [];
  const pickedSet = new Set(picked);

  /** Nhóm đã khoá (đủ bộ) — doltech setUserAnswers({groupId, wordKey, isCorrect}). */
  const completedGroups = groups.filter((group) => group.items.every((key) => pickedSet.has(key)));
  const lockedKeys = new Set(completedGroups.flatMap((group) => group.items));

  const pick = (wordKey: string) => {
    if (disabled || lockedKeys.has(wordKey)) return;
    if (pickedSet.has(wordKey)) {
      // đã chọn → bỏ chọn (nếu chưa nằm trong nhóm khoá)
      onChange(picked.filter((key) => key !== wordKey));
      return;
    }
    const next = [...picked, wordKey];
    if (groups.length === 0) {
      // không có đáp án kèm theo (review data) — ghi nhận thẳng
      onChange(next);
      return;
    }
    const nextSet = new Set(next);
    // key bấm vào phải thuộc 1 nhóm CHƯA khoá và tương thích các key đang chọn
    const candidate = groups.find(
      (group) =>
        !completedGroups.includes(group) &&
        group.items.includes(wordKey) &&
        next.filter((key) => !group.items.includes(key)).length === 0,
    );
    if (!candidate) {
      // doltech: sai nhóm → removeCurrentUserAnswers NGAY (flash incorrect
      // 800ms chỉ là UI — reset selection tức thì)
      setFlash('incorrect');
      onChange([]);
      window.setTimeout(() => setFlash(null), 800);
      return;
    }
    onChange(next);
    if (candidate.items.every((key) => nextSet.has(key))) {
      setFlash('correct');
      window.setTimeout(() => setFlash(null), 800);
    }
  };

  return (
    <ExerciseCard testId="connection-reading-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemConnectionReadingSentences — verticalSpace(20) */}
      <div
        className="block-item-connection-reading-sentences"
        data-testid="connection-reading-sentences"
        style={{ display: 'grid', gap: 20 }}
      >
        {q.sentences.map((words, sentenceIndex) => (
          <div
            key={`sentence-${sentenceIndex}`}
            data-testid={`connection-reading-sentence-${sentenceIndex}`}
            className="exercise-option-pick"
            style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 16 }}
          >
            <span style={{ paddingTop: 6 }}>
              <span
                className="question-item"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  width: 24,
                  height: 24,
                  backgroundColor: colorsV2.gray20,
                  color: colorsV2.black70,
                  borderRadius: 32,
                  fontSize: 12,
                  lineHeight: '20px',
                  fontWeight: 600,
                }}
              >
                {sentenceIndex + 1}
              </span>
            </span>
            <span className="option-list" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {words.map((word) => {
                const selected = pickedSet.has(word.key);
                const status = lockedKeys.has(word.key) ? 'correct' : flash === 'incorrect' && selected ? 'incorrect' : 'default';
                return (
                  <WordTile
                    key={word.key}
                    testId={`connection-reading-word-${word.key}`}
                    text={word.value}
                    selected={selected}
                    status={status === 'correct' ? 'correct' : status === 'incorrect' ? 'incorrect' : 'default'}
                    disabled={disabled}
                    onClick={() => pick(word.key)}
                  />
                );
              })}
            </span>
          </div>
        ))}
      </div>
    </ExerciseCard>
  );
}
