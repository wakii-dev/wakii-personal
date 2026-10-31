// Fixtures batch 1 + batch 2 + batch 3 + batch 4 dùng chung cho exercise-
// renderers.spec.tsx + parity spec — MỖI fixture tương ứng 1 doltech page;
// giá trị mô phỏng question content (không parse schema ở module này — types
// là TS structural, sai shape sẽ nổ ngay khi renderer render trong spec).
import type {
  AnyExerciseQuestion,
  CompletionSentenceArrangementQuestion,
  CompletionConversationMultipleChoiceQuestion,
  CompletionSentenceGapFillQuestion,
  CompletionSentenceMultipleChoiceQuestion,
  CompletionWithGivenLettersQuestion,
  CompletionWithHintQuestion,
  CompletionWithoutHintQuestion,
  ConnectionReadingQuestion,
  ConversationQuestion,
  DictationGapFillMultipleChoiceQuestion,
  DictationGapFillSelectionQuestion,
  DictationQuestion,
  DictationConnectionAndRelationshipQuestion,
  DictationSentenceMainIdeaQuestion,
  DictationSentenceMultipleChoiceQuestion,
  DictationWithArrangementQuestion,
  DictationWithTextAreaQuestion,
  DictationWordMultipleChoiceQuestion,
  ErrorDetectionQuestion,
  GapFillQuestion,
  ListeningTestQuestion,
  MatchingInfoQuestion,
  MiniMentalModalQuestion,
  MultipleChoiceQuestion,
  NoteCompletionByParagraphQuestion,
  NoteCompletionBySentenceQuestion,
  NoteCompletionFullQuestionQuestion,
  PredictingAnswersBySentenceQuestion,
  PredictingAnswersFullQuestionQuestion,
  RepeatingQuestion,
  RepeatingSimpleQuestion,
  SentenceArrangementQuestion,
  SentenceBuildingQuestion,
  SimplifySentenceMainIdeaQuestion,
  SimplifySentenceQuestion,
  SingleAnswerGapFillQuestion,
  SpeakingMiniMockCueCardQuestion,
  SpeakingMiniMockImageQuestion,
  SpeakingMiniMockSimpleQuestion,
  VocabCategorizeQuestion,
  VocabIllustratedListeningTextAreaQuestion,
  VocabIllustratedListeningWordMultipleChoiceQuestion,
  VocabIllustratedListeningWordScrambleQuestion,
  VocabLabelingQuestion,
  VocabListeningAndGapFillQuestion,
  VocabListeningCompletionQuestion,
  VocabListeningMultipleChoiceQuestion,
  VocabMatchingImageQuestion,
  VocabMatchingQuestion,
  VocabSpotQuestion,
  VocabWordCompletionQuestion,
  VocabWordMultipleChoiceAudioQuestion,
  VocabWordMultipleChoiceQuestion,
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

// ── batch 2 (audio-family) ───────────────────────────────────────────────────

/** 13. vocab-listening-and-gap-fill — 2 mục nghe-điền. */
export const vocabListeningAndGapFill: VocabListeningAndGapFillQuestion = {
  id: 'qe-vlgf',
  type: 'vocab-listening-and-gap-fill',
  title: 'Nghe và điền từ',
  items: [
    {
      key: 'q1',
      prompt: 'I go to school by',
      audio: { url: 'https://cdn.example.com/audio/bus.mp3' },
    },
    {
      key: 'q2',
      prompt: 'She drinks coffee in the',
      audio: { url: 'https://cdn.example.com/audio/morning.mp3' },
    },
  ],
};

/** 14. vocab-listening-completion — answerType 'letter' (ghép chữ). */
export const vocabListeningCompletion: VocabListeningCompletionQuestion = {
  id: 'qe-vlc',
  type: 'vocab-listening-completion',
  title: 'Nghe và hoàn thành từ',
  audio: { url: 'https://cdn.example.com/audio/apple.mp3' },
  answerType: 'letter',
  vocabTerm: { key: 'term', word: 'APPLE', meaning: 'quả táo', vocabType: 'noun' },
  scrambleWords: [
    { key: 'l1', value: 'A', type: 'TEXT' },
    { key: 'b1', value: 'P', type: 'BLANK' },
    { key: 'b2', value: 'P', type: 'BLANK' },
    { key: 'l2', value: 'E', type: 'TEXT' },
  ],
};

/** 14b. vocab-listening-completion — answerType 'text-area' (cùng registry id). */
export const vocabListeningCompletionTextArea: VocabListeningCompletionQuestion = {
  ...vocabListeningCompletion,
  answerType: 'text-area',
};

/** 15. vocab-listening-multiple-choice — audio + 3 option. */
export const vocabListeningMultipleChoice: VocabListeningMultipleChoiceQuestion = {
  id: 'qe-vlmc',
  type: 'vocab-listening-multiple-choice',
  title: 'Nghe và chọn nghĩa',
  audio: { url: 'https://cdn.example.com/audio/water.mp3' },
  options: [
    { key: 'o1', value: 'nước' },
    { key: 'o2', value: 'lửa' },
    { key: 'o3', value: 'gió' },
  ],
  correctAnswers: ['o1'],
};

/** 16. vocab-illustrated-listening-text-area — ảnh + ô nhập. */
export const vocabIllustratedListeningTextArea: VocabIllustratedListeningTextAreaQuestion = {
  id: 'qe-vilta',
  type: 'vocab-illustrated-listening-text-area',
  title: 'Nhìn tranh nghe và nhập đáp án',
  image: { path: TINY_SVG, name: 'ball' },
  audio: { url: 'https://cdn.example.com/audio/ball.mp3' },
  audioEnabled: true,
};

/** 17. vocab-illustrated-listening-word-multiple-choice — ảnh + 4 từ. */
export const vocabIllustratedListeningWordMultipleChoice: VocabIllustratedListeningWordMultipleChoiceQuestion = {
  id: 'qe-vilwmc',
  type: 'vocab-illustrated-listening-word-multiple-choice',
  title: 'Chọn từ đúng cho tranh',
  image: { path: TINY_SVG, name: 'fruit' },
  audio: { url: 'https://cdn.example.com/audio/fruit.mp3' },
  audioEnabled: true,
  options: [
    { key: 'w1', value: 'apple' },
    { key: 'w2', value: 'banana' },
    { key: 'w3', value: 'cherry' },
    { key: 'w4', value: 'durian' },
  ],
  correctAnswers: ['w1'],
};

/** 18. vocab-illustrated-listening-word-scramble — ghép "C_AT" từ bank. */
export const vocabIllustratedListeningWordScramble: VocabIllustratedListeningWordScrambleQuestion = {
  id: 'qe-vilws',
  type: 'vocab-illustrated-listening-word-scramble',
  title: 'Nghe và ghép chữ',
  image: { path: TINY_SVG, name: 'cat' },
  audio: { url: 'https://cdn.example.com/audio/cat.mp3' },
  audioEnabled: true,
  vocabTerm: { word: 'CAT', meaning: 'con mèo', vocabType: 'noun' },
  scrambleWords: [
    { key: 'l1', value: 'C', type: 'TEXT' },
    { key: 'b1', value: 'A', type: 'BLANK' },
    { key: 'b2', value: 'T', type: 'BLANK' },
  ],
  options: [
    { key: 'o1', value: 'A' },
    { key: 'o2', value: 'T' },
    { key: 'o3', value: 'X' }, // chữ nhiễu
  ],
};

/** 19. conversation — cover + 3 line (DOL → USER → NARRATOR). */
export const conversation: ConversationQuestion = {
  id: 'qe-conversation',
  type: 'conversation',
  title: 'At the coffee shop',
  cover: { path: TINY_SVG, name: 'coffee-shop' },
  speakers: [
    { key: 'sp1', type: 'DOL', name: 'Mai', avatar: { path: TINY_SVG, name: 'mai' } },
    { key: 'sp2', type: 'USER', name: 'Bạn' },
    { key: 'sp3', type: 'NARRATOR' },
  ],
  sentences: [
    {
      id: 's1',
      script: 'Good morning! What can I get for you?',
      speakerType: 'DOL',
      words: [
        { key: 's1-w1', value: 'Good', type: 'TEXT' },
        { key: 's1-w2', value: 'morning', type: 'TEXT', meaning: 'buổi sáng' },
        { key: 's1-p1', value: '!', type: 'PUNCTUATION' },
      ],
    },
    {
      id: 's2',
      script: 'I would like an iced coffee, please.',
      speakerType: 'USER',
    },
    {
      id: 's3',
      script: 'Mai orders an iced coffee.',
      speakerType: 'NARRATOR',
    },
  ],
};

/** 20. repeating-simple — script trong bubble + toggle ẩn/hiện. */
export const repeatingSimple: RepeatingSimpleQuestion = {
  id: 'qe-repeating-simple',
  type: 'repeating-simple',
  title: 'Nói lại câu sau',
  avatar: { path: TINY_SVG, name: 'teacher' },
  script: 'Practice makes perfect.',
  words: [
    { key: 'w1', value: 'Practice', type: 'TEXT' },
    { key: 'w2', value: 'makes', type: 'TEXT', meaning: 'làm cho' },
    { key: 'w3', value: 'perfect', type: 'TEXT', meaning: 'hoàn hảo' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
};

/** 21. speaking-mini-mock-cue-card — cuecard + gợi ý. */
export const speakingMiniMockCueCard: SpeakingMiniMockCueCardQuestion = {
  id: 'qe-smcc',
  type: 'speaking-mini-mock-cue-card',
  title: 'Describe your best friend',
  avatar: { path: TINY_SVG, name: 'examiner' },
  cueCard: 'Name, how you met, personality, a memory together.',
  recommendAnswer: 'My best friend is Lan. We met in primary school...',
};

/** 22. speaking-mini-mock-image — ảnh + gợi ý. */
export const speakingMiniMockImage: SpeakingMiniMockImageQuestion = {
  id: 'qe-smi',
  type: 'speaking-mini-mock-image',
  title: 'Describe the picture',
  image: { path: TINY_SVG, name: 'market' },
  recommendAnswer: 'In the picture, people are shopping at a market...',
};

/** 23. dictation-connection-and-relationship — 2 audio + 3 option. */
export const dictationConnectionAndRelationship: DictationConnectionAndRelationshipQuestion = {
  id: 'qe-dcar',
  type: 'dictation-connection-and-relationship',
  title: 'Nghe và chọn mối quan hệ',
  audios: [
    { url: 'https://cdn.example.com/audio/q1.mp3' },
    { url: 'https://cdn.example.com/audio/q2.mp3' },
  ],
  choiceType: 'single',
  options: [
    { key: 'o1', value: 'Họ là bạn học' },
    { key: 'o2', value: 'Họ là đồng nghiệp' },
    { key: 'o3', value: 'Họ là chị em' },
  ],
  correctAnswers: ['o3'],
};

/** 24. dictation-sentence-main-idea — điền lại câu từ bank (key trùng word). */
export const dictationSentenceMainIdea: DictationSentenceMainIdeaQuestion = {
  id: 'qe-dsmi',
  type: 'dictation-sentence-main-idea',
  title: 'Nghe và điền ý chính',
  audio: { url: 'https://cdn.example.com/audio/sentence.mp3' },
  words: [
    { key: 'k1', value: 'Teamwork', type: 'TEXT' },
    { key: 'k2', value: 'makes', type: 'TEXT' },
    { key: 'k3', value: 'dreams', type: 'TEXT' },
    { key: 'k4', value: 'work', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'k3', value: 'dreams' },
    { key: 'k1', value: 'Teamwork' },
    { key: 'k4', value: 'work' },
    { key: 'k2', value: 'makes' },
  ],
  isShuffleOption: true,
};

// ── batch 3 (dictation-MC / listening / matching / note-completion) ──────────

/** 25. dictation-sentence-multiple-choice — bubble avatar + 3 option. */
export const dictationSentenceMultipleChoice: DictationSentenceMultipleChoiceQuestion = {
  id: 'qe-dsmc',
  type: 'dictation-sentence-multiple-choice',
  title: 'Nghe câu và chọn nghĩa đúng',
  audio: { url: 'https://cdn.example.com/audio/sentence-mc.mp3' },
  avatar: { path: TINY_SVG, name: 'speaker' },
  options: [
    { key: 'o1', value: 'Cô ấy đi chợ' },
    { key: 'o2', value: 'Cô ấy đi học' },
    { key: 'o3', value: 'Cô ấy đi làm' },
  ],
  correctAnswers: ['o2'],
};

/** 26. dictation-word-multiple-choice — audio 92 + 4 option (2 cột). */
export const dictationWordMultipleChoice: DictationWordMultipleChoiceQuestion = {
  id: 'qe-dwmc',
  type: 'dictation-word-multiple-choice',
  title: 'Nghe và chọn từ bạn nghe được',
  audio: { url: 'https://cdn.example.com/audio/word-mc.mp3' },
  options: [
    { key: 'w1', value: 'beautiful' },
    { key: 'w2', value: 'bautiful' },
    { key: 'w3', value: 'beautifl' },
    { key: 'w4', value: 'beautyful' },
  ],
  correctAnswers: ['w1'],
};

/** 27. dictation-gap-fill-multiple-choice — câu khuyết trong bubble + 3 option. */
export const dictationGapFillMultipleChoice: DictationGapFillMultipleChoiceQuestion = {
  id: 'qe-dgfmc',
  type: 'dictation-gap-fill-multiple-choice',
  title: 'Nghe và chọn từ thích hợp',
  audio: { url: 'https://cdn.example.com/audio/gap-mc.mp3' },
  avatar: { path: TINY_SVG, name: 'teacher' },
  words: [
    { key: 't1', value: 'She', type: 'TEXT', meaning: 'cô ấy' },
    { key: 'b1', value: 'drinks', type: 'BLANK' },
    { key: 't2', value: 'coffee', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'o1', value: 'drinks' },
    { key: 'o2', value: 'eats' },
    { key: 'o3', value: 'plays' },
  ],
  correctAnswers: ['o1'],
};

/** 28. dictation-gap-fill-selection — 2 blank + bank 4 từ (1 nhiễu). */
export const dictationGapFillSelection: DictationGapFillSelectionQuestion = {
  id: 'qe-dgfs',
  type: 'dictation-gap-fill-selection',
  title: 'Nghe và điền từ vào chỗ trống',
  audio: { url: 'https://cdn.example.com/audio/gap-select.mp3' },
  words: [
    { key: 't1', value: 'I', type: 'TEXT' },
    { key: 'b1', value: 'usually', type: 'BLANK' },
    { key: 't2', value: 'go', type: 'TEXT' },
    { key: 'b2', value: 'swimming', type: 'BLANK' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'o1', value: 'usually' },
    { key: 'o2', value: 'swimming' },
    { key: 'o3', value: 'never' },
    { key: 'o4', value: 'running' },
  ],
  correctAnswers: [
    { blankKey: 'b1', answers: ['o1', 'o3'] },
    { blankKey: 'b2', answers: ['o2', 'o4'] },
  ],
};

/** 29. dictation-with-text-area — nghe và viết lại câu. */
export const dictationWithTextArea: DictationWithTextAreaQuestion = {
  id: 'qe-dwta',
  type: 'dictation-with-text-area',
  title: 'Nghe và viết lại câu bằng tiếng Anh',
  audio: { url: 'https://cdn.example.com/audio/rewrite.mp3' },
  avatar: { path: TINY_SVG, name: 'speaker' },
};

/** 30. listening-test — player đầy đủ + 2 câu hỏi. */
export const listeningTest: ListeningTestQuestion = {
  id: 'qe-listening-test',
  type: 'listening-test',
  title: 'Nghe đoạn hội thoại và trả lời câu hỏi',
  audio: { url: 'https://cdn.example.com/audio/conversation-full.mp3' },
  questions: [
    {
      id: 'q1',
      questionDetail: 'What does the woman want to buy?',
      textType: 'short',
      choiceType: 'single',
      options: [
        { key: 'a1', value: 'A shirt' },
        { key: 'a2', value: 'Shoes' },
      ],
      correctAnswers: ['a1'],
    },
    {
      id: 'q2',
      questionDetail: 'Which colors are available?',
      textType: 'short',
      choiceType: 'multiple',
      options: [
        { key: 'b1', value: 'Blue' },
        { key: 'b2', value: 'Red' },
        { key: 'b3', value: 'Green' },
      ],
      correctAnswers: ['b1', 'b3'],
    },
  ],
};

/** 31. matching-info — 2 câu hỏi dropdown nối với 3 option. */
export const matchingInfo: MatchingInfoQuestion = {
  id: 'qe-matching-info',
  type: 'matching-info',
  title: 'Chọn thông tin phù hợp cho mỗi câu',
  answerType: 'text',
  textType: 'short',
  options: [
    { key: 'm1', value: 'Mary' },
    { key: 'm2', value: 'Tom' },
    { key: 'm3', value: 'Lisa' },
  ],
  questions: [
    { key: 's1', value: 'Who likes swimming?' },
    { key: 's2', value: 'Who plays the guitar?' },
  ],
  correctPairs: { s1: 'm2', s2: 'm1' },
};

/** 32. mini-mental-modal — 2 nhóm phân loại (intro + test per question). */
export const miniMentalModal: MiniMentalModalQuestion = {
  id: 'qe-mini-mental',
  type: 'mini-mental-modal',
  title: 'Phân loại đáp án',
  questions: [
    {
      id: 'cat1',
      categoryName: 'Trái cây',
      image: { path: TINY_SVG, name: 'fruits' },
      correctAnswers: [
        { key: 'c1', value: 'apple' },
        { key: 'c2', value: 'banana' },
      ],
      confusionAnswers: [
        { key: 'x1', value: 'carrot' },
        { key: 'x2', value: 'potato' },
      ],
    },
    {
      id: 'cat2',
      categoryName: 'Rau củ',
      image: { path: TINY_SVG, name: 'vegetables' },
      correctAnswers: [
        { key: 'x1', value: 'carrot' },
        { key: 'x2', value: 'potato' },
      ],
      confusionAnswers: [
        { key: 'c1', value: 'apple' },
        { key: 'c2', value: 'banana' },
      ],
    },
  ],
};

/** 33. multiple-choice — TEXT SHORT single (4 option). */
export const multipleChoice: MultipleChoiceQuestion = {
  id: 'qe-mc',
  type: 'multiple-choice',
  title: 'Chọn đáp án đúng',
  answerType: 'text',
  textType: 'short',
  choiceType: 'single',
  options: [
    { key: 'o1', value: 'because' },
    { key: 'o2', value: 'although' },
    { key: 'o3', value: 'however' },
    { key: 'o4', value: 'therefore' },
  ],
  correctAnswers: ['o2'],
};

/** 33b. multiple-choice — MULTIPLE toggle. */
export const multipleChoiceMultiple: MultipleChoiceQuestion = {
  ...multipleChoice,
  choiceType: 'multiple',
};

/** 34. note-completion-by-paragraph — 1 đoạn 2 blank (PARAGRAPH). */
export const noteCompletionByParagraph: NoteCompletionByParagraphQuestion = {
  id: 'qe-ncp',
  type: 'note-completion-by-paragraph',
  title: 'Note ý chính 1 đoạn',
  audio: { url: 'https://cdn.example.com/audio/note-paragraph.mp3' },
  formType: 'paragraph',
  contents: [
    {
      id: 'para1',
      words: [
        { key: 't1', value: 'Bees', type: 'TEXT' },
        { key: 't2', value: 'make', type: 'TEXT' },
        { key: 'b1', value: 'honey', type: 'BLANK' },
        { key: 't3', value: 'from', type: 'TEXT' },
        { key: 't4', value: 'flowers', type: 'TEXT' },
        { key: 'p1', value: '.', type: 'PUNCTUATION' },
      ],
    },
  ],
};

/** 34b. note-completion-by-paragraph — formType SENTENCES (2 dòng đánh số). */
export const noteCompletionByParagraphSentences: NoteCompletionByParagraphQuestion = {
  ...noteCompletionByParagraph,
  formType: 'sentences',
  contents: [
    {
      id: 'sent1',
      words: [
        { key: 'b1', value: 'honey', type: 'BLANK' },
        { key: 't1', value: 'is', type: 'TEXT' },
        { key: 't2', value: 'sweet', type: 'TEXT' },
        { key: 'p1', value: '.', type: 'PUNCTUATION' },
      ],
    },
    {
      id: 'sent2',
      words: [
        { key: 't3', value: 'Bees', type: 'TEXT' },
        { key: 't4', value: 'live', type: 'TEXT' },
        { key: 'b2', value: 'together', type: 'BLANK' },
        { key: 'p2', value: '.', type: 'PUNCTUATION' },
      ],
    },
  ],
};

/** 35. note-completion-by-sentence — 1 câu 2 blank. */
export const noteCompletionBySentence: NoteCompletionBySentenceQuestion = {
  id: 'qe-ncs',
  type: 'note-completion-by-sentence',
  title: 'Nghe và hoàn thành câu',
  audio: { url: 'https://cdn.example.com/audio/note-sentence.mp3' },
  words: [
    { key: 't1', value: 'The', type: 'TEXT' },
    { key: 'b1', value: 'library', type: 'BLANK' },
    { key: 't2', value: 'opens', type: 'TEXT' },
    { key: 't3', value: 'at', type: 'TEXT' },
    { key: 'b2', value: 'eight', type: 'BLANK' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
};

/** 36. note-completion-full-question — 2 đoạn có title (mỗi đoạn 1 blank). */
export const noteCompletionFullQuestion: NoteCompletionFullQuestionQuestion = {
  id: 'qe-ncf',
  type: 'note-completion-full-question',
  title: 'Note ý chính nhiều đoạn',
  audio: { url: 'https://cdn.example.com/audio/note-full.mp3' },
  questions: [
    {
      id: 'part1',
      title: 'B Laughing club',
      formType: 'paragraph',
      contents: [
        {
          id: 'part1-content',
          words: [
            { key: 't1', value: 'They', type: 'TEXT' },
            { key: 'b1', value: 'laugh', type: 'BLANK' },
            { key: 't2', value: 'together', type: 'TEXT' },
            { key: 'p1', value: '.', type: 'PUNCTUATION' },
          ],
        },
      ],
    },
    {
      id: 'part2',
      title: 'B Yoga class',
      formType: 'paragraph',
      contents: [
        {
          id: 'part2-content',
          words: [
            { key: 't3', value: 'Members', type: 'TEXT' },
            { key: 'b2', value: 'relax', type: 'BLANK' },
            { key: 't4', value: 'deeply', type: 'TEXT' },
            { key: 'p2', value: '.', type: 'PUNCTUATION' },
          ],
        },
      ],
    },
  ],
};

// ── batch 4 (19 types cuối — completion family + predicting + simplify + vocab)

/** 37. predicting-answers-by-sentence — script + 3 option SINGLE SHORT. */
export const predictingAnswersBySentence: PredictingAnswersBySentenceQuestion = {
  id: 'qe-pas',
  type: 'predicting-answers-by-sentence',
  title: 'Dự đoán đáp án',
  script: 'I think he ___ the bus to school.',
  textType: 'short',
  choiceType: 'single',
  options: [
    { key: 'o1', value: 'takes' },
    { key: 'o2', value: 'take' },
    { key: 'o3', value: 'taking' },
  ],
  correctAnswers: ['o1'],
};

/** 38. predicting-answers-full-question — ảnh + 2 câu dropdown + gợi ý. */
export const predictingAnswersFullQuestion: PredictingAnswersFullQuestionQuestion = {
  id: 'qe-paf',
  type: 'predicting-answers-full-question',
  title: 'Chọn đáp án cho từng câu',
  image: { path: TINY_SVG, name: 'map' },
  questionKeys: [{ key: 'q1' }, { key: 'q2' }],
  options: [
    { key: 'a1', value: 'library' },
    { key: 'a2', value: 'gym' },
    { key: 'a3', value: 'canteen' },
  ],
  correctPairs: { q1: 'a1', q2: 'a2' },
  showSuggestion: true,
};

/** 39. sentence-building — bubble câu mẫu + bank 4 từ (1 nhiễu). */
export const sentenceBuilding: SentenceBuildingQuestion = {
  id: 'qe-sb',
  type: 'sentence-building',
  title: 'Xếp câu',
  sentence: 'She reads a book every night.',
  avatar: { path: TINY_SVG, name: 'dol' },
  inputMode: 'arrangement',
  options: [
    { key: 'w1', value: 'She' },
    { key: 'w2', value: 'reads' },
    { key: 'w3', value: 'a' },
    { key: 'w4', value: 'book' },
    { key: 'w5', value: 'night' }, // từ nhiễu
  ],
};

/** 39b. sentence-building — mode WRITING. */
export const sentenceBuildingWriting: SentenceBuildingQuestion = {
  ...sentenceBuilding,
  inputMode: 'writing',
};

/** 40. simplify-sentence — câu 5 từ + 1 dấu (chọn từ rút gọn). */
export const simplifySentence: SimplifySentenceQuestion = {
  id: 'qe-ss',
  type: 'simplify-sentence',
  title: 'Rút gọn câu',
  sentence: 'Because it was raining heavily, we stayed at home.',
  words: [
    { key: 'w1', value: 'Because', type: 'TEXT' },
    { key: 'w2', value: 'raining', type: 'TEXT' },
    { key: 'w3', value: 'heavily', type: 'TEXT' },
    { key: 'w4', value: 'stayed', type: 'TEXT' },
    { key: 'p1', value: ',', type: 'PUNCTUATION' },
    { key: 'w5', value: 'home', type: 'TEXT' },
  ],
  correctAnswers: ['w2', 'w4', 'w5'],
};

/** 41. simplify-sentence-main-idea — điền từ chính (như main-idea không audio). */
export const simplifySentenceMainIdea: SimplifySentenceMainIdeaQuestion = {
  id: 'qe-ssmi',
  type: 'simplify-sentence-main-idea',
  title: 'Điền ý chính',
  words: [
    { key: 'b1', value: 'make', type: 'BLANK' },
    { key: 'w2', value: 'honey', type: 'BLANK' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'b1', value: 'make' },
    { key: 'w2', value: 'honey' },
    { key: 'w3', value: 'wax' }, // nhiễu
  ],
};

/** 42. single-answer-gap-fill — ảnh + 1 ô nhập. */
export const singleAnswerGapFill: SingleAnswerGapFillQuestion = {
  id: 'qe-sagf',
  type: 'single-answer-gap-fill',
  title: 'Trả lời ngắn',
  image: { path: TINY_SVG, name: 'classroom' },
  correctAnswers: ['whiteboard'],
};

/** 43. vocab-categorize — 2 nhóm × 3 option (1 có ảnh). */
export const vocabCategorize: VocabCategorizeQuestion = {
  id: 'qe-vcat',
  type: 'vocab-categorize',
  title: 'Phân loại từ vựng',
  categories: [
    { key: 'cat1', name: 'Fruits' },
    { key: 'cat2', name: 'Vegetables' },
  ],
  options: [
    { key: 'o1', value: 'apple', image: { path: TINY_SVG, name: 'apple' } },
    { key: 'o2', value: 'banana' },
    { key: 'o3', value: 'carrot' },
    { key: 'o4', value: 'potato' },
  ],
  correctPairs: { cat1: ['o1', 'o2'], cat2: ['o3', 'o4'] },
};

/** 44. vocab-matching-image — 2 ảnh nối 2 thuật ngữ. */
export const vocabMatchingImage: VocabMatchingImageQuestion = {
  id: 'qe-vmi',
  type: 'vocab-matching-image',
  title: 'Nối ảnh với từ',
  options: [
    { key: 'op1', image: { path: TINY_SVG, name: 'sun' } },
    { key: 'op2', image: { path: TINY_SVG, name: 'moon' } },
  ],
  matches: [
    { key: 'm1', value: 'sun' },
    { key: 'm2', value: 'moon' },
  ],
  correctPairs: { op1: 'm1', op2: 'm2' },
};

/** 45. vocab-spot — ảnh 320×200 + 2 spot + 1 area. */
export const vocabSpot: VocabSpotQuestion = {
  id: 'qe-vspot',
  type: 'vocab-spot',
  title: 'Chọn đúng vị trí',
  image: { path: TINY_SVG, name: 'room' },
  spotType: 'spot',
  containerWidth: 320,
  containerHeight: 200,
  spots: [
    { key: 's1', x: 80, y: 100 },
    { key: 's2', x: 200, y: 60 },
  ],
  correctAnswers: ['s1'],
};

/** 46. vocab-word-completion — ảnh + letter mode. */
export const vocabWordCompletion: VocabWordCompletionQuestion = {
  id: 'qe-vwc',
  type: 'vocab-word-completion',
  title: 'Hoàn thành từ',
  image: { path: TINY_SVG, name: 'cat' },
  answerType: 'letter',
  vocabTerm: { key: 'term1', word: 'cat' },
  scrambleWords: [
    { key: 'l1', value: 'c', type: 'TEXT' },
    { key: 'b1', value: 'a', type: 'BLANK' },
    { key: 'b2', value: 't', type: 'BLANK' },
  ],
};

/** 46b. vocab-word-completion — text-area mode. */
export const vocabWordCompletionTextArea: VocabWordCompletionQuestion = {
  ...vocabWordCompletion,
  answerType: 'text-area',
};

/** 47. vocab-word-multiple-choice — ảnh + 2 option. */
export const vocabWordMultipleChoice: VocabWordMultipleChoiceQuestion = {
  id: 'qe-vwmc',
  type: 'vocab-word-multiple-choice',
  title: 'Chọn từ đúng',
  image: { path: TINY_SVG, name: 'dog' },
  options: [
    { key: 'o1', value: 'dog' },
    { key: 'o2', value: 'cat' },
  ],
  correctAnswers: ['o1'],
};

/** 48. vocab-word-multiple-choice-audio — option audio (mock). */
export const vocabWordMultipleChoiceAudio: VocabWordMultipleChoiceAudioQuestion = {
  id: 'qe-vwmca',
  type: 'vocab-word-multiple-choice-audio',
  title: 'Nghe và chọn',
  image: { path: TINY_SVG, name: 'bird' },
  inputType: 'audio',
  options: [
    { key: 'o1', value: 'bird', audio: { url: 'https://cdn.example.com/audio/bird.mp3' } },
    { key: 'o2', value: 'fish', pronounce: '/fɪʃ/' },
  ],
  correctAnswers: ['o1'],
};

/** 49. completion-conversation-multiple-choice — DOL hỏi + USER chọn. */
export const completionConversationMultipleChoice: CompletionConversationMultipleChoiceQuestion = {
  id: 'qe-ccmc',
  type: 'completion-conversation-multiple-choice',
  title: 'Hoàn thành hội thoại',
  speakers: [
    { key: 'dol', type: 'DOL', name: 'DOL', avatar: { path: TINY_SVG, name: 'dol' } },
    { key: 'me', type: 'USER', name: 'Me' },
  ],
  sentences: [
    {
      id: 's1',
      script: 'What do you do in the morning?',
      speakerType: 'DOL',
      words: [
        { key: 'w1', value: 'What', type: 'TEXT' },
        { key: 'w2', value: 'do', type: 'TEXT' },
        { key: 'w3', value: 'you', type: 'TEXT' },
        { key: 'w4', value: 'do', type: 'TEXT' },
        { key: 'p1', value: '?', type: 'PUNCTUATION' },
      ],
    },
    { id: 's2', script: '', speakerType: 'USER' },
  ],
  options: [
    { key: 'o1', value: 'I go to school' },
    { key: 'o2', value: 'I sleep' },
  ],
  correctAnswers: ['o1'],
};

/** 50. completion-sentence-gap-fill — bubble câu mẫu + form điền. */
export const completionSentenceGapFill: CompletionSentenceGapFillQuestion = {
  id: 'qe-csgf',
  type: 'completion-sentence-gap-fill',
  title: 'Điền vào câu',
  avatar: { path: TINY_SVG, name: 'dol' },
  words: [
    { key: 'w1', value: 'Look', type: 'TEXT' },
    { key: 'w2', value: 'at', type: 'TEXT' },
    { key: 'w3', value: 'the', type: 'TEXT' },
    { key: 'w4', value: 'board', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  script: [
    { key: 't1', value: 'Look', type: 'TEXT' },
    { key: 'b1', value: 'at', type: 'BLANK' },
    { key: 't2', value: 'the', type: 'TEXT' },
    { key: 'b2', value: 'board', type: 'BLANK' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
};

/** 51. completion-sentence-multiple-choice — bubble blank + 2 option. */
export const completionSentenceMultipleChoice: CompletionSentenceMultipleChoiceQuestion = {
  id: 'qe-csmc',
  type: 'completion-sentence-multiple-choice',
  title: 'Chọn từ thay blank',
  avatar: { path: TINY_SVG, name: 'dol' },
  words: [
    { key: 'w1', value: 'I', type: 'TEXT' },
    { key: 'b1', value: 'play', type: 'BLANK' },
    { key: 'w2', value: 'football', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'o1', value: 'play' },
    { key: 'o2', value: 'plays' },
  ],
  correctAnswers: ['o1'],
};

/** 52. completion-with-given-letters — prefix "li" + ô điền hint b. */
export const completionWithGivenLetters: CompletionWithGivenLettersQuestion = {
  id: 'qe-cwgl',
  type: 'completion-with-given-letters',
  title: 'Điền chữ cái còn thiếu',
  words: [
    { key: 't1', value: 'I', type: 'TEXT' },
    { key: 'b1', value: 'like', type: 'BLANK' },
    { key: 't2', value: 'milk', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  correctAnswers: [
    { blankKey: 'b1', originalAnswer: 'like', displayedChars: 2, hint: 'k' },
  ],
};

/** 53. completion-with-hint — blank dropdown + hint pills. */
export const completionWithHint: CompletionWithHintQuestion = {
  id: 'qe-cwh',
  type: 'completion-with-hint',
  title: 'Chọn đáp án điền vào chỗ trống',
  words: [
    { key: 't1', value: 'She', type: 'TEXT' },
    { key: 'b1', value: 'goes', type: 'BLANK' },
    { key: 't2', value: 'to', type: 'TEXT' },
    { key: 't3', value: 'school', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  options: [
    { key: 'o1', value: 'goes' },
    { key: 'o2', value: 'go' },
  ],
  answerHint: { enabled: true, content: ['Ngôi thứ 3 số ít thêm -es'] },
  correctPairs: { b1: 'o1' },
};

/** 54. completion-without-hint — blank điền tay + hint pills. */
export const completionWithoutHint: CompletionWithoutHintQuestion = {
  id: 'qe-cwoh',
  type: 'completion-without-hint',
  title: 'Điền từ còn thiếu',
  attached: { audio: { url: 'https://cdn.example.com/audio/cwoh.mp3' } },
  words: [
    { key: 't1', value: 'We', type: 'TEXT' },
    { key: 'b1', value: 'study', type: 'BLANK' },
    { key: 't2', value: 'English', type: 'TEXT' },
    { key: 'p1', value: '.', type: 'PUNCTUATION' },
  ],
  answerHint: { enabled: true, content: ['học'] },
};

/** 55. connection-reading — 2 câu × 3 từ, 1 nhóm đúng. */
export const connectionReading: ConnectionReadingQuestion = {
  id: 'qe-cr',
  type: 'connection-reading',
  title: 'Nối câu',
  sentences: [
    [
      { key: 'c1w1', value: 'The' },
      { key: 'c1w2', value: 'sun' },
      { key: 'c1w3', value: 'rises' },
    ],
    [
      { key: 'c2w1', value: 'Birds' },
      { key: 'c2w2', value: 'sing' },
      { key: 'c2w3', value: 'loudly' },
    ],
  ],
  correctGroups: [
    { key: 'g1', items: ['c1w1', 'c1w2', 'c1w3'] },
    { key: 'g2', items: ['c2w1', 'c2w2', 'c2w3'] },
  ],
};

/** Toàn bộ 36 fixture theo renderer id — host dispatch test dùng. */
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
  // batch 2 (audio-family)
  ['vocab-listening-and-gap-fill', vocabListeningAndGapFill],
  ['vocab-listening-completion', vocabListeningCompletion],
  ['vocab-listening-multiple-choice', vocabListeningMultipleChoice],
  ['vocab-illustrated-listening-text-area', vocabIllustratedListeningTextArea],
  ['vocab-illustrated-listening-word-multiple-choice', vocabIllustratedListeningWordMultipleChoice],
  ['vocab-illustrated-listening-word-scramble', vocabIllustratedListeningWordScramble],
  ['conversation', conversation],
  ['repeating-simple', repeatingSimple],
  ['speaking-mini-mock-cue-card', speakingMiniMockCueCard],
  ['speaking-mini-mock-image', speakingMiniMockImage],
  ['dictation-connection-and-relationship', dictationConnectionAndRelationship],
  ['dictation-sentence-main-idea', dictationSentenceMainIdea],
  // batch 3
  ['dictation-sentence-multiple-choice', dictationSentenceMultipleChoice],
  ['dictation-word-multiple-choice', dictationWordMultipleChoice],
  ['dictation-gap-fill-multiple-choice', dictationGapFillMultipleChoice],
  ['dictation-gap-fill-selection', dictationGapFillSelection],
  ['dictation-with-text-area', dictationWithTextArea],
  ['listening-test', listeningTest],
  ['matching-info', matchingInfo],
  ['mini-mental-modal', miniMentalModal],
  ['multiple-choice', multipleChoice],
  ['note-completion-by-paragraph', noteCompletionByParagraph],
  ['note-completion-by-sentence', noteCompletionBySentence],
  ['note-completion-full-question', noteCompletionFullQuestion],
  // batch 4
  ['predicting-answers-by-sentence', predictingAnswersBySentence],
  ['predicting-answers-full-question', predictingAnswersFullQuestion],
  ['sentence-building', sentenceBuilding],
  ['simplify-sentence', simplifySentence],
  ['simplify-sentence-main-idea', simplifySentenceMainIdea],
  ['single-answer-gap-fill', singleAnswerGapFill],
  ['vocab-categorize', vocabCategorize],
  ['vocab-matching-image', vocabMatchingImage],
  ['vocab-spot', vocabSpot],
  ['vocab-word-completion', vocabWordCompletion],
  ['vocab-word-multiple-choice', vocabWordMultipleChoice],
  ['vocab-word-multiple-choice-audio', vocabWordMultipleChoiceAudio],
  ['completion-conversation-multiple-choice', completionConversationMultipleChoice],
  ['completion-sentence-gap-fill', completionSentenceGapFill],
  ['completion-sentence-multiple-choice', completionSentenceMultipleChoice],
  ['completion-with-given-letters', completionWithGivenLetters],
  ['completion-with-hint', completionWithHint],
  ['completion-without-hint', completionWithoutHint],
  ['connection-reading', connectionReading],
];
