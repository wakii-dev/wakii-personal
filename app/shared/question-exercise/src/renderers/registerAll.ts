// Đăng ký 55 renderer (batch 1 + batch 2 + batch 3 + batch 4) vào registry
// (src/registry.ts) — idempotent. valueContract lấy TRỰC TIẾP từ
// EXERCISE_VALUE_CONTRACTS — không tay-chấm, registry không thể lệch types.ts
// (registry.spec chốt).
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
// batch 3 (dictation-MC + listening/matching + note-completion)
import { DictationSentenceMultipleChoice } from './DictationSentenceMultipleChoice';
import { DictationWordMultipleChoice } from './DictationWordMultipleChoice';
import { DictationGapFillMultipleChoice } from './DictationGapFillMultipleChoice';
import { DictationGapFillSelection } from './DictationGapFillSelection';
import { DictationWithTextArea } from './DictationWithTextArea';
import { ListeningTest } from './ListeningTest';
import { MatchingInfo } from './MatchingInfo';
import { MiniMentalModal } from './MiniMentalModal';
import { MultipleChoice } from './MultipleChoice';
import { NoteCompletionByParagraph } from './NoteCompletionByParagraph';
import { NoteCompletionBySentence } from './NoteCompletionBySentence';
import { NoteCompletionFullQuestion } from './NoteCompletionFullQuestion';
// batch 4 (19 types cuối — completion family + predicting + simplify + vocab)
import { PredictingAnswersBySentence } from './PredictingAnswersBySentence';
import { PredictingAnswersFullQuestion } from './PredictingAnswersFullQuestion';
import { SentenceBuilding } from './SentenceBuilding';
import { SimplifySentence } from './SimplifySentence';
import { SimplifySentenceMainIdea } from './SimplifySentenceMainIdea';
import { SingleAnswerGapFill } from './SingleAnswerGapFill';
import { VocabCategorize } from './VocabCategorize';
import { VocabMatchingImage } from './VocabMatchingImage';
import { VocabSpot } from './VocabSpot';
import { VocabWordCompletion } from './VocabWordCompletion';
import { VocabWordMultipleChoice } from './VocabWordMultipleChoice';
import { VocabWordMultipleChoiceAudio } from './VocabWordMultipleChoiceAudio';
import { CompletionConversationMultipleChoice } from './CompletionConversationMultipleChoice';
import { CompletionSentenceGapFill } from './CompletionSentenceGapFill';
import { CompletionSentenceMultipleChoice } from './CompletionSentenceMultipleChoice';
import { CompletionWithGivenLetters } from './CompletionWithGivenLetters';
import { CompletionWithHint } from './CompletionWithHint';
import { CompletionWithoutHint } from './CompletionWithoutHint';
import { ConnectionReading } from './ConnectionReading';

let registered = false;

