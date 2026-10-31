// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-exercise — types (HOI-9): batch 1 (12 interactive types)
// + batch 2 (12 types audio-family — port 1:1 doltech question-pages).
//
// Nguồn spec (READ-ONLY): doltech libs/domains/exercise-v2/src/lib/do-exercise/
//  - Engine: DoExercise.tsx + shared/utils/constants.ts (ExerciseTestTypeEnum)
//    — flow page Loading → Introduction → {Question | Break | Text}* →
//    Conclusion (→ Ending). MAX_REDO_ATTEMPT = 2 lấy từ app entry
//    apps/course-exercise-v2/pages/user-exercise/[exerciseId]/index.tsx.
//  - 24 question-pages/*/ (mỗi renderer ghi anchor file doltech ở header).
//
// Word-shape chung theo doltech shared/utils/page-types/common-types.ts:
// script/passage là dãy word {key, value, type} với type ∈ TEXT | PUNCTUATION
// | BLANK (ExerciseWordTypeEnum / ExerciseGapfillWordTypeEnum — cùng giá trị).
// ─────────────────────────────────────────────────────────────────────────────

// ── Engine (do-exercise flow) ────────────────────────────────────────────────

/** Phase của 1 exercise page — mirror ExerciseTestTypeEnum (doltech constants.ts). */
export const EXERCISE_PAGE_TYPES = [
  'LOADING',
  'INTRODUCTION',
  'QUESTION',
  'BREAK',
  'TEXT',
  'CONCLUSION',
  'ENDING',
] as const;

export type ExercisePageType = (typeof EXERCISE_PAGE_TYPES)[number];

/** 1 page trong exercise — tối giản cho host render flow (content theo type). */
export interface ExercisePage {
  id: string;
  type: ExercisePageType;
}

/**
 * Số lần làm lại tối đa của 1 exercise — doltech
 * apps/course-exercise-v2/pages/user-exercise/[exerciseId]/index.tsx
 * ("Bài này đã được làm lại tối đa 2 lần"). Engine wakii khoá bằng hằng số
 * chung này thay vì copy ở mỗi entry.
 */
export const MAX_REDO_ATTEMPT = 2;

// ── Word / option primitives (doltech common-types) ──────────────────────────

/** Loại word trong script/passage — ExerciseWordTypeEnum (doltech cùng giá trị). */
export type ExerciseWordType = 'TEXT' | 'PUNCTUATION' | 'BLANK';

/** Word trong script/passage — doltech WordModel {key, value, type}. */
export interface ExerciseWord {
  key: string;
  value: string;
  type: ExerciseWordType;
  /** Hint nghĩa của word (ItemGapFillLine gạch chân + tooltip). */
  meaning?: string;
}

/** Option chọn/kéo — doltech ArrangementWordModel {key, value}. */
export interface ExerciseOption {
  key: string;
  value: string;
}

/** Ảnh đính kèm — doltech {path, name} (s3ToCDN bên host). */
export interface ExerciseImageAsset {
  path: string;
  name?: string;
}

/** Audio đính kèm — url đã resolve CDN. */
export interface ExerciseAudioAsset {
  url: string;
}

// ── 24 question types (batch 1 + batch 2) ────────────────────────────────────

export const EXERCISE_QUESTION_TYPES = [
  // batch 1 (HOI-9)
  'dictation',
  'dictation-with-arrangement',
  'gap-fill',
  'vocab-matching-text',
  'vocab-matching-audio',
  'word-scramble',
  'sentence-arrangement',
  'completion-sentence-arrangement',
  'error-detection',
  'repeating',
  'speaking-mini-mock-simple',
  'vocab-labeling',
  // batch 2 (audio-family — doltech question-pages, đúng thứ tự brief)
  'vocab-listening-and-gap-fill',
  'vocab-listening-completion',
  'vocab-listening-multiple-choice',
  'vocab-illustrated-listening-text-area',
  'vocab-illustrated-listening-word-multiple-choice',
  'vocab-illustrated-listening-word-scramble',
  'conversation',
  'repeating-simple',
  'speaking-mini-mock-cue-card',
  'speaking-mini-mock-image',
  'dictation-connection-and-relationship',
  'dictation-sentence-main-idea',
] as const;

