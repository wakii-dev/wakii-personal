// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-exercise — types (HOI-9): batch 1 (12 interactive types)
// + batch 2 (12 types audio-family — port 1:1 doltech question-pages)
// + batch 3 (12 types dictation-MC / listening-test / matching-info /
// mini-mental-modal / multiple-choice / note-completion-*).
//
// Nguồn spec (READ-ONLY): doltech libs/domains/exercise-v2/src/lib/do-exercise/
//  - Engine: DoExercise.tsx + shared/utils/constants.ts (ExerciseTestTypeEnum)
//    — flow page Loading → Introduction → {Question | Break | Text}* →
//    Conclusion (→ Ending). MAX_REDO_ATTEMPT = 2 lấy từ app entry
//    apps/course-exercise-v2/pages/user-exercise/[exerciseId]/index.tsx.
//  - 36 question-pages/*/ (mỗi renderer ghi anchor file doltech ở header).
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

// ── Engine flow (DoExercise — port 1:1 do-exercise/pages/*) ──────────────────

/** Nội dung trang Introduction/Break — doltech IntroductionPageModel/BreakPageModel. */
export interface ExerciseIntroPageContent {
  title: string;
  description?: string;
  /** Ảnh nhân vật 130×156 (≥744 150×180) object-fit contain. */
  character?: ExerciseImageAsset;
  /** Nhãn nút next (BreakPage có buttonLabel; Introduction mặc định "Ok! Let's linear it"). */
  buttonLabel?: string;
}

/** Nội dung trang Text — doltech TextPageModel (BlogEditorReadOnly body). */
export interface ExerciseTextPageContent {
  /** Tiêu đề phụ (optional — doltech chỉ render body). */
  title?: string;
  /** Thân bài text — Slate doltech, wakii shape string (h2/h3 style qua engine). */
  body: string;
  buttonLabel?: string;
}

/**
 * 1 bước trong flow exercise —Introduction/Break/Text/Question xếp tuần tự
 * (doltech do-exercise store pages: INTRODUCTION → {QUESTION | BREAK | TEXT}*
 * → CONCLUSION/ENDING — CONCLUSION engine tự sinh cuối flow).
 */
export type ExerciseFlowStep =
  | ({ id: string; type: 'INTRODUCTION' } & ExerciseIntroPageContent)
  | ({ id: string; type: 'BREAK' } & ExerciseIntroPageContent)
  | ({ id: string; type: 'TEXT' } & ExerciseTextPageContent)
  | { id: string; type: 'QUESTION'; question: AnyExerciseQuestion };

/** Đầu vào engine DoExercise — exercise + các trang ngoài question. */
export interface ExerciseFlow {
  id: string;
  /** Các bước theo thứ tự playing (bắt đầu INTRODUCTION, kết thúc questions). */
  steps: ExerciseFlowStep[];
  /** Tiêu đề conclusion (mặc định "Hoàn thành bài tập"). */
  conclusionTitle?: string;
}

/** Kết quả 1 question đã chấm — engine tổng hợp cho conclusion/onComplete. */
export interface ExerciseQuestionResult {
  questionId: string;
  /** null = không có đáp án kèm theo (không chấm được). */
  isCorrect: boolean | null;
}

/** Payload onComplete — tổng kết cuối exercise (doltech ENDING). */
export interface ExerciseOutcome {
  flowId: string;
  /** Số lần ĐÃ làm lại (0 = lần đầu; capped MAX_REDO_ATTEMPT). */
  redoCount: number;
  total: number;
  correct: number;
  results: ExerciseQuestionResult[];
  /** Đáp án theo questionId (shape theo value contract từng type). */
  answers: Record<string, unknown>;
}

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

// ── 36 question types (batch 1 + batch 2 + batch 3) ──────────────────────────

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
  // batch 3 (dictation-MC + listening/matching + note-completion — thứ tự brief)
  'dictation-sentence-multiple-choice',
  'dictation-word-multiple-choice',
  'dictation-gap-fill-multiple-choice',
  'dictation-gap-fill-selection',
  'dictation-with-text-area',
  'listening-test',
  'matching-info',
  'mini-mental-modal',
  'multiple-choice',
  'note-completion-by-paragraph',
  'note-completion-by-sentence',
  'note-completion-full-question',
  // batch 4 (19 types cuối — completion family + predicting + simplify + vocab)
  'predicting-answers-by-sentence',
  'predicting-answers-full-question',
  'sentence-building',
  'simplify-sentence',
  'simplify-sentence-main-idea',
  'single-answer-gap-fill',
  'vocab-categorize',
  'vocab-matching-image',
  'vocab-spot',
  'vocab-word-completion',
  'vocab-word-multiple-choice',
  'vocab-word-multiple-choice-audio',
  'completion-conversation-multiple-choice',
  'completion-sentence-gap-fill',
  'completion-sentence-multiple-choice',
  'completion-with-given-letters',
  'completion-with-hint',
  'completion-without-hint',
  'connection-reading',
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

