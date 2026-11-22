// 34/36. note-completion-by-paragraph — port doltech
// NoteCompletionByParagraphPage (SinglePageHeader "Note ý chính 1 đoạn" +
// ExerciseAudioListeningExercise LONG + BlockItemNoteCompletionByParagraphForm
// — completionForm PARAGRAPH (FormTypeParagraph — block text) | SENTENCES
// (FormTypeSentences — dòng đánh số), blank Slate = ExerciseFieldLineText
// min-width 64).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
import type { ExerciseRendererProps } from '../registry';
import type { NoteCompletionByParagraphQuestion } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import { NoteCompletionFlow, NoteCompletionShell } from './NoteCompletionShared';

export function NoteCompletionByParagraph({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  const q = question as NoteCompletionByParagraphQuestion;
  const answers = asPairsMap(value);

  const setAnswer = (blankKey: string, next: string) => {
    const updated = { ...answers };
    if (next === '') delete updated[blankKey];
    else updated[blankKey] = next;
    onChange(updated);
  };

  return (
    <NoteCompletionShell
      testId="note-completion-by-paragraph-card"
      title={q.title}
      hint={q.hint}
      audioUrl={q.audio?.url}
      disabled={disabled}
    >
      {q.formType === 'sentences' ? (
        // FormTypeSentences — Sentence flex baseline gap 6, số thứ tự black40
        <div className="form-type-sentences" data-testid="note-completion-sentences" style={{ display: 'grid', gap: 16 }}>
          {q.contents.map((content, index) => (
            <div key={content.id} style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span
                style={{
                  minWidth: 16,
                  fontSize: 14,
                  lineHeight: '20px',
                  fontWeight: 400,
                  color: colorsV2.black40,
                }}
              >
                {`${index + 1}.`}
              </span>
              <NoteCompletionFlow
                words={content.words}
                answers={answers}
                onBlankChange={setAnswer}
                disabled={disabled}
                testIdPrefix="ncp"
              />
            </div>
          ))}
        </div>
      ) : (
        // FormTypeParagraph — block text flow cho từng content
        <div className="form-type-paragraph" data-testid="note-completion-paragraph" style={{ display: 'grid', gap: 12 }}>
          {q.contents.map((content) => (
            <NoteCompletionFlow
              key={content.id}
              words={content.words}
              answers={answers}
              onBlankChange={setAnswer}
              disabled={disabled}
              testIdPrefix="ncp"
            />
          ))}
        </div>
      )}
    </NoteCompletionShell>
  );
}