export type ExerciseQuestionType = (typeof EXERCISE_QUESTION_TYPES)[number];

interface QuestionBase {
  id: string;
  /** Tiêu đề câu hỏi (doltech data.question → Heading title). */
  title?: string;
  /** Gợi ý (doltech data.hint.content → Heading hint). */
  hint?: string;
}

/**
 * 1. Dictation — DictationPage FormModeGapFill: script thành dãy word, TEXT
 * hiển thị readonly, BLANK là ô điền (ExerciseFieldLineText) trên answer-line
 * paper. Value = TOÀN BÀI text đã điền (string).
 */
export interface DictationQuestion extends QuestionBase {
  type: 'dictation';
  words: ExerciseWord[];
}

/**
 * 2. DictationWithArrangement — DictationWithArrangementPage: nghe audio rồi
 * xếp từ (ArrangementAnswerSheet + ArrangementWordSelection, click-fill).
 * Value = ordered ids (mảng option key theo thứ tự đặt vào).
 */
export interface DictationWithArrangementQuestion extends QuestionBase {
  type: 'dictation-with-arrangement';
  audio?: ExerciseAudioAsset;
  /** Script gốc — số ô trống = word không phải PUNCTUATION. */
  script: ExerciseWord[];
  /** Ngân hàng từ đã trộn (arrangement.words, gồm cả từ gây nhiễu). */
  options: ExerciseOption[];
}

/**
 * 3. GapFill — DictationGapFillPage (GapFillBlankPlugin): passage có blank,
 * điền tay từng blank. Value = map blankKey → answer.
 */
export interface GapFillQuestion extends QuestionBase {
  type: 'gap-fill';
  audio?: ExerciseAudioAsset;
  words: ExerciseWord[];
}

/** Cột phải của matching — kèm audio cho vocab-matching-audio. */
export interface MatchOption extends ExerciseOption {
  audio?: ExerciseAudioAsset;
}

/**
 * 4/5. VocabMatchingText|Audio — VocabMatching{Text,Audio}Page
 * (MatchingAnswerSelection): 2 cột, bấm 1 option + 1 match → chấm ngay
 * (đúng khóa cặp, sai rung). Value = map optionKey → matchKey (pairs map).
 */
export interface VocabMatchingQuestion extends QuestionBase {
  type: 'vocab-matching-text' | 'vocab-matching-audio';
  options: ExerciseOption[];
  matches: MatchOption[];
  /** Đáp án optionKey → matchKey (để chấm ngay như doltech correctOptions). */
  correctPairs?: Record<string, string>;
}

/**
 * 6. WordScramble — VocabWordScramblePage: ghép thuật ngữ từ các ô chữ
 * (WordOptionSelection bank + WordGapFill blanks, click-fill tuần tự).
 * Value = thuật ngữ đã ghép (string).
 */
export interface WordScrambleQuestion extends QuestionBase {
  type: 'word-scramble';
  /** Thuật ngữ đúng (hiển thị ở result; selection không dùng). */
  vocabTerm?: string;
  image?: ExerciseImageAsset;
  /** Dãy chữ — BLANK là ô cần điền, TEXT là chữ đã mở. */
  words: ExerciseWord[];
  options: ExerciseOption[];
}

/**
 * 7. SentenceArrangement — SentenceArrangementPage (AnswerArrangement):
 * @dnd-kit sortable TOÀN row (ExerciseOptionLayout + number chip).
 * Value = ordered ids.
 */
export interface SentenceArrangementQuestion extends QuestionBase {
  type: 'sentence-arrangement';
  options: ExerciseOption[];
  /** Nhãn số thứ tự (numbering.content[].value) — bỏ qua nếu rỗng. */
  numbering?: string[];
}