// ── batch 3 (dictation-MC / listening-test / matching-info / mini-mental-modal
//    / multiple-choice / note-completion-*) ─────────────────────────────────────

/**
 * 25. DictationSentenceMultipleChoice — DictationSentenceMultipleChoicePage
 * (BlockItemDictationSentenceMultipleChoiceAudio profile AVATAR —
 * ExerciseAudioBubbleAvatar bubble avatar + 2 nút 40×40 thường/chậm trong
 * BubbleAudio padding 16px 24px divider neutral20 — + AnswerSelection):
 * option cards grid 1 cột gap 12 paddingTop 40, chọn 1 (setUserAnswers
 * replace — doltech userAnswers [{answerKey}]).
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface DictationSentenceMultipleChoiceQuestion extends QuestionBase {
  type: 'dictation-sentence-multiple-choice';
  audio?: ExerciseAudioAsset;
  /** profile AVATAR (doltech profile.type=AVATAR; CHARACTER branch animate — chưa port). */
  avatar?: ExerciseImageAsset;
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/**
 * 26. DictationWordMultipleChoice — DictationWordMultipleChoicePage
 * (BlockItemDictationWordMultipleChoiceAudio — AudioButtonBlueStyleAnimate
 * WithoutStore 92px + AnswerSelection): audio tròn 92 + option cards grid
 * `minmax(0,1fr)` gap 12 (≥744 2 cột — responsive-first giữ desktop), chọn 1.
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface DictationWordMultipleChoiceQuestion extends QuestionBase {
  type: 'dictation-word-multiple-choice';
  audio?: ExerciseAudioAsset;
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/**
 * 27. DictationGapFillMultipleChoice — DictationGapFillMultipleChoicePage
 * (BlockItemDictationGapFillMultipleChoiceAudio — ExerciseSpeechBubbleAvatar
 * Layout bubble chứa ItemAudioGapFillMultipleChoiceLine: loa 24 + word flow,
 * BLANK hiển thị đáp án đã chọn qua ExerciseTextBlankText + AnswerSelection
 * grid gap 12 (≥744 2 cột)): nghe câu khuyết, chọn option thay thế blank.
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface DictationGapFillMultipleChoiceQuestion extends QuestionBase {
  type: 'dictation-gap-fill-multiple-choice';
  audio?: ExerciseAudioAsset;
  avatar?: ExerciseImageAsset;
  /** Câu có blank (doltech words; blanks[0] là ô thay bằng option). */
  words: ExerciseWord[];
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/**
 * 28. DictationGapFillSelection — DictationGapFillSelectionPage
 * (ItemAudioGapFillLine + ExerciseTextBlankSelection + WordOptionSelection):
 * câu nhiều blank — bấm ô trống (89×48) CHỌN blank, bấm chữ ở bank ĐIỀN vào
 * blank đang chọn rồi tự nhảy blank chưa điền kế tiếp, bấm chữ đã điền GỠ.
 * Value contract (HOI-9): pairs-map — Record<blankKey, optionKey>
 * (doltech userAnswers [{blankKey, answerKey}]).
 */
export interface DictationGapFillSelectionQuestion extends QuestionBase {
  type: 'dictation-gap-fill-selection';
  audio?: ExerciseAudioAsset;
  words: ExerciseWord[];
  options: ExerciseOption[];
  /** Đáp án — doltech correctAnswers [{blankKey, answers[]}] (nhiều Method nhận). */
  correctAnswers?: Array<{ blankKey: string; answers: string[] }>;
}

/**
 * 29. DictationWithTextArea — DictationWithTextAreaPage
 * (BlockItemDictationWithTextAreaAudio profile AVATAR — ExerciseAudioBubble
 * Avatar + BlockItemDictationWithTextAreaAnswer — WritingTextContent:
 * container min-height 164 padding 20px 24px radius 12 viền 1px gray40,
 * textarea 500/16-24 rows 5). Value contract (HOI-9): string — text đã nhập.
 */
export interface DictationWithTextAreaQuestion extends QuestionBase {
  type: 'dictation-with-text-area';
  audio?: ExerciseAudioAsset;
  avatar?: ExerciseImageAsset;
  /** Mặc định doltech "Nhập câu viết lại bằng tiếng Anh". */
  placeholder?: string;
}

