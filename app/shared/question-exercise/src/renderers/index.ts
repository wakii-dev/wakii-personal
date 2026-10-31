// @wakii/question-exercise renderers — barrel. Import barrel = đăng ký 12
// renderer batch 1 (side-effect cố ý, idempotent — ExerciseRenderer host cũng
// tự gọi).
import { registerAllExerciseRenderers } from './registerAll';

export { registerAllExerciseRenderers } from './registerAll';
export {
  Dictation,
  approxTextWidth,
} from './Dictation';
export { DictationWithArrangement } from './DictationWithArrangement';
export { GapFill } from './GapFill';
export { VocabMatchingBase, VocabMatchingText, MatchAudioContent } from './VocabMatchingText';
export { VocabMatchingAudio } from './VocabMatchingAudio';
export { WordScramble } from './WordScramble';
export { SentenceArrangement } from './SentenceArrangement';
export { CompletionSentenceArrangement } from './CompletionSentenceArrangement';
export { ErrorDetection } from './ErrorDetection';
export { Repeating } from './Repeating';
export { SpeakingMiniMockSimple } from './SpeakingMiniMockSimple';
export { VocabLabeling } from './VocabLabeling';
// primitives doltech-port (parity anchored — do-exercise/ui/**)
export {
  AnswerLinePaper,
  AudioPlayButton,
  AudioPlayGlyph,
  DragGlyph,
  ExerciseCard,
  ExerciseHeading,
  EXERCISE_STYLES_CSS,
  EXERCISE_STYLES_ID,
  FieldLineInput,
  LetterBlank,
  LetterTile,
  MicGlyph,
  NumberChip,
  OptionCard,
  OptionCardText,
  RecordButtonPlaceholder,
  WordTile,
  ensureExerciseStyles,
  textBolder24,
  textMedium16,
  textSemiBold18,
  useExerciseStyles,
} from './shared';

registerAllExerciseRenderers();