/**
 * 8. CompletionSentenceArrangement — CompletionSentenceArrangementPage:
 * ảnh + câu khuyết (ItemGapFillLine) + bank từ click-fill (WordOptionSelection),
 * blank đang chọn có underline xanh, tự chuyển blank kế tiếp.
 * Value = ordered ids (answerKey theo thứ tự điền — contract HOI-9).
 */
export interface CompletionSentenceArrangementQuestion extends QuestionBase {
  type: 'completion-sentence-arrangement';
  image?: ExerciseImageAsset;
  words: ExerciseWord[];
  options: ExerciseOption[];
}

/**
 * 9. ErrorDetection — ErrorDetectionPage (ErrorDetectionViewBlankPlugin +
 * ExerciseTextCorrectHighlight): từ lỗi gạch ngang, bấm để nhập từ sửa.
 * Value = mảng {index, correction} — index = thứ tự ô lỗi (0-based).
 */
export interface ErrorDetectionQuestion extends QuestionBase {
  type: 'error-detection';
  /** BLANK = từ lỗi (value = từ sai hiển thị gạch ngang). */
  words: ExerciseWord[];
}

/**
 * 10. Repeating — RepeatingPage (BlockItemRepeatingRecorder +
 * useScriptedPCMSimple): nói lại script, speech-to-text chấm theo word.
 * FE wakii: speech infra CHƯA có → mic placeholder disabled (ghi chú trong
 * renderer). Value = speech ref (string | null) — chưa emit cho tới khi infra.
 */
export interface RepeatingQuestion extends QuestionBase {
  type: 'repeating';
  script: string;
  audio?: ExerciseAudioAsset;
}

/**
 * 11. SpeakingMiniMockSimple — SpeakingMiniMockTestSimplePage
 * (FreeSpeechRecorder): nói tự do theo đề. Cùng placeholder mic như Repeating.
 */
export interface SpeakingMiniMockSimpleQuestion extends QuestionBase {
  type: 'speaking-mini-mock-simple';
  /** Đề bài nói. */
  prompt?: string;
}

/**
 * 12. VocabLabeling — VocabLabelingPage (BlockItemVocabLabeling
 * ImageQuestionPanel + LabelingOptionDrag): kéo/thả label vào ô định vị
 * ABSOLUTE trên ảnh (toạ độ % từ containerWidth/Height). Value = map
 * positionKey → answerKey (pairs map).
 */
export interface VocabLabelingQuestion extends QuestionBase {
  type: 'vocab-labeling';
  image: ExerciseImageAsset;
  /** Kích thước khối định vị gốc của editor (px) — để đổi x/y sang %. */
  containerWidth: number;
  containerHeight: number;
  spots: Array<{ key: string; x: number; y: number }>;
  options: ExerciseOption[];
  /** Đáp án positionKey → optionKey (khi có dữ liệu chấm). */
  correctPairs?: Record<string, string>;
}

// ── batch 2 (audio-family) ───────────────────────────────────────────────────

/** Speaker type hội thoại — doltech ExerciseSpeakerTypeEnum (constants.ts). */
export type ConversationSpeakerType = 'DOL' | 'USER' | 'NARRATOR';

/**
 * 13. VocabListeningAndGapFill — VocabListeningAndGapFillPage
 * (ListVocabListeningAndGapFillDoTest → BlockItemVocabListeningAndGapFillDoTest,
 * question-preview/vocab-listening-and-gap-fill): DANH SÁCH mục — mỗi mục:
 * chip số (ExerciseOptionNumber 32×32) + nút loa mini giới hạn lượt nghe
 * (ButtonSpeakerMiniWithLimit, limit 2) + câu hỏi (medium/18-24) + mũi tên →
 * ô điền (ExerciseFieldLineText min-width 64).
 * Value contract (HOI-9): pairs-map — Record<itemKey, answer>.
 */
export interface VocabListeningGapFillItem {
  key: string;
  /** Câu hỏi của mục (doltech item.question). */
  prompt: string;
  audio?: ExerciseAudioAsset;
}
export interface VocabListeningAndGapFillQuestion extends QuestionBase {
  type: 'vocab-listening-and-gap-fill';
  items: VocabListeningGapFillItem[];
}

