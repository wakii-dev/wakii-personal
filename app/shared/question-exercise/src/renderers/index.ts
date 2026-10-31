// @wakii/question-exercise renderers — barrel. Import barrel = đăng ký 36
// renderer (batch 1 + batch 2 + batch 3) (side-effect cố ý, idempotent —
// ExerciseRenderer host cũng tự gọi).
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
// batch 3 (dictation-MC + listening/matching + note-completion)
export { DictationSentenceMultipleChoice } from './DictationSentenceMultipleChoice';
export { DictationWordMultipleChoice } from './DictationWordMultipleChoice';
export { DictationGapFillMultipleChoice } from './DictationGapFillMultipleChoice';
export { DictationGapFillSelection } from './DictationGapFillSelection';
export { DictationWithTextArea } from './DictationWithTextArea';
export { ListeningTest } from './ListeningTest';
export { MatchingInfo } from './MatchingInfo';
export { MiniMentalModal } from './MiniMentalModal';
export { MultipleChoice } from './MultipleChoice';
export { NoteCompletionByParagraph } from './NoteCompletionByParagraph';
export { NoteCompletionBySentence } from './NoteCompletionBySentence';
export { NoteCompletionFullQuestion } from './NoteCompletionFullQuestion';
// primitives doltech-port (parity anchored — do-exercise/ui/**, shared/ui/**)
export {
  AnswerLinePaper,
  AudioBubbleAvatar,
  AudioButtonBlue,
  AudioButtonMedium,
  AudioPlayerFull,
  AudioPlayButton,
  AudioPlayGlyph,
  AudioWordLine,
  BlankAnswerText,
  BlankSelectBox,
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
  FieldDropdown,
  FieldLineInput,
  HideShowButton,
  HintSuggestion,
  ImageLargeWithAudio,
  LetterBlank,
  LetterButtonBlank,
  LetterTile,
  LineConnector,
  MicGlyph,
  MultiQuestionAudio,
  NumberChip,
  OptionCard,
  OptionCardText,
  OptionTextImageContent,
  OrderChip,
  ProcessTag,
  RecordButtonPlaceholder,
  SpeakIcon,
  SpeakerMiniButton,
  TextInputBox,
  WordButton,
  WordTile,
  WritingTextArea,
  approxTextWidth18,
  ensureExerciseStyles,
  exerciseH2,
  listeningSelectionKey,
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
