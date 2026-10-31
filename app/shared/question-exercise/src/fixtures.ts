// Fixtures batch 1 dùng chung cho exercise-renderers.spec.tsx + parity spec —
// MỖI fixture tương ứng 1 doltech page; giá trị mô phỏng question content
// (không parse schema ở module này — types là TS structural, sai shape sẽ
// nổ ngay khi renderer render trong spec).
import type {
  AnyExerciseQuestion,
  CompletionSentenceArrangementQuestion,
  DictationQuestion,
  DictationWithArrangementQuestion,
  ErrorDetectionQuestion,
  GapFillQuestion,
  RepeatingQuestion,
  SentenceArrangementQuestion,
  SpeakingMiniMockSimpleQuestion,
  VocabLabelingQuestion,
  VocabMatchingQuestion,
  WordScrambleQuestion,
} from './types';

/** data-URI SVG nhỏ — fixture ảnh không cần asset ngoài. */
export const TINY_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#dbeafe"/><circle cx="80" cy="100" r="30" fill="#93c5fd"/><rect x="180" y="60" width="90" height="80" rx="8" fill="#60a5fa"/></svg>',
  );

/** 1. dictation — "The _ is _ today." (2 blank) */
export const dictation: DictationQuestion = {
  id: 'qe-dictation',
  type: 'dictation',
  title: 'Nghe và điền từ thiếu',
  words: [
    { key: 'w1', value: 'The', type: 'TEXT' },
    { key: 'b1', value: 'sun', type: 'BLANK' },
    { key: 'w2', value: 'is', type: 'TEXT' },
    { key: 'b2', value: 'shining', type: 'BLANK' },
    { key: 'w3', value: 'today', type: 'TEXT' },
    { key: 'w4', value: '.', type: 'PUNCTUATION' },
  ],
};

/** 2. dictation-with-arrangement — script 4 slot + bank 5 (1 từ nhiễu). */
export const dictationWithArrangement: DictationWithArrangementQuestion = {
  id: 'qe-dwa',
  type: 'dictation-with-arrangement',
  title: 'Nghe và sắp xếp từ',
  audio: { url: 'https://cdn.example.com/audio/dwa.mp3' },
  script: [
    { key: 's1', value: 'She', type: 'TEXT' },
    { key: 's2', value: 'loves', type: 'BLANK' },
    { key: 's3', value: 'green', type: 'BLANK' },
    { key: 's4', value: 'tea', type: 'BLANK' },
    { key: 's5', value: 'very', type: 'BLANK' },
    { key: 's6', value: 'much', type: 'TEXT' },
    { key: 's7', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'o1', value: 'much' },
    { key: 'o2', value: 'very' },
    { key: 'o3', value: 'tea' },
    { key: 'o4', value: 'green' },
    { key: 'o5', value: 'loves' },
    { key: 'o6', value: 'coffee' }, // từ nhiễu (CONFUSION)
  ],
};