/** Thuật ngữ vocab kèm nghĩa — doltech VocabTermModel (common-types). */
export interface VocabTerm {
  key?: string;
  word: string;
  vocabType?: string;
  meaning?: string;
}

/**
 * 14. VocabListeningCompletion — VocabListeningCompletionPage
 * (BlockItemVocabListeningCompletionAnswer): nghe audio (AudioButtonBlue
 * 92px) rồi hoàn thành thuật ngữ theo 2 dạng answerType:
 *  - 'letter': dãy chữ scramble (VocabAnswerLetter — ExerciseLetterButtonBlank
 *    small, click chọn blank + gõ phím chữ; tự nhảy blank chưa điền).
 *  - 'text-area': ô textarea 320×52 radius 16 (VocabAnswerTextArea,
 *    placeholder "Nhập từ tiếng Anh").
 * Value contract (HOI-9): pairs-map — 'letter' → Record<blankKey, letter>;
 * 'text-area' → { [answerKey]: text } (answerKey = key của vocabTerm,
 * fallback 'term' — doltech userAnswer là string không key, wakii cần key
 * để cùng một contract pairs-map cho cả 2 answerType).
 */
export interface VocabListeningCompletionQuestion extends QuestionBase {
  type: 'vocab-listening-completion';
  audio?: ExerciseAudioAsset;
  answerType: 'letter' | 'text-area';
  vocabTerm?: VocabTerm;
  /** 'letter': dãy chữ (BLANK = ô điền 1 chữ cái). */
  scrambleWords?: ExerciseWord[];
  /** Khá value của text-area mode khi vocabTerm không có key. */
  answerKey?: string;
}

/**
 * 15. VocabListeningMultipleChoice — VocabListeningMultipleChoicePage
 * (AnswerSelection/AnswerResult): audio 92px + grid 1 cột
 * `minmax(320px, max-content)` gap 12 (≥744) các option card số + text.
 * doltech setUserAnswers REPLACE ([userAnswer]) → chọn 1.
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface VocabListeningMultipleChoiceQuestion extends QuestionBase {
  type: 'vocab-listening-multiple-choice';
  audio?: ExerciseAudioAsset;
  options: ExerciseOption[];
  /** Đáp án đúng (có thể >1 để chấm 'missed' ở result — engine/review). */
  correctAnswers?: string[];
}

/**
 * 16. VocabIllustratedListeningTextArea — VocabIllustratedListeningTextAreaPage
 * (ImageLargeWithAudio + BlockItemVocabIllustratedListeningTextAreaAnswer):
 * ảnh (max-height 390 radius 16) + nút audio medium (AudioButtonMedium:
 * padding 8px 16px 8px 14px radius 16 nền blue100 shadow `0 4px 0 0 blue140`)
 * + ô textarea 320×52 radius 16 placeholder "Nhập đáp án".
 * Value contract (HOI-9): string — text đã nhập.
 */
export interface VocabIllustratedListeningTextAreaQuestion extends QuestionBase {
  type: 'vocab-illustrated-listening-text-area';
  image: ExerciseImageAsset;
  audio?: ExerciseAudioAsset;
  /** doltech audioEnabled — false => ẩn nút nghe. */
  audioEnabled?: boolean;
  placeholder?: string;
}

/**
 * 17. VocabIllustratedListeningWordMultipleChoice —
 * VocabIllustratedListeningWordMultipleChoicePage (AnswerSelection):
 * ImageLargeWithAudio + grid 2 cột `repeat(2, minmax(320px, max-content))`
 * gap 12 paddingTop 20 (≥744). setUserAnswers REPLACE → chọn 1.
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface VocabIllustratedListeningWordMultipleChoiceQuestion extends QuestionBase {
  type: 'vocab-illustrated-listening-word-multiple-choice';
  image: ExerciseImageAsset;
  audio?: ExerciseAudioAsset;
  audioEnabled?: boolean;
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/**
 * 18. VocabIllustratedListeningWordScramble —
 * VocabIllustratedListeningWordScramblePage (WordOptionSelection +
 * WordGapFill): ImageLargeWithAudio + bank chữ (ExerciseLetterButton, click
 * điền vào blank CHƯA điền ĐẦU TIÊN) + dãy ô (ExerciseLetterBlankSelect,
 * click chữ đã đặt để GỠ).
 * Value contract (HOI-9): pairs-map — Record<blankKey, optionKey>
 * (doltech userAnswers [{blankKey, answerKey}] — gỡ được từng blank độc lập,
 * khác word-scramble batch 1 (string) vì có thể xoá giữa).
 */
