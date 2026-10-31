// Fixtures dùng chung cho renderers.spec.tsx + parity harness (S3a-T2 Step 4).
// MỌI fixture đều SẠCH SCHEMA — parseQuestion() ngay khi định nghĩa: fixture
// sai shape = file này nổ lúc import, không đợi tới test.
import { parseQuestion, type AnyQuestion } from './src/schema/semantics';

const base = { uuid: 'q1', marked: [] as string[], markedForReview: false };

const OPTS = (keys: string[]) => keys.map((k) => ({ key: k, content: `Lựa chọn ${k.toUpperCase()}` }));

/** data-URI SVG nhỏ — fixture drag-pair/diagram không cần asset ngoài. */
export const TINY_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160"><rect width="320" height="160" fill="#dbeafe"/><circle cx="80" cy="80" r="30" fill="#93c5fd"/></svg>',
  );

export const singleChoice = parseQuestion({
  ...base,
  type: 'SINGLE_ANSWER',
  semantic: 'single-choice',
  options: OPTS(['a', 'b', 'c']),
  correctOptions: ['b'],
  userAnswers: [],
});

export const multiChoice = parseQuestion({
  ...base,
  type: 'MULTIPLE_ANSWER',
  semantic: 'multi-choice',
  options: OPTS(['a', 'b', 'c']),
  correctOptions: ['a', 'c'],
  userAnswers: [],
  maxSelectedOptions: 2,
});

export const threeWay = parseQuestion({
  ...base,
  type: 'TFN_ANSWER',
  semantic: 'three-way',
  preset: 'true-false-not-given',
  statements: [
    { id: 's1', text: 'The earth is flat.' },
    { id: 's2', text: 'Bats are mammals.' },
  ],
  correctAnswers: [
    { statementId: 's1', value: 'false' },
    { statementId: 's2', value: 'true' },
  ],
  userAnswers: [],
});

export const matching = parseQuestion({
  ...base,
  type: 'MATCHING_HEADING',
  semantic: 'select-per-statement',
  statements: [
    { id: 'p1', text: 'Talks about the origin of tea.' },
    { id: 'p2', text: 'Describes a failed experiment.' },
  ],
  options: [
    { key: 'h1', content: 'The beginnings of a drink' },
    { key: 'h2', content: 'A mistake that worked' },
  ],
  correctAnswers: [
    { statementId: 'p1', optionKey: 'h1' },
    { statementId: 'p2', optionKey: 'h2' },
  ],
  userAnswers: [],
  allowReuse: false,
});

const blankAst = [
  {
    type: 'paragraph',
    children: [
      { text: 'The largest ocean is the ' },
      { type: 'blank-v2', id: 'bl1', children: [{ text: '' }] },
      { text: ' and it covers roughly a third of the planet.' },
    ],
  },
];

export const textBlank = parseQuestion({
  ...base,
  type: 'SENTENCE_COMPLETE',
  semantic: 'text-blank',
  editorValue: blankAst,
  blanks: [
    { id: 'bl1', no: 1, correctAnswer: 'Pacific Ocean' },
    { id: 'bl2', no: 2, correctAnswer: 'Mariana Trench' },
  ],
  userAnswers: [],
});

export const selectIntoBlank = parseQuestion({
  ...base,
  type: 'NOTE_COMPLETION_WITH_HINT',
  semantic: 'select-into-blank',
  // S6 cơ bản = blanks + options (editorValue optional — chỉ flow-chart-drag-drop
  // dùng AST step; không truyền → renderer fallback list-dropdown + bank).
  blanks: [{ id: 'bl1', no: 1 }],
  options: [
    { key: 'o1', content: 'Tokyo' },
    { key: 'o2', content: 'Osaka' },
  ],
  correctAnswers: [{ blankId: 'bl1', optionKey: 'o1' }],
  userAnswers: [],
});