/**
 * 30. ListeningTest — ListeningTestPage (ExerciseAudioFull + BlockList
 * ListeningTestAnswers): player đầy đủ (±15s / play-pause / progress + time /
 * speed 1x-0.75x — playback mock) + danh sách câu hỏi (chip số 28×28 nền
 * black80 → answered blue100, questionText bold/20-28, options grid gap 16 —
 * SHORT ≥744 2 cột, divider 1px neutral20 space 32 giữa các câu). doltech
 * setUserAnswers: SINGLE replace answers của questionId, MULTIPLE toggle.
 * Value contract (HOI-9): pairs-map — Record<`${questionId}:${optionKey}`,
 * optionKey> — mỗi entry = 1 ô đã chọn (MULTIPLE = nhiều entry cùng
 * questionId; key composite vì option key chỉ unique trong 1 câu).
 */
export interface ListeningTestQuestionItem {
  id: string;
  /** Đề của câu (doltech questionDetail). */
  questionDetail: string;
  options: ExerciseOption[];
  textType?: 'short' | 'long';
  choiceType?: 'single' | 'multiple';
  correctAnswers?: string[];
}
export interface ListeningTestQuestion extends QuestionBase {
  type: 'listening-test';
  audio?: ExerciseAudioAsset;
  questions: ListeningTestQuestionItem[];
}

/** Option của matching-info / multiple-choice — có thể kèm ảnh (doltech MediaInfo). */
export interface OptionWithImage extends ExerciseOption {
  image?: ExerciseImageAsset;
}

/**
 * 31. MatchingInfo — MatchingInfoPage (BlockItemMatchingInfoAnswer theo
 * answer.type: TEXT SHORT — hàng `label 176px | LineConnector 92px | dropdown`
 * column-gap 48; LONG — label + dropdown full; AUDIO/IMAGE — chip readonly
 * tương ứng): mỗi question chọn 1 option qua ExerciseFieldDropdownText
 * (setUserAnswers(questionKey, answerKey) — replace).
 * Value contract (HOI-9): pairs-map — Record<questionKey, answerKey>.
 */
export interface MatchingInfoQuestionItem {
  key: string;
  value: string;
}
export interface MatchingInfoQuestion extends QuestionBase {
  type: 'matching-info';
  answerType: 'text' | 'audio' | 'image';
  textType?: 'short' | 'long';
  options: Array<OptionWithImage & { audio?: ExerciseAudioAsset }>;
  questions: MatchingInfoQuestionItem[];
  /** Đáp án questionKey → optionKey (khi có dữ liệu chấm). */
  correctPairs?: Record<string, string>;
}

/**
 * 32. MiniMentalModal — MiniMentalModalPage (Intro — H1 + IntroCategoryItem
 * grid 3 cột ≥744 (tag blue10 + image max-height 200) → Test per question:
 * BlockItemMiniMentalModalQuestion (H1 "Chọn N đáp án phù hợp với {category}"
 * + ProcessTag count/total) + BlockItemMiniMentalModalAnswer grid 2 cột
 * columnGap 12/20 rowGap 8 — TOGGLE nhiều đáp án (correct + confusion trộn),
 * checked → readonly; footer "Kiểm tra" → correct/incorrect → câu kế).
 * wakii: intro + step question nội bộ renderer (mock engine flow), chưa có
 * bước chấm (engine). Value contract (HOI-9): pairs-map — Record<
 * `${questionId}:${optionKey}`, optionKey> (toggle thêm/bớt entry).
 */
export interface MiniMentalModalQuestionItem {
  id: string;
  categoryName: string;
  image?: ExerciseImageAsset;
  correctAnswers: ExerciseOption[];
  confusionAnswers?: ExerciseOption[];
}
export interface MiniMentalModalQuestion extends QuestionBase {
  type: 'mini-mental-modal';
  questions: MiniMentalModalQuestionItem[];
  /** Intro H1 — mặc định chuỗi doltech "Trong bài tập này hãy cùng DOL...". */
  introText?: string;
}

/**
 * 33. MultipleChoice — MultipleChoicePage (BlockItemMultipleChoiceAnswer
 * AnswerSelection theo answer.type TEXT (SHORT ≥744 2 cột / LONG 1 cột) |
 * AUDIO (ExerciseOptionAudioNumber — bấm option phát audio option đó) |
 * IMAGE (ExerciseOptionContentTextImage — ảnh aspect 4/3 + số tròn 28×28)):
 * choiceType SINGLE → replace, MULTIPLE → toggle (isVoiced chỉ mock).
 * Value contract (HOI-9): ordered-ids — mảng optionKey đã chọn (SINGLE length
 * ≤ 1; MULTIPLE theo thứ tự bấm — như dictation-connection-and-relationship).
 */
export interface MultipleChoiceQuestion extends QuestionBase {
  type: 'multiple-choice';
  answerType?: 'text' | 'audio' | 'image';
  textType?: 'short' | 'long';
  choiceType?: 'single' | 'multiple';
  /** doltech isVoiced — phát đọc option khi chọn (speech infra pending — mock no-op). */
  isVoiced?: boolean;
  options: OptionWithImage[];
  correctAnswers?: string[];
}