export interface VocabIllustratedListeningWordScrambleQuestion extends QuestionBase {
  type: 'vocab-illustrated-listening-word-scramble';
  image?: ExerciseImageAsset;
  audio?: ExerciseAudioAsset;
  audioEnabled?: boolean;
  vocabTerm?: VocabTerm;
  /** Dãy chữ của thuật ngữ — BLANK = ô điền. */
  scrambleWords: ExerciseWord[];
  options: ExerciseOption[];
}

/**
 * 19. Conversation — ConversationPage (BlockContentIntro →
 * BlockContentConversation → BlockItemConversationTitleCover +
 * BlockItemConversationLines): cover 175×175 radius 32 + title (ExerciseH2)
 * + các line hiện DẦN theo currentSentenceIndex; DOL/NARRATOR line bấm loa
 * (ItemExerciseSpeakIconPlaybackIcon 28) → hết audio chuyển line kế;
 * USER line bubble phải + recorder (ButtonRecordButton medium).
 * SPEECH INFRA PENDING: recorder placeholder disabled (như Repeating batch 1);
 * line DOL/NARRATOR: bấm loa line HIỆN TẠI = mô phỏng hết audio → advance.
 * Value contract (HOI-9): pairs-map — Record<sentenceId, speechRef>
 * (placeholder chưa emit cho tới khi cắm recorder thật).
 */
export interface ConversationSpeaker {
  key: string;
  type: ConversationSpeakerType;
  name?: string;
  avatar?: ExerciseImageAsset;
}
export interface ConversationSentence {
  id: string;
  script: string;
  speakerType: ConversationSpeakerType;
  /** Words của line (nghĩa → gạch chân hint, doltech sentenceMeanings.words). */
  words?: ExerciseWord[];
}
export interface ConversationQuestion extends QuestionBase {
  type: 'conversation';
  cover?: ExerciseImageAsset;
  speakers: ConversationSpeaker[];
  sentences: ConversationSentence[];
}

/**
 * 20. RepeatingSimple — RepeatingSimplePage (BlockItemRepeatingSimpleSpeech
 * + BlockItemRepeatingSimpleRecorder): bubble avatar phải (nền trắng radius 16
 * viền neutral40) chứa script (ItemConversationLine — ẩn/hiện nội dung qua
 * HideShowContent "Ẩn/Hiện nội dung") + recorder LARGE (ButtonRecordButton
 * 72px). SPEECH INFRA PENDING → placeholder disabled, KHÔNG emit.
 * Value contract (HOI-9): speech-ref.
 */
export interface RepeatingSimpleQuestion extends QuestionBase {
  type: 'repeating-simple';
  avatar?: ExerciseImageAsset;
  script: string;
  /** Words của script (để ẩn/hiện + play mock). */
  words?: ExerciseWord[];
}

/**
 * 21. SpeakingMiniMockCueCard — SpeakingMiniMockTestCueCardPage
 * (BlockContentAnswerArea): recorder (BlockItemFreeSpeech —
 * ButtonDoSpeakingLargeRecorder height 72 radius 12) + CuecardContainer
 * (card rotate -1.2deg radius 24 shadow neutralShadowToBot3, content dashed
 * border) + hint gợi ý (FreeSpeechTestHintForFreeSpeech). SPEECH INFRA
 * PENDING → placeholder disabled, KHÔNG emit.
 * Value contract (HOI-9): speech-ref.
 */