export const dragPair = parseQuestion({
  ...base,
  type: 'DRAG_IN',
  semantic: 'drag-pair',
  imageRef: TINY_SVG,
  spots: [
    { id: 'sp1', x: 25, y: 40 },
    { id: 'sp2', x: 70, y: 60 },
  ],
  options: OPTS(['x1', 'x2']),
  correctAnswers: [
    { spotId: 'sp1', optionKey: 'x1' },
    { spotId: 'sp2', optionKey: 'x2' },
  ],
  userAnswers: [],
});

export const orderedList = parseQuestion({
  ...base,
  type: 'ARRANGEMENT_ORGANISE_THE_PHRASES',
  semantic: 'ordered-list',
  items: [
    { key: 'k1', content: 'Boil water' },
    { key: 'k2', content: 'Add tea leaves' },
    { key: 'k3', content: 'Serve hot' },
  ],
  correctSequence: ['k1', 'k2', 'k3'],
  userSequence: ['k2', 'k1', 'k3'],
  partialScoring: 'exact',
});

export const recordAudio = parseQuestion({
  ...base,
  type: 'REPEATING',
  semantic: 'record-audio',
  promptRef: 'Repeat the sentence you hear.',
  minDurationSec: 2,
  maxDurationSec: 30,
});

export const categorize = parseQuestion({
  ...base,
  type: 'VOCAB_CATEGORIZE',
  semantic: 'categorize',
  categories: [
    { id: 'cat-a', name: 'Fruit' },
    { id: 'cat-b', name: 'Vegetable' },
  ],
  items: [
    { id: 'it1', content: 'Apple' },
    { id: 'it2', content: 'Carrot' },
  ],
  correctAssignments: [
    { itemId: 'it1', categoryId: 'cat-a' },
    { itemId: 'it2', categoryId: 'cat-b' },
  ],
  userAssignments: [],
});

export const tableCompletion = parseQuestion({
  ...base,
  type: 'TABLE_COMPLETION',
  semantic: 'text-blank',
  editorValue: [
    {
      type: 'table',
      header: true,
      rows: [
        [{ children: [{ text: 'Country' }] }, { children: [{ text: 'Population' }] }],
        [{ children: [{ text: 'Japan' }] }, { children: [{ blank: 'tb1' }] }],
      ],
    },
  ],
  blanks: [{ id: 'tb1', no: 1, correctAnswer: '125 million' }],
  userAnswers: [],
});

export const diagramLabel = parseQuestion({
  ...base,
  type: 'DIAGRAM_LABEL_COMPLETION',
  semantic: 'text-blank',
  editorValue: [{ type: 'image', src: TINY_SVG, alt: 'The water cycle' }],
  blanks: [
    { id: 'dg1', no: 1, correctAnswer: 'evaporation', x: 30, y: 20 },
    { id: 'dg2', no: 2, correctAnswer: 'condensation', x: 75, y: 70 },
  ],
  userAnswers: [],
});

// ── 5 variant port doltech modules (student-do-test-questions) ────────────────

export const matchingDragDrop = parseQuestion({
  ...base,
  type: 'MATCHING_DRAG_DROP_V2',
  semantic: 'select-per-statement',
  statements: [
    { id: 'f1', text: 'Where the tea was first discovered.' },
    { id: 'f2', text: 'How tea reached Europe.' },
  ],
  options: [
    { key: 'o1', content: 'Ancient China' },
    { key: 'o2', content: 'Trade routes' },
    { key: 'o3', content: 'Modern Japan' },
  ],
  correctAnswers: [
    { statementId: 'f1', optionKey: 'o1' },
    { statementId: 'f2', optionKey: 'o2' },
  ],
  userAnswers: [],
  allowReuse: true,
});

export const dragOut = parseQuestion({
  ...base,
  type: 'DRAG_OUT',
  semantic: 'select-per-statement',
  statements: [
    { id: 'q1', text: 'The part that stores water.' },
    { id: 'q2', text: 'The part that heats water.' },
  ],
  options: [
    { key: 's1', content: 'tank' },
    { key: 's2', content: 'boiler' },
  ],
  correctAnswers: [
    { statementId: 'q1', optionKey: 's1' },
    { statementId: 'q2', optionKey: 's2' },
  ],
  userAnswers: [],
  allowReuse: true,
});