/**
 * 34/35/36. NoteCompletion family — NoteCompletionByParagraphPage /
 * NoteCompletionBySentencePage / NoteCompletionFullQuestionPage
 * (ExerciseAudioListeningExercise LONG — AudioFull player + completion form
 * Slate BLANK inline = ExerciseFieldLineText min-width 64):
 *  - by-paragraph: completionForm PARAGRAPH (block text) | SENTENCES (dòng
 *    đánh số `1.` regular/14-20 black40).
 *  - by-sentence: 1 câu đơn (completionForm.content).
 *  - full-question: nhiều đoạn — header "Đoạn N" medium/14-20 black60 + title
 *    ExerciseH2.
 * Nội dung doltech là Slate editor JSON — wakii shape bằng words (BLANK là ô
 * điền, blankKey unique trong whole question). Value contract (HOI-9):
 * pairs-map — Record<blankKey, answer>.
 */
export interface NoteCompletionFormContent {
  id: string;
  words: ExerciseWord[];
}
export interface NoteCompletionByParagraphQuestion extends QuestionBase {
  type: 'note-completion-by-paragraph';
  audio?: ExerciseAudioAsset;
  /** doltech ExerciseNoteTypeEnum — mặc định PARAGRAPH. */
  formType?: 'paragraph' | 'sentences';
  contents: NoteCompletionFormContent[];
}
export interface NoteCompletionBySentenceQuestion extends QuestionBase {
  type: 'note-completion-by-sentence';
  audio?: ExerciseAudioAsset;
  /** 1 câu duy nhất (doltech completionForm.content). */
  words: ExerciseWord[];
}
export interface NoteCompletionFullQuestionItem {
  id: string;
  title?: string;
  formType?: 'paragraph' | 'sentences';
  contents: NoteCompletionFormContent[];
}
export interface NoteCompletionFullQuestionQuestion extends QuestionBase {
  type: 'note-completion-full-question';
  audio?: ExerciseAudioAsset;
  questions: NoteCompletionFullQuestionItem[];
}

// ── batch 4 (19 types cuối — completion family + predicting + simplify + vocab)

/**
 * 37. PredictingAnswersBySentence — PredictingAnswersBySentencePage
 * (BlockItemPredictingAnswersBySentenceScript — ExerciseEditorText regular/
 * 16-24 black80 + AnswerSelection): script passage + option cards grid 1 cột
 * (SHORT ≥744 2 cột) gap 12; choiceType SINGLE → replace, MULTIPLE → toggle
 * (isVoiced mock — speech infra pending).
 * Value contract (HOI-9): ordered-ids — như multiple-choice batch 3.
 */
