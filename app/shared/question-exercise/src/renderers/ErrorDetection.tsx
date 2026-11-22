// 9/12. error-detection — port doltech ErrorDetectionPage
// (question-pages/ErrorDetectionPage/components/BlockItemErrorDetectionForm/
// ErrorDetectionViewBlankPlugin + ui/ExerciseTextCorrectHighlight): từ lỗi
// (word BLANK) hiển thị gạch ngang; bấm → mở input sửa (highlight box radius
// 8 viền gray20 khi editable/filled); nút × 32×32 gỡ (hover gray10).
//
// Value contract (HOI-9): indexed-corrections — Array<{index, correction}>
// (index = thứ tự ô lỗi 0-based, correction '' = đã gỡ — emit bản đã lọc).
import { useState } from 'react';

import type { ErrorDetectionQuestion } from '../types';
import type { ExerciseRendererProps } from '../registry';
import type { IndexedCorrection } from '../types';
import { ExerciseCard, ExerciseHeading, useExerciseStyles } from './shared';
import { colorsV2 } from '../../../dol-theme';

export function ErrorDetection({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as ErrorDetectionQuestion;
  const list = Array.isArray(value) ? (value as IndexedCorrection[]) : [];
  const errorWords = q.words.filter((w) => w.type === 'BLANK');
  const [editing, setEditing] = useState<string | null>(null);
  const correctionOf = (key: string): string | undefined => {
    const index = errorWords.findIndex((w) => w.key === key);
    return list.find((c) => c.index === index)?.correction;
  };

  const emit = (blankKey: string, correction: string) => {
    const index = errorWords.findIndex((w) => w.key === blankKey);
    const rest = list.filter((c) => c.index !== index);
    if (correction.trim() === '') {
      onChange(rest);
      return;
    }
    onChange([...rest, { index, correction: correction.trim() }].sort((a, b) => a.index - b.index));
  };

  return (
    <ExerciseCard testId="error-detection-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <div className="error-detection-view" style={{ lineHeight: '32px' }}>
        {q.words.map((word) => {
          if (word.type !== 'BLANK') {
            return (
              <span
                key={word.key}
                style={{ fontSize: 16, fontWeight: 500, color: colorsV2.neutral180 }}
              >
                {word.value}{' '}
              </span>
            );
          }
          const correction = correctionOf(word.key);
          const filled = Boolean(correction);
          const isEditing = editing === word.key;
          return (
            <span
              key={word.key}
              data-testid={`error-word-${word.key}`}
              onClick={() => {
                if (!disabled) setEditing(word.key);
              }}
              className={[
                'wke-correct-highlight',
                'wke-inner',
                isEditing || filled ? 'editable' : '',
                filled ? 'filled' : '',
                filled || isEditing ? 'strike' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                borderRadius: 8,
                overflow: 'hidden',
                margin: '0 2px',
                cursor: disabled ? 'default' : 'pointer',
              }}
            >
              {/* label = từ lỗi (gạch ngang khi có/đang nhập correction) */}
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 500,
                  color: colorsV2.neutral180,
                  padding: '4px 6px',
                  textDecoration: filled || isEditing ? 'line-through' : 'none',
                }}
              >
                {word.value}
              </span>
              {(isEditing || filled) && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input
                    data-testid={`error-input-${word.key}`}
                    value={correction ?? ''}
                    readOnly={disabled}
                    autoFocus={isEditing}
                    placeholder="sửa lỗi"
                    onChange={(e) => emit(word.key, e.target.value)}
                    style={{
                      border: 'none',
                      borderBottom: `2px solid ${colorsV2.blue100}`,
                      outline: 'none',
                      fontSize: 16,
                      fontWeight: 500,
                      padding: '4px 2px',
                      color: colorsV2.blue100,
                      background: 'transparent',
                      width: 96,
                    }}
                  />
                  {!disabled && (
                    <span
                      role="button"
                      aria-label="Gỡ sửa lỗi"
                      data-testid={`error-remove-${word.key}`}
                      className="wke-remove-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditing(null);
                        emit(word.key, '');
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 32,
                        height: 32,
                        cursor: 'pointer',
                        color: colorsV2.neutral140,
                        fontSize: 14,
                      }}
                    >
                      ✕
                    </span>
                  )}
                </span>
              )}
            </span>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
