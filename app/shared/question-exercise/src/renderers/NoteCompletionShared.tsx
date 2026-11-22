// Note-completion family (34–36) — phần dùng chung:
//  - AudioListeningExercise LONG = AudioPlayerFull (doltech
//    ExerciseAudioListeningExercise viewMode LONG → ExerciseAudioFull);
//  - Form PARAGRAPH = block text flow (doltech FormTypeParagraph —
//    CompletionFormView từng content);
//  - Form SENTENCES = dòng đánh số `1.` regular/14-20 black40 + flow
//    (doltech FormTypeSentences — Sentence flex baseline gap 6);
//  - Blank inline = ExerciseFieldLineText min-width 64 (doltech
//    NoteCompletion*BlankPluginItem input{min-width:64px}).
import type { ReactNode } from 'react';

import type { ExerciseWord } from '../types';
import { AudioPlayerFull, ExerciseCard, ExerciseHeading, FieldLineInput, useExerciseStyles } from './shared';
import { colorsV2 } from '../../../dol-theme';

export interface NoteCompletionBlankProps {
  answers: Record<string, string>;
  onBlankChange: (blankKey: string, next: string) => void;
  disabled?: boolean;
}

/** Khung chung: heading + audio LONG + form content (doltech page body). */
export function NoteCompletionShell({
  title,
  hint,
  audioUrl,
  testId,
  disabled,
  children,
}: {
  title?: string;
  hint?: string;
  audioUrl?: string;
  testId: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  useExerciseStyles();
  return (
    <ExerciseCard testId={testId}>
      <ExerciseHeading title={title} hint={hint} />
      {audioUrl ? <AudioPlayerFull testId={`${testId}-audio-full`} url={audioUrl} disabled={disabled} /> : null}
      {children}
    </ExerciseCard>
  );
}

/** 1 form block — words flow với blank inline (doltech CompletionFormView). */
export function NoteCompletionFlow({
  words,
  answers,
  onBlankChange,
  disabled,
  testIdPrefix,
}: {
  words: ExerciseWord[];
  answers: Record<string, string>;
  onBlankChange: (blankKey: string, next: string) => void;
  disabled?: boolean;
  testIdPrefix: string;
}) {
  return (
    <div
      className="form-type-summary"
      style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16, rowGap: 8, alignItems: 'center' }}
    >
      {words.map((word) => {
        if (word.type === 'BLANK') {
          return (
            <span key={word.key} style={{ display: 'inline-flex', alignItems: 'center' }}>
              <FieldLineInput
                testId={`${testIdPrefix}-blank-${word.key}`}
                value={answers[word.key] ?? ''}
                placeholder="…"
                disabled={disabled}
                onChange={(next) => onBlankChange(word.key, next)}
              />
            </span>
          );
        }
        return (
          <span key={word.key} style={{ fontSize: 16, lineHeight: '24px', fontWeight: 500, color: colorsV2.black100 }}>
            {word.value}
          </span>
        );
      })}
    </div>
  );
}