const flowAst = [
  { type: 'flow-heading', children: [{ text: 'How tea is made' }] },
  {
    type: 'flow-step',
    title: 'Harvest',
    children: [{ children: [{ text: 'Pick the ' }, { type: 'blank-v2', id: 'fc1', children: [{ text: '' }] }, { text: ' leaves.' }] }],
  },
  {
    type: 'flow-step',
    doubleBranchIndex: 1,
    children: [{ children: [{ text: 'Dry in the sun for ' }, { type: 'blank-v2', id: 'fc2', children: [{ text: '' }] }, { text: ' hours.' }] }],
  },
  {
    type: 'flow-step',
    doubleBranchIndex: 1,
    children: [{ children: [{ text: 'Or steam them for ' }, { type: 'blank-v2', id: 'fc3', children: [{ text: '' }] }, { text: ' minutes.' }] }],
  },
  {
    type: 'flow-step',
    children: [{ children: [{ text: 'Pack into ' }, { type: 'blank-v2', id: 'fc4', children: [{ text: '' }] }, { text: ' bags.' }] }],
  },
];

export const flowChart = parseQuestion({
  ...base,
  type: 'FLOWCHART_ANSWER_V2',
  semantic: 'text-blank',
  editorValue: flowAst,
  blanks: [
    { id: 'fc1', no: 1, correctAnswer: 'young' },
    { id: 'fc2', no: 2, correctAnswer: 'six' },
    { id: 'fc3', no: 3, correctAnswer: 'ten' },
    { id: 'fc4', no: 4, correctAnswer: 'paper' },
  ],
  userAnswers: [],
});

export const flowChartDragDrop = parseQuestion({
  ...base,
  type: 'FLOW_CHART_DRAG_DROP_V2',
  semantic: 'select-into-blank',
  editorValue: flowAst,
  blanks: [
    { id: 'fc1', no: 1 },
    { id: 'fc2', no: 2 },
    { id: 'fc3', no: 3 },
    { id: 'fc4', no: 4 },
  ],
  options: [
    { key: 'o1', content: 'young' },
    { key: 'o2', content: 'six' },
    { key: 'o3', content: 'ten' },
    { key: 'o4', content: 'paper' },
  ],
  correctAnswers: [
    { blankId: 'fc1', optionKey: 'o1' },
    { blankId: 'fc2', optionKey: 'o2' },
  ],
  userAnswers: [],
});

export const dragInGapFill = parseQuestion({
  ...base,
  type: 'DRAG_IN_GAP_FILL_V2',
  semantic: 'text-blank',
  editorValue: [{ type: 'image', src: TINY_SVG, alt: 'The water cycle' }],
  blanks: [
    { id: 'gf1', no: 1, correctAnswer: 'evaporation', x: 30, y: 20 },
    { id: 'gf2', no: 2, correctAnswer: 'condensation', x: 70, y: 60 },
  ],
  userAnswers: [],
});

/** Catalog cho parity harness + test coverage — id renderer → fixture. */
export const PARITY_FIXTURES: Record<string, AnyQuestion> = {
  'single-choice': singleChoice,
  'multi-choice': multiChoice,
  'three-way': threeWay,
  'select-per-statement': matching,
  'text-blank': textBlank,
  'select-into-blank': selectIntoBlank,
  'drag-pair': dragPair,
  'ordered-list': orderedList,
  'record-audio': recordAudio,
  categorize,
  'table-completion': tableCompletion,
  'diagram-label': diagramLabel,
  'matching-drag-drop': matchingDragDrop,
  'drag-out': dragOut,
  'flow-chart': flowChart,
  'flow-chart-drag-drop': flowChartDragDrop,
  'drag-in-gap-fill': dragInGapFill,
};
