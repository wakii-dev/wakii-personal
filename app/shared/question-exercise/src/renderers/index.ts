// @wakii/question-exercise renderers — barrel. Import barrel = đăng ký 24
// renderer (batch 1 + batch 2) (side-effect cố ý, idempotent — ExerciseRenderer
// host cũng tự gọi).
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
// batch 2 (audio-family)
export { VocabListeningAndGapFill } from './VocabListeningAndGapFill';
export { VocabListeningCompletion } from './VocabListeningCompletion';
export { VocabListeningMultipleChoice } from './VocabListeningMultipleChoice';
export { VocabIllustratedListeningTextArea } from './VocabIllustratedListeningTextArea';
export { VocabIllustratedListeningWordMultipleChoice } from './VocabIllustratedListeningWordMultipleChoice';
export { VocabIllustratedListeningWordScramble } from './VocabIllustratedListeningWordScramble';
export { Conversation } from './Conversation';
export { RepeatingSimple } from './RepeatingSimple';
export { SpeakingMiniMockCueCard } from './SpeakingMiniMockCueCard';
export { SpeakingMiniMockImage } from './SpeakingMiniMockImage';
export { DictationConnectionAndRelationship } from './DictationConnectionAndRelationship';
export { DictationSentenceMainIdea } from './DictationSentenceMainIdea';
// primitives doltech-port (parity anchored — do-exercise/ui/**, shared/ui/**)
export {
  AnswerLinePaper,
  AudioButtonBlue,
  AudioButtonMedium,
  AudioPlayButton,
  AudioPlayGlyph,
  BubbleAvatar,
  ConversationBubble,
  ConversationLine,
  CueCard,
  DragGlyph,
  EmptyWordBox,
  ExerciseCard,
  ExerciseHeading,
  ExerciseImage,
  EXERCISE_STYLES_CSS,
  EXERCISE_STYLES_ID,
  FieldLineInput,
  HideShowButton,
  HintSuggestion,
  ImageLargeWithAudio,
  LetterBlank,
  LetterButtonBlank,
  LetterTile,
  MicGlyph,
  MultiQuestionAudio,
  NumberChip,
  OptionCard,
  OptionCardText,
  OrderChip,
  RecordButtonPlaceholder,
  SpeakIcon,
  SpeakerMiniButton,
  TextInputBox,
  WordButton,
  WordTile,
  approxTextWidth18,
  ensureExerciseStyles,
  exerciseH2,
  textBold16,
  textBold18,
  textBolder14,
  textBolder16,
  textBolder24,
  textMedium14,
  textMedium16,
  textMedium18,
  textRegular14,
  textRegular16,
  textSemiBold18,
  useExerciseStyles,
} from './shared';

registerAllExerciseRenderers();