/** Cắm 55 renderer batch 1+2+3+4 — gọi nhiều lần an toàn. */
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
  // ── batch 3 (dictation-MC + listening/matching + note-completion) ──
  registerExerciseRenderer('dictation-sentence-multiple-choice', {
    componentKey: 'DictationSentenceMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-sentence-multiple-choice'],
    Component: DictationSentenceMultipleChoice,
  });
  registerExerciseRenderer('dictation-word-multiple-choice', {
    componentKey: 'DictationWordMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-word-multiple-choice'],
    Component: DictationWordMultipleChoice,
  });
  registerExerciseRenderer('dictation-gap-fill-multiple-choice', {
    componentKey: 'DictationGapFillMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-gap-fill-multiple-choice'],
    Component: DictationGapFillMultipleChoice,
  });
  registerExerciseRenderer('dictation-gap-fill-selection', {
    componentKey: 'DictationGapFillSelection',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-gap-fill-selection'],
    Component: DictationGapFillSelection,
  });
  registerExerciseRenderer('dictation-with-text-area', {
    componentKey: 'DictationWithTextArea',
    valueContract: EXERCISE_VALUE_CONTRACTS['dictation-with-text-area'],
    Component: DictationWithTextArea,
  });
  registerExerciseRenderer('listening-test', {
    componentKey: 'ListeningTest',
    valueContract: EXERCISE_VALUE_CONTRACTS['listening-test'],
    Component: ListeningTest,
  });
  registerExerciseRenderer('matching-info', {
    componentKey: 'MatchingInfo',
    valueContract: EXERCISE_VALUE_CONTRACTS['matching-info'],
    Component: MatchingInfo,
  });
  registerExerciseRenderer('mini-mental-modal', {
    componentKey: 'MiniMentalModal',
    valueContract: EXERCISE_VALUE_CONTRACTS['mini-mental-modal'],
    Component: MiniMentalModal,
  });
  registerExerciseRenderer('multiple-choice', {
    componentKey: 'MultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['multiple-choice'],
    Component: MultipleChoice,
  });
  registerExerciseRenderer('note-completion-by-paragraph', {
    componentKey: 'NoteCompletionByParagraph',
    valueContract: EXERCISE_VALUE_CONTRACTS['note-completion-by-paragraph'],
    Component: NoteCompletionByParagraph,
  });
  registerExerciseRenderer('note-completion-by-sentence', {
    componentKey: 'NoteCompletionBySentence',
    valueContract: EXERCISE_VALUE_CONTRACTS['note-completion-by-sentence'],
    Component: NoteCompletionBySentence,
  });
  registerExerciseRenderer('note-completion-full-question', {
    componentKey: 'NoteCompletionFullQuestion',
    valueContract: EXERCISE_VALUE_CONTRACTS['note-completion-full-question'],
    Component: NoteCompletionFullQuestion,
  });
  // ── batch 4 (19 types cuối) ──
  registerExerciseRenderer('predicting-answers-by-sentence', {
    componentKey: 'PredictingAnswersBySentence',
    valueContract: EXERCISE_VALUE_CONTRACTS['predicting-answers-by-sentence'],
    Component: PredictingAnswersBySentence,
  });
  registerExerciseRenderer('predicting-answers-full-question', {
    componentKey: 'PredictingAnswersFullQuestion',
    valueContract: EXERCISE_VALUE_CONTRACTS['predicting-answers-full-question'],
    Component: PredictingAnswersFullQuestion,
  });
  registerExerciseRenderer('sentence-building', {
    componentKey: 'SentenceBuilding',
    valueContract: EXERCISE_VALUE_CONTRACTS['sentence-building'],
    Component: SentenceBuilding,
  });
  registerExerciseRenderer('simplify-sentence', {
    componentKey: 'SimplifySentence',
    valueContract: EXERCISE_VALUE_CONTRACTS['simplify-sentence'],
    Component: SimplifySentence,
  });
  registerExerciseRenderer('simplify-sentence-main-idea', {
    componentKey: 'SimplifySentenceMainIdea',
    valueContract: EXERCISE_VALUE_CONTRACTS['simplify-sentence-main-idea'],
    Component: SimplifySentenceMainIdea,
  });
  registerExerciseRenderer('single-answer-gap-fill', {
    componentKey: 'SingleAnswerGapFill',
    valueContract: EXERCISE_VALUE_CONTRACTS['single-answer-gap-fill'],
    Component: SingleAnswerGapFill,
  });
  registerExerciseRenderer('vocab-categorize', {
    componentKey: 'VocabCategorize',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-categorize'],
    Component: VocabCategorize,
  });
  registerExerciseRenderer('vocab-matching-image', {
    componentKey: 'VocabMatchingImage',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-matching-image'],
    Component: VocabMatchingImage,
  });
  registerExerciseRenderer('vocab-spot', {
    componentKey: 'VocabSpot',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-spot'],
    Component: VocabSpot,
  });
  registerExerciseRenderer('vocab-word-completion', {
    componentKey: 'VocabWordCompletion',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-word-completion'],
    Component: VocabWordCompletion,
  });
  registerExerciseRenderer('vocab-word-multiple-choice', {
    componentKey: 'VocabWordMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-word-multiple-choice'],
    Component: VocabWordMultipleChoice,
  });
  registerExerciseRenderer('vocab-word-multiple-choice-audio', {
    componentKey: 'VocabWordMultipleChoiceAudio',
    valueContract: EXERCISE_VALUE_CONTRACTS['vocab-word-multiple-choice-audio'],
    Component: VocabWordMultipleChoiceAudio,
  });
  registerExerciseRenderer('completion-conversation-multiple-choice', {
    componentKey: 'CompletionConversationMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['completion-conversation-multiple-choice'],
    Component: CompletionConversationMultipleChoice,
  });
  registerExerciseRenderer('completion-sentence-gap-fill', {
    componentKey: 'CompletionSentenceGapFill',
    valueContract: EXERCISE_VALUE_CONTRACTS['completion-sentence-gap-fill'],
    Component: CompletionSentenceGapFill,
  });
  registerExerciseRenderer('completion-sentence-multiple-choice', {
    componentKey: 'CompletionSentenceMultipleChoice',
    valueContract: EXERCISE_VALUE_CONTRACTS['completion-sentence-multiple-choice'],
    Component: CompletionSentenceMultipleChoice,
  });
  registerExerciseRenderer('completion-with-given-letters', {
    componentKey: 'CompletionWithGivenLetters',
    valueContract: EXERCISE_VALUE_CONTRACTS['completion-with-given-letters'],
    Component: CompletionWithGivenLetters,
  });
  registerExerciseRenderer('completion-with-hint', {
    componentKey: 'CompletionWithHint',
    valueContract: EXERCISE_VALUE_CONTRACTS['completion-with-hint'],
    Component: CompletionWithHint,
  });
  registerExerciseRenderer('completion-without-hint', {
    componentKey: 'CompletionWithoutHint',
    valueContract: EXERCISE_VALUE_CONTRACTS['completion-without-hint'],
    Component: CompletionWithoutHint,
  });
  registerExerciseRenderer('connection-reading', {
    componentKey: 'ConnectionReading',
    valueContract: EXERCISE_VALUE_CONTRACTS['connection-reading'],
    Component: ConnectionReading,
  });
  registered = true;
}