export interface SpeakingMiniMockCueCardQuestion extends QuestionBase {
  type: 'speaking-mini-mock-cue-card';
  avatar?: ExerciseImageAsset;
  /** Nội dung cuecard (doltech cueCardContent). */
  cueCard: string;
  /** Gợi ý đáp án (doltech recommendAnswer). */
  recommendAnswer?: string;
}

/**
 * 22. SpeakingMiniMockImage — SpeakingMiniMockTestImagePage
 * (SpeakingMiniMockTestImageContentAnswerAreaLayout + ImageWrapper):
 * grid ≥744 `480px minmax(0,1fr)` — ảnh trong khung dashed radius 24
 * (neutralShadowToBot5) cột trái; title + recorder + hint cột phải.
 * SPEECH INFRA PENDING → placeholder disabled, KHÔNG emit.
 * Value contract (HOI-9): speech-ref.
 */
export interface SpeakingMiniMockImageQuestion extends QuestionBase {
  type: 'speaking-mini-mock-image';
  avatar?: ExerciseImageAsset;
  image: ExerciseImageAsset;
  recommendAnswer?: string;
}

/**
 * 23. DictationConnectionAndRelationship — DictationConnectionAndRelationshipPage
 * (ExerciseMultiQuestionAudio + AnswerSelection): DANH SÁCH audio (mỗi câu:
 * label "Câu N" + 2 nút 40×40 thường/chậm 0.75x, divider neutral20) + option
 * cards. doltech setUserAnswers: choiceType SINGLE → replace, MULTIPLE →
 * toggle. Value contract (HOI-9): ordered-ids — mảng optionKey đã chọn
 * (SINGLE luôn length ≤ 1; MULTIPLE toggle theo thứ tự bấm).
 */