/** 3. gap-fill — "We live in ___ big ___ on Main Street." */
export const gapFill: GapFillQuestion = {
  id: 'qe-gap-fill',
  type: 'gap-fill',
  title: 'Điền vào chỗ trống',
  audio: { url: 'https://cdn.example.com/audio/gap.mp3' },
  words: [
    { key: 't1', value: 'We', type: 'TEXT' },
    { key: 't2', value: 'live', type: 'TEXT' },
    { key: 't3', value: 'in', type: 'TEXT' },
    { key: 'b1', value: 'a', type: 'BLANK' },
    { key: 't4', value: 'big', type: 'TEXT' },
    { key: 'b2', value: 'house', type: 'BLANK' },
    { key: 't5', value: 'on', type: 'TEXT' },
    { key: 't6', value: 'Main', type: 'TEXT' },
    { key: 't7', value: 'Street', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
};

/** Base matching dùng chung 4/5. */
function matchingBase(type: VocabMatchingQuestion['type']): VocabMatchingQuestion {
  return {
    id: `qe-${type}`,
    type,
    title: 'Nối từ với nghĩa',
    options: [
      { key: 'op1', value: 'apple' },
      { key: 'op2', value: 'banana' },
    ],
    matches: [
      { key: 'm1', value: 'quả chuối' },
      { key: 'm2', value: 'quả táo' },
    ],
    correctPairs: { op1: 'm2', op2: 'm1' },
  };
}

/** 4. vocab-matching-text */
export const vocabMatchingText: VocabMatchingQuestion = matchingBase('vocab-matching-text');

/** 5. vocab-matching-audio — cột phải là audio. */
export const vocabMatchingAudio: VocabMatchingQuestion = {
  ...matchingBase('vocab-matching-audio'),
  matches: [
    { key: 'm1', value: 'quả chuối', audio: { url: 'https://cdn.example.com/audio/banana.mp3' } },
    { key: 'm2', value: 'quả táo', audio: { url: 'https://cdn.example.com/audio/apple.mp3' } },
  ],
};

/** 6. word-scramble — gháp "ICE CREAM" (I_E CREA_). */
export const wordScramble: WordScrambleQuestion = {
  id: 'qe-word-scramble',
  type: 'word-scramble',
  title: 'Sắp xếp chữ cái',
  vocabTerm: 'ICE CREAM',
  image: { path: TINY_SVG, name: 'ice-cream' },
  words: [
    { key: 'l1', value: 'I', type: 'TEXT' },
    { key: 'b1', value: 'C', type: 'BLANK' },
    { key: 'b2', value: 'E', type: 'BLANK' },
    { key: 'p1', value: ' ', type: 'PUNCTUATION' },
    { key: 'l2', value: 'C', type: 'TEXT' },
    { key: 'l3', value: 'R', type: 'TEXT' },
    { key: 'l4', value: 'E', type: 'TEXT' },
    { key: 'b3', value: 'A', type: 'BLANK' },
    { key: 'b4', value: 'M', type: 'BLANK' },
  ],
  options: [
    { key: 'o1', value: 'M' },
    { key: 'o2', value: 'C' },
    { key: 'o3', value: 'A' },
    { key: 'o4', value: 'E' },
    { key: 'o5', value: 'X' }, // chữ nhiễu
  ],
};

/** 7. sentence-arrangement — 4 câu cần xếp. */
export const sentenceArrangement: SentenceArrangementQuestion = {
  id: 'qe-sentence-arrangement',
  type: 'sentence-arrangement',
  title: 'Sắp xếp thành câu đúng',
  numbering: ['a', 'b', 'c', 'd'],
  options: [
    { key: 'k1', value: 'Boil water' },
    { key: 'k2', value: 'Add tea leaves' },
    { key: 'k3', value: 'Wait 3 minutes' },
    { key: 'k4', value: 'Pour into cup' },
  ],
};

/** 8. completion-sentence-arrangement — ảnh + câu khuyết + bank. */
export const completionSentenceArrangement: CompletionSentenceArrangementQuestion = {
  id: 'qe-csa',
  type: 'completion-sentence-arrangement',
  title: 'Hoàn thành câu',
  image: { path: TINY_SVG, name: 'kitchen' },
  words: [
    { key: 't1', value: 'She', type: 'TEXT' },
    { key: 'b1', value: 'is', type: 'BLANK' },
    { key: 't2', value: 'cooking', type: 'TEXT' },
    { key: 'b2', value: 'dinner', type: 'BLANK' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'o1', value: 'dinner' },
    { key: 'o2', value: 'is' },
    { key: 'o3', value: 'lunch' },
  ],
};

/** 9. error-detection — 2 lỗi trong câu. */
export const errorDetection: ErrorDetectionQuestion = {
  id: 'qe-error-detection',
  type: 'error-detection',
  title: 'Tìm và sửa lỗi',
  words: [
    { key: 't1', value: 'Yesterday', type: 'TEXT' },
    { key: 'e1', value: 'he', type: 'BLANK' }, // sai: "he go" → "he went"... lỗi là "go"
    { key: 't2', value: 'go', type: 'TEXT' },
    { key: 'e2', value: 'to', type: 'BLANK' }, // giả lập lỗi 2
    { key: 't3', value: 'school', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
};

/** 10. repeating — script cần nói lại. */
export const repeating: RepeatingQuestion = {
  id: 'qe-repeating',
  type: 'repeating',
  title: 'Nói lại câu',
  script: 'The quick brown fox jumps over the lazy dog.',
};

/** 11. speaking-mini-mock-simple. */
export const speakingMiniMockSimple: SpeakingMiniMockSimpleQuestion = {
  id: 'qe-mini-mock',
  type: 'speaking-mini-mock-simple',
  title: 'Nói tự do',
  prompt: 'Talk about your favorite food and why you like it.',
};

/** 12. vocab-labeling — ảnh 320×200, 2 spot. */
export const vocabLabeling: VocabLabelingQuestion = {
  id: 'qe-vocab-labeling',
  type: 'vocab-labeling',
  title: 'Gắn nhãn cho ảnh',
  image: { path: TINY_SVG, name: 'scene' },
  containerWidth: 320,
  containerHeight: 200,
  spots: [
    { key: 'pos1', x: 80, y: 100 },
    { key: 'pos2', x: 225, y: 100 },
  ],
  options: [
    { key: 'opt1', value: 'ball' },
    { key: 'opt2', value: 'box' },
  ],
  correctPairs: { pos1: 'opt1', pos2: 'opt2' },
};

/** Toàn bộ 12 fixture theo renderer id — host dispatch test dùng. */
export const ALL_FIXTURES: Array<[string, AnyExerciseQuestion]> = [
  ['dictation', dictation],
  ['dictation-with-arrangement', dictationWithArrangement],
  ['gap-fill', gapFill],
  ['vocab-matching-text', vocabMatchingText],
  ['vocab-matching-audio', vocabMatchingAudio],
  ['word-scramble', wordScramble],
  ['sentence-arrangement', sentenceArrangement],
  ['completion-sentence-arrangement', completionSentenceArrangement],
  ['error-detection', errorDetection],
  ['repeating', repeating],
  ['speaking-mini-mock-simple', speakingMiniMockSimple],
  ['vocab-labeling', vocabLabeling],
];
