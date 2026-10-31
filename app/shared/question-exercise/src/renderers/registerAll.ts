// Đăng ký 12 renderer batch 1 vào registry (src/registry.ts) — idempotent.
// valueContract lấy TRỰC TIẾP từ EXERCISE_VALUE_CONTRACTS — không tay-chấm,
// registry không thể lệch types.ts (registry.spec chốt).
import { EXERCISE_VALUE_CONTRACTS } from '../types';
import { registerExerciseRenderer } from '../registry';

import { Dictation } from './Dictation';
import { DictationWithArrangement } from './DictationWithArrangement';
import { GapFill } from './GapFill';
import { VocabMatchingText } from './VocabMatchingText';
import { VocabMatchingAudio } from './VocabMatchingAudio';
import { WordScramble } from './WordScramble';
import { SentenceArrangement } from './SentenceArrangement';
import { CompletionSentenceArrangement } from './CompletionSentenceArrangement';
import { ErrorDetection } from './ErrorDetection';
import { Repeating } from './Repeating';
import { SpeakingMiniMockSimple } from './SpeakingMiniMockSimple';
import { VocabLabeling } from './VocabLabeling';

let registered = false;

/** Cắm 12 renderer batch 1 — gọi nhiều lần an toàn. */
export function registerAllExerciseRenderers(): void {
  if (registered) return;
  registerExerciseRenderer('dictation', {
    componentKey: 'Dictation',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation'],
    Component: Dictation,
  });
  registerExerciseRenderer('dictation-with-arrangement', {
    componentKey: 'DictationWithArrangement',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-with-arrangement'],
    Component: DictationWithArrangement,
  });
  registerExerciseRenderer('gap-fill', {
    componentKey: 'GapFill',
    valueContract: EXERCISE_VALUE_CONTRACTS['gap-fill'],
    Component: GapFill,
  });
  registerExerciseRenderer('vocab-matching-text', {
    componentKey: 'VocabMatchingText',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-matching-text'],
    Component: VocabMatchingText,
  });
  registerExerciseRenderer('vocab-matching-audio', {
    componentKey: 'VocabMatchingAudio',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-matching-audio'],
    Component: VocabMatchingAudio,
  });
  registerExerciseRenderer('word-scramble', {
    componentKey: 'WordScramble',
    valueContract: EXERCISE_VALUE_CONTRACTS['word-scramble'],
    Component: WordScramble,
  });
  registerExerciseRenderer('sentence-arrangement', {
    componentKey: 'SentenceArrangement',
    valueContract: EXERCISE_VALUE_CONTRACTS['sentence-arrangement'],
    Component: SentenceArrangement,
  });
  registerExerciseRenderer('completion-sentence-arrangement', {
    componentKey: 'CompletionSentenceArrangement',
    valueContract: EXERCISE_VALUE_CONTRACTS['completion-sentence-arrangement'],
    Component: CompletionSentenceArrangement,
  });
  registerExerciseRenderer('error-detection', {
    componentKey: 'ErrorDetection',
    valueContract: EXERCISE_VALUE_CONTRACTS['error-detection'],
    Component: ErrorDetection,
  });
  registerExerciseRenderer('repeating', {
    componentKey: 'Repeating',
    valueContract: EXERCISE_VALUE_CONTRACTS['repeating'],
    Component: Repeating,
  });
  registerExerciseRenderer('speaking-mini-mock-simple', {
    componentKey: 'SpeakingMiniMockSimple',
    valueContract: EXERCISE_VALUE_CONTRACTS['speaking-mini-mock-simple'],
    Component: SpeakingMiniMockSimple,
  });
  registerExerciseRenderer('vocab-labeling', {
    componentKey: 'VocabLabeling',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-labeling'],
    Component: VocabLabeling,
  });
  registered = true;
}
