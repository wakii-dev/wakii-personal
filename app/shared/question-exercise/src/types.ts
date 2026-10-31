// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-exercise — types batch 1 (HOI-9, 12 interactive types).
//
// Nguồn spec (READ-ONLY): doltech libs/domains/exercise-v2/src/lib/do-exercise/
//  - Engine: DoExercise.tsx + shared/utils/constants.ts (ExerciseTestTypeEnum)
//    — flow page Loading → Introduction → {Question | Break | Text}* →
//    Conclusion (→ Ending). MAX_REDO_ATTEMPT = 2 lấy từ app entry
//    apps/course-exercise-v2/pages/user-exercise/[exerciseId]/index.tsx.
//  - 12 question-pages/*/ (mỗi renderer ghi anchor file doltech ở header).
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

// ── 12 question types (batch 1) ──────────────────────────────────────────────

export const EXERCISE_QUESTION_TYPES = [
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
  | VocabLabelingQuestion;

// ── Value contracts (HOI-9) ──────────────────────────────────────────────────

/** Hợp đồng giá trị của từng renderer — khóa trong registry.spec. */
export type ExerciseValueContract =
  | 'string' // dictation, word-scramble
  | 'ordered-ids' // dictation-with-arrangement, sentence-arrangement, completion-sentence-arrangement
  | 'pairs-map' // vocab-matching-*, vocab-labeling, gap-fill
  | 'indexed-corrections' // error-detection
  | 'speech-ref'; // repeating, speaking-mini-mock-simple (placeholder — chưa emit)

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
};

/** dictation / word-scramble — text hoàn chỉnh. */
export type TextValue = string;
/** arrangement family — mảng option key theo thứ tự. */
export type OrderedIdsValue = string[];
/** pairs-map — blankKey→answer | optionKey→matchKey | positionKey→optionKey. */
export type PairsMapValue = Record<string, string>;
/** error-detection — {index, correction}[] theo thứ tự ô lỗi. */
export interface IndexedCorrection {
  index: number;
  correction: string;
}
export type IndexedCorrectionsValue = IndexedCorrection[];
/** repeating / speaking — ref audio đã nói (blob/S3 path); null = chưa nói. */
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