export interface PredictingAnswersBySentenceQuestion extends QuestionBase {
  type: 'predicting-answers-by-sentence';
  /** Đoạn văn dự đoán (doltech script.content — Slate, wakii shape string). */
  script?: string;
  textType?: 'short' | 'long';
  choiceType?: 'single' | 'multiple';
  isVoiced?: boolean;
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/** 1 mục dropdown câu hỏi — predicting-full-question (questionKeys[]). */
export interface PredictFlowMatchingItem {
  key: string;
}
/**
 * 38. PredictingAnswersFullQuestion — PredictingAnswersFullQuestionPage
 * (BlockItemPredictingAnswersFullQuestionImage — ảnh viền neutral20 radius 12
 * padding 12 + SectionHeader "Phần làm bài" bolder/16-20 neutral120 uppercase
 * + info blue100 + PredictFlowFullQuestionMatchingItem: chip tròn 28×28
 * (neutral20/black70 → filled blue100) + LineConnector 60 + ExerciseField
 * DropdownText + AnswerWordSuggestion ≥769: option đã dùng → EmptyBox text,
 * chưa → option card readonly).
 * Value contract (HOI-9): pairs-map — Record<questionKey, optionKey>
 * (doltech setUserAnswers(questionKey, answerKey)).
 */
export interface PredictingAnswersFullQuestionQuestion extends QuestionBase {
  type: 'predicting-answers-full-question';
  image?: ExerciseImageAsset;
  /** Danh sách câu (chip số theo thứ tự) — doltech questionKeys. */
  questionKeys: PredictFlowMatchingItem[];
  /** Ngân hàng đáp án dropdown (doltech answerOptions). */
  options: ExerciseOption[];
  /** Đáp án questionKey → optionKey (khi có dữ liệu chấm). */
  correctPairs?: Record<string, string>;
  /** doltech showSuggestion — ẩn/hiện khối "Đáp án gợi ý". */
  showSuggestion?: boolean;
}

/**
 * 39. SentenceBuilding — SentenceBuildingPage (BlockItemSentenceBuilding
 * CharacterSpeech — bubble trái + SpeakIcon 24 + answer 2 mode):
 *  - 'arrangement' (doltech mặc định): ArrangementAnswerSheet (giấy kẻ dòng
 *    rowHeight 62 + từ đã xếp WordTile, click GỠ) + ArrangementWordSelection
 *    (bank WordTile click ĐIỀN — guard số từ).
 *  - 'writing': WritingTextContent ô nhập (wakii dùng WritingTextArea —
 *    TextAreaContentSimple 500/16-24; placeholder "Nhập câu").
 * Value contract (HOI-9): ordered-ids — mode arrangement (doltech default
 * SentenceBuildingProgressModel.mode=ARRANGEMENT); mode 'writing' renderer
 * phát string (text) — contract ghi theo mode mặc định.
 */
export interface SentenceBuildingQuestion extends QuestionBase {
  type: 'sentence-building';
  /** Câu mẫu nhân vật đọc (bubble trái). */
  sentence?: string;
  avatar?: ExerciseImageAsset;
  inputMode?: 'arrangement' | 'writing';
  /** Bank từ (doltech answer.words — gồm từ đúng + nhiễu). */
  options: ExerciseOption[];
  placeholder?: string;
}

/**
 * 40. SimplifySentence — SimplifySentencePage
 * (BlockItemSimplifySentenceAnswer): word flow wrap gap 8 padding 12 — bấm
 * từ chọn (ExerciseWordButton selected) để rút gọn câu; PUNCT hiển thị text
 * medium/18-24. setUserAnswers(key) toggle.
 * Value contract (HOI-9): ordered-ids — các từ được chọn theo thứ tự bấm.
 */
export interface SimplifySentenceQuestion extends QuestionBase {
  type: 'simplify-sentence';
  /** Câu gốc (hiển thị phụ — doltech sentence). */
  sentence?: string;
  /** Dãy từ — TEXT/BLANK là từ bấm được, PUNCT là dấu câu tĩnh (WordModel). */
  words: ExerciseWord[];
  correctAnswers?: string[];
}

/**
 * 41. SimplifySentenceMainIdea — SimplifySentenceMainIdeaPage
 * (MainIdeaAnswerSheet + MainIdeaWordSelection — như dictation-sentence-main
 * -idea batch 2 nhưng KHÔNG audio/avatar): từ đã điền WordButton (click GỠ),
 * ô trống EmptyBox 48; bank center wrap gap 8.
 * Value contract (HOI-9): ordered-ids — options.key TRÙNG words.key.
 */
export interface SimplifySentenceMainIdeaQuestion extends QuestionBase {
  type: 'simplify-sentence-main-idea';
  /** Script gốc — non-PUNCT là các ô trống cần điền lại. */
  words: ExerciseWord[];
  /** key TRÙNG words.key (doltech MainIdeaWordModel). */
  options: ExerciseOption[];
  isShuffleOption?: boolean;
}

/**
 * 42. SingleAnswerGapFill — SingleAnswerGapFillPage
 * (BlockItemSingleAnswerGapFillAnswer — grid rows minmax(130px,180px)/minmax
 * (0,1fr) gap 32 (≥744 2 cột minmax(180px,196px)/1fr) + WritingTextContent:
 * container padding 14px 16px radius 16 innerBorder 1px neutral20, input
 * 600/18-24 placeholder "Nhập nội dung", ≥744 max-width 320).
 * Value contract (HOI-9): string — text đã nhập.
 */
export interface SingleAnswerGapFillQuestion extends QuestionBase {
  type: 'single-answer-gap-fill';
  image?: ExerciseImageAsset;
  placeholder?: string;
  correctAnswers?: string[];
}

/** 1 option phân loại — vocab-categorize (kèm ảnh tuỳ chọn). */
export interface CategorizeOption extends ExerciseOption {
  image?: ExerciseImageAsset;
}

/**
 * 43. VocabCategorize — VocabCategorizePage (OptionPanelInline: hàng option
 * 160×136 radius 12 nền neutral10 cuộn ngang gap 8, empty dashed neutral20;
 * CategoryPanelDraggable: card 344px (≥960 2 cột gap 16) — click CHỌN option
 * → click category GÁN (doltech drag/click 2 state); bấm chip đã gán GỠ.
 * Value contract (HOI-9): pairs-map — Record<optionKey, categoryId>
 * (doltech userAnswers [{categoryId, answerKey}]; wakii key theo option để
 * review map thẳng option → nhóm).
 */
export interface VocabCategorizeQuestion extends QuestionBase {
  type: 'vocab-categorize';
  categories: Array<{ key: string; name: string }>;
  options: CategorizeOption[];
  /** Đáp án categoryKey → optionKeys[] (khi có dữ liệu chấm). */
  correctPairs?: Record<string, string[]>;
}

/**
 * 44. VocabMatchingImage — VocabMatchingImagePage (MatchingAnswerDragDrop —
 * dnd-kit kéo ảnh option vào vocab term; wakii dùng click-to-pair như
 * vocab-matching-text batch 1 — 2 bấm = 1 cặp, đúng khoá card disable, sai
 * rung 800ms KHÔNG lưu). Cột trái = ảnh option (ExerciseDragAndDropCardContent
 * ImageDrag), cột phải = thuật ngữ (text).
 * Value contract (HOI-9): pairs-map — Record<optionKey, matchKey>.
 */
export interface VocabMatchingImageQuestion extends QuestionBase {
  type: 'vocab-matching-image';
  /** Cột trái — ảnh cần nối (doltech options[{key, image}]). */
  options: Array<{ key: string; image: ExerciseImageAsset }>;
  /** Cột phải — thuật ngữ (doltech vocabs). */
  matches: ExerciseOption[];
  /** Đáp án optionKey → matchKey. */
  correctPairs?: Record<string, string>;
}

/** 1 điểm chạm trên ảnh — vocab-spot (doltech SpotOption). */
export interface VocabSpotOption {
  key: string;
  x: number;
  y: number;
  /** 'area' — kích thước vùng (px theo container). */
  width?: number;
  height?: number;
}
/**
 * 45. VocabSpot — VocabSpotPage (BlockItemVocabSpotAnswer — ảnh trong
 * container minWidth/minHeight theo dimensionConfig + FloatingSpot absolute:
 * spot tròn 44 (ItemHotspotBlankSpot — dashed 2px primaryAlpha60, selected
 * blueAlpha80 + nền blue100) hoặc area w×h (ItemHotspotBlankArea); toạ độ %
 * = 100×x/containerWidth).
 * doltech setUserAnswers toggle push/remove → Value contract (HOI-9):
 * ordered-ids — các spot key đã chọn theo thứ tự bấm.
 */
export interface VocabSpotQuestion extends QuestionBase {
  type: 'vocab-spot';
  image: ExerciseImageAsset;
  spotType?: 'spot' | 'area';
  containerWidth: number;
  containerHeight: number;
  spots: VocabSpotOption[];
  correctAnswers?: string[];
}

/**
 * 46. VocabWordCompletion — VocabWordCompletionPage (BlockItemVocabWord
 * CompletionImage — ảnh max-height 200 radius 16 + answer theo answerType —
 * CÙNG VocabAnswerLetter/VocabAnswerTextArea với vocab-listening-completion
 * batch 2 nhưng nguồn là ẢNH thay vì audio):
 * Value contract (HOI-9): pairs-map — như vocab-listening-completion
 * ('letter' → Record<blankKey, letter>; 'text-area' → {[answerKey]: text}).
 */
export interface VocabWordCompletionQuestion extends QuestionBase {
  type: 'vocab-word-completion';
  image?: ExerciseImageAsset;
  answerType: 'letter' | 'text-area';
  vocabTerm?: VocabTerm;
  scrambleWords?: ExerciseWord[];
  answerKey?: string;
}

/**
 * 47. VocabWordMultipleChoice — VocabWordMultipleChoicePage
 * (BlockItemVocabWordMultipleChoiceImage — ảnh max-height 200 + Answer
 * Selection: grid minmax(320px, max-content) justify-content center gap 12,
 * chọn 1 — setUserAnswers replace).
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface VocabWordMultipleChoiceQuestion extends QuestionBase {
  type: 'vocab-word-multiple-choice';
  image?: ExerciseImageAsset;
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/** Option có phát âm — vocab-word-multiple-choice-audio (doltech options). */
export interface AudioChoiceOption extends ExerciseOption {
  /** Phiên âm IPA (inputType 'pronounce' phát theo phiên âm — mock). */
  pronounce?: string;
  audio?: ExerciseAudioAsset;
}
/**
 * 48. VocabWordMultipleChoiceAudio — VocabWordMultipleChoiceAudioPage
 * (AnswerSelection: grid minmax(304px, max-content) (≥744 320px) center gap
 * 12; ExerciseOptionAudioNumber — chip số 28×28 + wave visualizer padding
 * 2px 20px 2px 12px (wakii mock glyph ▶); bấm option CHỌN + phát audio option
 * đó (audio url / pronounce / text theo inputType — playback mock)).
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface VocabWordMultipleChoiceAudioQuestion extends QuestionBase {
  type: 'vocab-word-multiple-choice-audio';
  image?: ExerciseImageAsset;
  inputType?: 'audio' | 'pronounce' | 'text';
  options: AudioChoiceOption[];
  correctAnswers?: string[];
}

/**
 * 49. CompletionConversationMultipleChoice — CompletionConversationMultiple
 * ChoicePage (SpeechLines: DOL bubble trái avatar + ItemConversationLine;
 * USER bubble PHẢI nền blue10 viền blue60 chứa đáp án đã chọn — SpeakIcon 28
 * + text medium/18-24, trống → ExerciseTextBlankText active (min-width 120);
 * + AnswerSelection: grid 1 cột gap 12 padding `60px 0 40px`, chọn 1).
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface CompletionConversationMultipleChoiceQuestion extends QuestionBase {
  type: 'completion-conversation-multiple-choice';
  /** Các line hội thoại theo thứ tự — DOL phát, USER là chỗ chọn đáp án. */
  speakers: ConversationSpeaker[];
  sentences: ConversationSentence[];
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/**
 * 50. CompletionSentenceGapFill — CompletionSentenceGapFillPage
 * (BlockItemCompletionSentenceGapFillPassage — bubble avatar + ItemPassage
 * Line words gap 6 + Answer: container min-height 108 padding 14px 16px
 * radius 16 viền 1px neutral20 (focus-within blue80 + ring blue10) với blank
 * Slate = ExerciseFieldLineText min-width 64).
 * Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
 */
export interface CompletionSentenceGapFillQuestion extends QuestionBase {
  type: 'completion-sentence-gap-fill';
  avatar?: ExerciseImageAsset;
  /** Câu mẫu trong bubble (doltech words). */
  words: ExerciseWord[];
  /** Form điền — BLANK là ô nhập (doltech script.content). */
  script: ExerciseWord[];
}

/**
 * 51. CompletionSentenceMultipleChoice — CompletionSentenceMultipleChoicePage
 * (Script: bubble avatar + ItemGapFillMultipleChoiceLine (words gap 8, BLANK
 * hiển thị đáp án đã chọn qua ExerciseTextBlankText) + AnswerSelection: grid
 * minmax(0,1fr) gap 12 paddingTop 40 — chọn 1 replace).
 * Value contract (HOI-9): string — optionKey đã chọn.
 */
export interface CompletionSentenceMultipleChoiceQuestion extends QuestionBase {
  type: 'completion-sentence-multiple-choice';
  avatar?: ExerciseImageAsset;
  words: ExerciseWord[];
  options: ExerciseOption[];
  correctAnswers?: string[];
}

/** Đính kèm trên đầu completion form — doltech AttachedQuestionModel. */
export interface AttachedQuestionContent {
  audio?: ExerciseAudioAsset;
  image?: ExerciseImageAsset;
  /** Đoạn văn đọc trước (doltech AttachedPassage — words flow). */
  words?: ExerciseWord[];
}
/** Đáp án 1 blank của completion-with-given-letters. */
export interface GivenLetterAnswer {
  blankKey: string;
  /** Từ đầy đủ (để reveal prefix). */
  originalAnswer: string;
  /** Số chữ cái mở sẵn. */
  displayedChars?: number;
  /** Chữ cái gợi ý kế (hint). */
  hint?: string;
}
/** Gợi ý đáp án cuối trang — doltech answerHint {content[], enabled}. */
export interface AnswerHintContent {
  enabled?: boolean;
  content: string[];
}

/**
 * 52. CompletionWithGivenLetters — CompletionWithGivenLettersPage
 * (BlockItemAttachedQuestion + completionForm BLANK = ExerciseFieldLineText
 * Hint: revealed prefix (originalAnswer.slice(0, displayedChars)) + input
 * min-width 40 kèm hint chữ cái) — KHÔNG answerHint (khác with/without-hint).
 * Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
 */
export interface CompletionWithGivenLettersQuestion extends QuestionBase {
  type: 'completion-with-given-letters';
  attached?: AttachedQuestionContent;
  words: ExerciseWord[];
  correctAnswers?: GivenLetterAnswer[];
}

/**
 * 53. CompletionWithHint — CompletionWithHintPage (completionForm BLANK =
 * ExerciseFieldLineDropdown — mini dropdown CHỌN đáp án trong line (options
 * từ answer.options) + answerHint pills "💡 Gợi ý").
 * Value contract (HOI-9): pairs-map — Record<blankKey, optionKey>.
 */
export interface CompletionWithHintQuestion extends QuestionBase {
  type: 'completion-with-hint';
  attached?: AttachedQuestionContent;
  words: ExerciseWord[];
  /** Ngân hàng đáp án cho dropdown blank (doltech answer.options). */
  options: ExerciseOption[];
  answerHint?: AnswerHintContent;
  /** Đáp án blankKey → optionKey (khi có dữ liệu chấm). */
  correctPairs?: Record<string, string>;
}

/**
 * 54. CompletionWithoutHint — CompletionWithoutHintPage (completionForm BLANK
 * = ExerciseFieldLineText min-width 64 + answerHint pills — form giống
 * completion-sentence-gap-fill nhưng KHÔNG passage bubble, CÓ attached).
 * Value contract (HOI-9): pairs-map — Record<blankKey, answer>.
 */
export interface CompletionWithoutHintQuestion extends QuestionBase {
  type: 'completion-without-hint';
  attached?: AttachedQuestionContent;
  words: ExerciseWord[];
  answerHint?: AnswerHintContent;
}

/**
 * 55. ConnectionReading — ConnectionReadingPage (BlockItemConnectionReading
 * Sentences — ExerciseOptionPick: chip tròn 24×24 gray20/black70 + word flow
 * wrap gap 8 WordTile; bấm từ nối tiếp — sai nhóm → incorrect 800ms reset,
 * đủ nhóm đúng → khoá correct (doltech correctAnswers groups)).
 * Value contract (HOI-9): ordered-ids — các word key đã chọn theo thứ tự bấm
 * (nhóm đúng đã khoá vẫn nằm trong mảng).
 */
export interface ConnectionReadingQuestion extends QuestionBase {
  type: 'connection-reading';
  /** Mỗi câu 1 hàng: chip số + các từ bấm được (word.id duy nhất). */
  sentences: Array<Array<{ key: string; value: string }>>;
  /** Nhóm đúng — mỗi nhóm = bộ key nối thành cặp/cụm (doltech selectedItems). */
  correctGroups?: Array<{ key: string; items: string[] }>;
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
  | DictationSentenceMainIdeaQuestion
  // batch 3
  | DictationSentenceMultipleChoiceQuestion
  | DictationWordMultipleChoiceQuestion
  | DictationGapFillMultipleChoiceQuestion
  | DictationGapFillSelectionQuestion
  | DictationWithTextAreaQuestion
  | ListeningTestQuestion
  | MatchingInfoQuestion
  | MiniMentalModalQuestion
  | MultipleChoiceQuestion
  | NoteCompletionByParagraphQuestion
  | NoteCompletionBySentenceQuestion
  | NoteCompletionFullQuestionQuestion
  // batch 4
  | PredictingAnswersBySentenceQuestion
  | PredictingAnswersFullQuestionQuestion
  | SentenceBuildingQuestion
  | SimplifySentenceQuestion
  | SimplifySentenceMainIdeaQuestion
  | SingleAnswerGapFillQuestion
  | VocabCategorizeQuestion
  | VocabMatchingImageQuestion
  | VocabSpotQuestion
  | VocabWordCompletionQuestion
  | VocabWordMultipleChoiceQuestion
  | VocabWordMultipleChoiceAudioQuestion
  | CompletionConversationMultipleChoiceQuestion
  | CompletionSentenceGapFillQuestion
  | CompletionSentenceMultipleChoiceQuestion
  | CompletionWithGivenLettersQuestion
  | CompletionWithHintQuestion
  | CompletionWithoutHintQuestion
  | ConnectionReadingQuestion;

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
  // batch 3
  'dictation-sentence-multiple-choice': 'string',
  'dictation-word-multiple-choice': 'string',
  'dictation-gap-fill-multiple-choice': 'string',
  'dictation-gap-fill-selection': 'pairs-map',
  'dictation-with-text-area': 'string',
  'listening-test': 'pairs-map',
  'matching-info': 'pairs-map',
  'mini-mental-modal': 'pairs-map',
  'multiple-choice': 'ordered-ids',
  'note-completion-by-paragraph': 'pairs-map',
  'note-completion-by-sentence': 'pairs-map',
  'note-completion-full-question': 'pairs-map',
  // batch 4
  'predicting-answers-by-sentence': 'ordered-ids',
  'predicting-answers-full-question': 'pairs-map',
  'sentence-building': 'ordered-ids',
  'simplify-sentence': 'ordered-ids',
  'simplify-sentence-main-idea': 'ordered-ids',
  'single-answer-gap-fill': 'string',
  'vocab-categorize': 'pairs-map',
  'vocab-matching-image': 'pairs-map',
  'vocab-spot': 'ordered-ids',
  'vocab-word-completion': 'pairs-map',
  'vocab-word-multiple-choice': 'string',
  'vocab-word-multiple-choice-audio': 'string',
  'completion-conversation-multiple-choice': 'string',
  'completion-sentence-gap-fill': 'pairs-map',
  'completion-sentence-multiple-choice': 'string',
  'completion-with-given-letters': 'pairs-map',
  'completion-with-hint': 'pairs-map',
  'completion-without-hint': 'pairs-map',
  'connection-reading': 'ordered-ids',
};

/** dictation / word-scramble / multiple-choice / text-area family — text hoặc optionKey. */
export type TextValue = string;
/** arrangement family / connection-and-relationship / main-idea — mảng option key theo thứ tự. */
export type OrderedIdsValue = string[];
/** pairs-map — blankKey→answer | optionKey→matchKey | positionKey→optionKey | itemKey→answer | sentenceId→speechRef | composite key (listening-test/mini-mental-modal `${questionId}:${optionKey}`→optionKey). */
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
