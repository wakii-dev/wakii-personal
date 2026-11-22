// 35/36. note-completion-by-sentence — port doltech
// NoteCompletionBySentencePage (ExerciseAudioListeningExercise viewMode SHORT
// + BlockItemNoteCompletionBySentenceForm — completionForm.content đơn,
// blank Slate = ExerciseFieldLineText min-width 64).
// doltech SHORT player (ShortAudioPlayer) — wakii dùng chung AudioPlayerFull
// mock (1 player đơn giản; độ khác biệt chỉ media, không phải interaction).
//
// Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
import type { ExerciseRendererProps } from '../registry';
import type { NoteCompletionBySentenceQuestion } from '../types';
import { asPairsMap } from '../types';
import { NoteCompletionFlow, NoteCompletionShell } from './NoteCompletionShared';

export function NoteCompletionBySentence({
  question,
  value,
  onChange,
  disabled,
}: ExerciseRendererProps) {
  const q = question as NoteCompletionBySentenceQuestion;
  const answers = asPairsMap(value);

  const setAnswer = (blankKey: string, next: string) => {
    const updated = { ...answers };
    if (next === '') delete updated[blankKey];
    else updated[blankKey] = next;
    onChange(updated);
  };

  return (
    <NoteCompletionShell
      testId="note-completion-by-sentence-card"
      title={q.title}
      hint={q.hint}
      audioUrl={q.audio?.url}
      disabled={disabled}
    >
      <NoteCompletionFlow
        words={q.words}
        answers={answers}
        onBlankChange={setAnswer}
        disabled={disabled}
        testIdPrefix="ncs"
      />
    </NoteCompletionShell>
  );
}
