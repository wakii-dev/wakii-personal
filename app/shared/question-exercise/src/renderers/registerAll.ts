// Đăng ký 24 renderer (batch 1 + batch 2) vào registry (src/registry.ts) —
// idempotent. valueContract lấy TRỰC TIẾP từ EXERCISE_VALUE_CONTRACTS — không
// tay-chấm, registry không thể lệch types.ts (registry.spec chốt).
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
// batch 2 (audio-family)
import { VocabListeningAndGapFill } from './VocabListeningAndGapFill';
import { VocabListeningCompletion } from './VocabListeningCompletion';
import { VocabListeningMultipleChoice } from './VocabListeningMultipleChoice';
import { VocabIllustratedListeningTextArea } from './VocabIllustratedListeningTextArea';
import { VocabIllustratedListeningWordMultipleChoice } from './VocabIllustratedListeningWordMultipleChoice';
import { VocabIllustratedListeningWordScramble } from './VocabIllustratedListeningWordScramble';
import { Conversation } from './Conversation';
import { RepeatingSimple } from './RepeatingSimple';
import { SpeakingMiniMockCueCard } from './SpeakingMiniMockCueCard';
import { SpeakingMiniMockImage } from './SpeakingMiniMockImage';
import { DictationConnectionAndRelationship } from './DictationConnectionAndRelationship';
import { DictationSentenceMainIdea } from './DictationSentenceMainIdea';

let registered = false;

/** Cắm 24 renderer batch 1+2 — gọi nhiều lần an toàn. */
export function registerAllExerciseRenderers(): void {
  if (registered) return;
  // ── batch 1 ──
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
  // ── batch 2 (audio-family) ──
  registerExerciseRenderer('vocab-listening-and-gap-fill', {
    componentKey: 'VocabListeningAndGapFill',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-listening-and-gap-fill'],
    Component: VocabListeningAndGapFill,
  });
  registerExerciseRenderer('vocab-listening-completion', {
    componentKey: 'VocabListeningCompletion',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-listening-completion'],
    Component: VocabListeningCompletion,
  });
  registerExerciseRenderer('vocab-listening-multiple-choice', {
    componentKey: 'VocabListeningMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-listening-multiple-choice'],
    Component: VocabListeningMultipleChoice,
  });
  registerExerciseRenderer('vocab-illustrated-listening-text-area', {
    componentKey: 'VocabIllustratedListeningTextArea',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-illustrated-listening-text-area'],
    Component: VocabIllustratedListeningTextArea,
  });
  registerExerciseRenderer('vocab-illustrated-listening-word-multiple-choice', {
    componentKey: 'VocabIllustratedListeningWordMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-illustrated-listening-word-multiple-choice'],
    Component: VocabIllustratedListeningWordMultipleChoice,
  });
  registerExerciseRenderer('vocab-illustrated-listening-word-scramble', {
    componentKey: 'VocabIllustratedListeningWordScramble',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-illustrated-listening-word-scramble'],
    Component: VocabIllustratedListeningWordScramble,
  });
  registerExerciseRenderer('conversation', {
    componentKey: 'Conversation',
    valueContract: EXERCISE_VALUE_CONTRACTS['conversation'],
    Component: Conversation,
  });
  registerExerciseRenderer('repeating-simple', {
    componentKey: 'RepeatingSimple',
    valueContract: EXERCISE_VALUE_CONTRACTS['repeating-simple'],
    Component: RepeatingSimple,
  });
  registerExerciseRenderer('speaking-mini-mock-cue-card', {
    componentKey: 'SpeakingMiniMockCueCard',
    valueContract: EXERCISE_VALUE_CONTRACTS['speaking-mini-mock-cue-card'],
    Component: SpeakingMiniMockCueCard,
  });
  registerExerciseRenderer('speaking-mini-mock-image', {
    componentKey: 'SpeakingMiniMockImage',
    valueContract: EXERCISE_VALUE_CONTRACTS['speaking-mini-mock-image'],
    Component: SpeakingMiniMockImage,
  });
  registerExerciseRenderer('dictation-connection-and-relationship', {
    componentKey: 'DictationConnectionAndRelationship',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-connection-and-relationship'],
    Component: DictationConnectionAndRelationship,
  });
  registerExerciseRenderer('dictation-sentence-main-idea', {
    componentKey: 'DictationSentenceMainIdea',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-sentence-main-idea'],
    Component: DictationSentenceMainIdea,
  });
  registered = true;
}