export interface DictationConnectionAndRelationshipQuestion extends QuestionBase {
  type: 'dictation-connection-and-relationship';
  /** Nhiều audio — ExerciseMultiQuestionAudio (label "Câu N" tự sinh). */
  audios: ExerciseAudioAsset[];
  choiceType?: 'single' | 'multiple';
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/**
 * 24. DictationSentenceMainIdea — DictationSentenceMainIdeaPage
 * (MainIdeaAnswerSheet + MainIdeaWordSelection): audio bubble avatar (2 nút
 * 40×40 thường/chậm) + giấy kẻ dòng (ExerciseAnswerLinePaper rowHeight 54 /
 * spacing 16) nơi TỪNG từ non-PUNCT là ô trống (EmptyBox height 48 radius 16
 * viền neutral40, rộng theo calculateTextLength + padding 2×20) — click chữ
 * ở bank để đặt vào, click chữ đã đặt để GỠ.
 * doltech: options.key TRÙNG word.key (option chính là từ bị lấy khỏi câu);
 * userAnswers push/remove theo key → Value contract (HOI-9): ordered-ids.
 */
export interface DictationSentenceMainIdeaQuestion extends QuestionBase {
  type: 'dictation-sentence-main-idea';
  audio?: ExerciseAudioAsset;
  avatar?: ExerciseImageAsset;
  /** Script gốc — non-PUNCT là các ô trống cần điền lại. */
  words: ExerciseWord[];
  /** key TRÙNG words.key (doltech MainIdeaWordModel). */
  options: ExerciseOption[];
  /** doltech isShuffleOption — bank đã trộn (fixture tự trộn, renderer giữ thứ tự). */
  isShuffleOption?: boolean;
}

export type AnyExerciseQuestion =
  | DictationQuestion
  | DictationWithArrangementQuestion
  | GapFillQuestion
  | VocabMatchingQuestion
  | WordScrambleQuestion
  | SentenceArrangementQuestion
  | CompletionSentenceArrangementQuestion
  | ErrorDetectionQuestion
  | RepeatingQuestion
  | SpeakingMiniMockSimpleQuestion
  | VocabLabelingQuestion
  | VocabListeningAndGapFillQuestion
  | VocabListeningCompletionQuestion
  | VocabListeningMultipleChoiceQuestion
  | VocabIllustratedListeningTextAreaQuestion
  | VocabIllustratedListeningWordMultipleChoiceQuestion
  | VocabIllustratedListeningWordScrambleQuestion
  | ConversationQuestion
  | RepeatingSimpleQuestion
  | SpeakingMiniMockCueCardQuestion
  | SpeakingMiniMockImageQuestion
  | DictationConnectionAndRelationshipQuestion
  | DictationSentenceMainIdeaQuestion;

// ── Value contracts (HOI-9) ──────────────────────────────────────────────────

/** Hợp đồng giá trị của từng renderer — khóa trong registry.spec. */
export type ExerciseValueContract =
  | 'string' // dictation, word-scramble, multiple-choice family, text-area family
  | 'ordered-ids' // arrangement family, dictation-connection-and-relationship, main-idea
  | 'pairs-map' // vocab-matching-*, vocab-labeling, gap-fill, vocab-listening-*
  | 'indexed-corrections' // error-detection
  | 'speech-ref'; // repeating family, speaking-mini-mock family (placeholder — chưa emit)

/** Nguồn sự thật contract ↔ renderer id (registry mirror, spec chốt). */
export const EXERCISE_VALUE_CONTRACTS: Record<ExerciseQuestionType, ExerciseValueContract> = {
  dictation: 'string',
  'dictation-with-arrangement': 'ordered-ids',
  'gap-fill': 'pairs-map',
  'vocab-matching-text': 'pairs-map',
  'vocab-matching-audio': 'pairs-map',
  'word-scramble': 'string',
  'sentence-arrangement': 'ordered-ids',
  'completion-sentence-arrangement': 'ordered-ids',
  'error-detection': 'indexed-corrections',
  repeating: 'speech-ref',
  'speaking-mini-mock-simple': 'speech-ref',
  'vocab-labeling': 'pairs-map',
  // batch 2
  'vocab-listening-and-gap-fill': 'pairs-map',
  'vocab-listening-completion': 'pairs-map',
  'vocab-listening-multiple-choice': 'string',
  'vocab-illustrated-listening-text-area': 'string',
  'vocab-illustrated-listening-word-multiple-choice': 'string',
  'vocab-illustrated-listening-word-scramble': 'pairs-map',
  conversation: 'pairs-map',
  'repeating-simple': 'speech-ref',
  'speaking-mini-mock-cue-card': 'speech-ref',
  'speaking-mini-mock-image': 'speech-ref',
  'dictation-connection-and-relationship': 'ordered-ids',
  'dictation-sentence-main-idea': 'ordered-ids',
};

/** dictation / word-scramble / multiple-choice / text-area family — text hoặc optionKey. */
export type TextValue = string;
/** arrangement family / connection-and-relationship / main-idea — mảng option key theo thứ tự. */
export type OrderedIdsValue = string[];
/** pairs-map — blankKey→answer | optionKey→matchKey | positionKey→optionKey | itemKey→answer | sentenceId→speechRef. */
export type PairsMapValue = Record<string, string>;
/** error-detection — {index, correction}[] theo thứ tự ô lỗi. */
export interface IndexedCorrection {
  index: number;
  correction: string;
}
export type IndexedCorrectionsValue = IndexedCorrection[];
/** repeating / speaking family — ref audio đã nói (blob/S3 path); null = chưa nói. */
export type SpeechRefValue = string | null;

/** Ép value không-tin-cậy về PairsMapValue an toàn (review screens feed lạ). */
export function asPairsMap(value: unknown): PairsMapValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: PairsMapValue = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'string' && v !== '') out[k] = v;
  }
  return out;
}

/** Ép value không-tin-cậy về OrderedIdsValue. */
export function asOrderedIds(value: unknown): OrderedIdsValue {
  return Array.isArray(value) ? value.filter((k): k is string => typeof k === 'string') : [];
}

/** Ép value không-tin-cậy về TextValue. */
export function asText(value: unknown): TextValue {
  return typeof value === 'string' ? value : '';
}
