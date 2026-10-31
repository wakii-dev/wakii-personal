// 36/36. note-completion-full-question — port doltech
// NoteCompletionFullQuestionPage (ExerciseAudioListeningExercise LONG +
// BlockListNoteCompletionFullQuestionForms: mỗi đoạn — header "Đoạn N"
// medium/14-20 black60 + title ExerciseH2 + BlockItemForm theo formType
// PARAGRAPH/SENTENCES, blank Slate = ExerciseFieldLineText min-width 64).
// doltech userAnswers [{paragraphId, blanks:[{blankKey, answer}]}] — wakii
// phẳng hoá: blankKey unique toàn question.
//
// Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
import type { ExerciseRendererProps } from '../registry';
import type { NoteCompletionFullQuestionQuestion } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import { NoteCompletionFlow, NoteCompletionShell } from './NoteCompletionShared';
import { exerciseH2 } from './shared';

export function NoteCompletionFullQuestion({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  const q = question as NoteCompletionFullQuestionQuestion;
  const answers = asPairsMap(value);

  const setAnswer = (blankKey: string, next: string) => {
    const updated = { ...answers };
    if (next === '') delete updated[blankKey];
    else updated[blankKey] = next;
    onChange(updated);
  };

  return (
    <NoteCompletionShell
      testId="note-completion-full-question-card"
      title={q.title}
      hint={q.hint}
      audioUrl={q.audio?.url}
      disabled={disabled}
    >
      <div
        className="block-list-note-completion-full-question-forms"
        data-testid="note-completion-full-list"
        style={{ display: 'grid', gap: 40 }}
      >
        {q.questions.map((item, index) => (
          <div
            key={item.id}
            data-testid={`note-completion-paragraph-${item.id}`}
            style={{ display: 'grid', gap: 12 }}
          >
            <div>
              <div style={{ marginBottom: 4, fontSize: 14, lineHeight: '20px', fontWeight: 500, color: colorsV2.black60 }}>
                {`Đoạn ${index + 1}`}
              </div>
              {item.title ? <div style={exerciseH2}>{item.title}</div> : null}
            </div>
            {item.formType === 'sentences' ? (
              <div style={{ display: 'grid', gap: 16 }}>
                {item.contents.map((content, contentIndex) => (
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
                      {`${contentIndex + 1}.`}
                    </span>
                    <NoteCompletionFlow
                      words={content.words}
                      answers={answers}
                      onBlankChange={setAnswer}
                      disabled={disabled}
                      testIdPrefix={`ncf-${item.id}`}
                    />
                  </div>
                ))}
              </div>
            ) : (
              item.contents.map((content) => (
                <NoteCompletionFlow
                  key={content.id}
                  words={content.words}
                  answers={answers}
                  onBlankChange={setAnswer}
                  disabled={disabled}
                  testIdPrefix={`ncf-${item.id}`}
                />
              ))
            )}
          </div>
        ))}
      </div>
    </NoteCompletionShell>
  );
}
