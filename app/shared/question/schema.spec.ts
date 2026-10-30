import { describe, it, expect } from 'vitest';
import {
  SEMANTIC_IDS,
  SEMANTICS,
  SEMANTIC_LIST,
  QuestionUnionSchema,
  getSemantic,
  parseQuestion,
  isQuestionValid,
} from './src/schema/semantics';

// @wakii/question schema v1 — 10 answer-semantics (master plan §21.1, S3a-T1).
// Mỗi semantic phải parse được payload hợp lệ VÀ từ chối payload sai shape.
describe('schema — 10 answer-semantics', () => {
  it('registry đủ đúng 10 semantics, mỗi def có rendererId + scorerKind', () => {
    expect(SEMANTIC_IDS).toHaveLength(10);
    expect(SEMANTIC_LIST).toHaveLength(10);
    for (const id of SEMANTIC_IDS) {
      const def = SEMANTICS[id];
      expect(def.rendererId, id).toBeTruthy();
      expect(def.scorerKind, id).toBeTruthy();
      expect(def.passportId, id).toMatch(/^S\d+$/);
    }
  });

  it('getSemantic với id lạ → throw loud (khác legacy silent default)', () => {
    expect(() => getSemantic('free-text' as never)).toThrow();
  });
});

describe('S1 single-choice', () => {
  const base = {
    uuid: 'q1',
    type: 'SINGLE_ANSWER',
    options: [
      { key: 'A', content: 'Hà Nội' },
      { key: 'B', content: 'Huế' },
    ],
    correctOptions: ['A'],
  };

  it('parse hợp lệ; userAnswers/marked/markedForReview có default', () => {
    const q = QuestionUnionSchema.parse({ ...base, semantic: 'single-choice' });
    expect((q as { userAnswers: unknown[] }).userAnswers).toEqual([]);
    if ('marked' in q) {
      expect(q.marked).toEqual([]);
      expect(q.markedForReview).toBe(false);
    }
  });

  it('từ chối: 2 userAnswers / 2 correctOptions / key lạ', () => {
    expect(
      isQuestionValid({ ...base, semantic: 'single-choice', userAnswers: ['A', 'B'] }),
    ).toBe(false);
    expect(
      isQuestionValid({ ...base, semantic: 'single-choice', correctOptions: ['A', 'B'] }),
    ).toBe(false);
    expect(isQuestionValid({ ...base, semantic: 'single-choice', userAnswers: ['Z'] })).toBe(false);
  });

  it('từ chối: option keys trùng nhau', () => {
    expect(
      isQuestionValid({
        ...base,
        semantic: 'single-choice',
        options: [
          { key: 'A', content: 'x' },
          { key: 'A', content: 'y' },
        ],
      }),
    ).toBe(false);
  });
});

describe('S2 multi-choice', () => {
  const base = {
    uuid: 'q2',
    type: 'MULTIPLE_ANSWER',
    semantic: 'multi-choice',
    options: [
      { key: 'A', content: '1' },
      { key: 'B', content: '2' },
      { key: 'C', content: '3' },
    ],
    correctOptions: ['A', 'B'],
    maxSelectedOptions: 2,
  };

  it('parse hợp lệ với N keys ≤ maxSelectedOptions', () => {
    const q = parseQuestion({ ...base, userAnswers: ['A', 'B'] });
    expect(q.semantic).toBe('multi-choice');
  });

  it('từ chối: vượt maxSelectedOptions', () => {
    expect(isQuestionValid({ ...base, userAnswers: ['A', 'B', 'C'] })).toBe(false);
  });
});

describe('S3 three-way', () => {
  const base = {
    uuid: 'q3',
    type: 'TFN_ANSWER',
    semantic: 'three-way',
    preset: 'true-false-not-given',
    statements: [{ id: 's1', text: 'Câu 1 đúng' }],
  };

  it('parse hợp lệ với tri-state value', () => {
    const q = parseQuestion({ ...base, userAnswers: [{ statementId: 's1', value: 'true' }] });
    expect((q as { userAnswers: unknown[] }).userAnswers).toHaveLength(1);
  });

  it('từ chối: value ngoài tri-state', () => {
    expect(
      isQuestionValid({ ...base, userAnswers: [{ statementId: 's1', value: 'maybe' }] }),
    ).toBe(false);
  });

  it('từ chối: statementId không tồn tại', () => {
    expect(
      isQuestionValid({ ...base, userAnswers: [{ statementId: 'sX', value: 'false' }] }),
    ).toBe(false);
  });
});

describe('S4 select-per-statement (matching family)', () => {
  const base = {
    uuid: 'q4',
    type: 'MATCHING_HEADING',
    semantic: 'select-per-statement',
    statements: [
      { id: 's1', text: 'Đoạn 1' },
      { id: 's2', text: 'Đoạn 2' },
    ],
    options: [
      { key: 'H1', content: 'Heading 1' },
      { key: 'H2', content: 'Heading 2' },
    ],
  };

  it('parse hợp lệ: mỗi statement 1 option', () => {
    const q = parseQuestion({
      ...base,
      userAnswers: [
        { statementId: 's1', optionKey: 'H1' },
        { statementId: 's2', optionKey: 'H2' },
      ],
    });
    expect((q as { userAnswers: unknown[] }).userAnswers).toHaveLength(2);
  });

  it('từ chối: optionKey lạ', () => {
    expect(
      isQuestionValid({ ...base, userAnswers: [{ statementId: 's1', optionKey: 'H9' }] }),
    ).toBe(false);
  });
});

describe('S5 text-blank', () => {
  const base = {
    uuid: 'q5',
    type: 'SENTENCE_COMPLETE',
    semantic: 'text-blank',
    editorValue: { type: 'doc', children: [] },
    blanks: [
      { id: 'b1', no: 1, correctAnswer: 'is' },
      { id: 'b2', no: 2, correctAnswer: 'are' },
    ],
  };

  it('parse hợp lệ: userAnswers theo blankId', () => {
    const q = parseQuestion({ ...base, userAnswers: [{ blankId: 'b1', userAnswer: 'is' }] });
    expect((q as { userAnswers: Array<unknown> }).userAnswers[0]).toEqual({ blankId: 'b1', userAnswer: 'is' });
  });

  it('từ chối: blank no trùng', () => {
    expect(
      isQuestionValid({
        ...base,
        blanks: [
          { id: 'b1', no: 1, correctAnswer: 'is' },
          { id: 'b2', no: 1, correctAnswer: 'are' },
        ],
      }),
    ).toBe(false);
  });

  it('từ chối: userAnswer trỏ blankId lạ', () => {
    expect(isQuestionValid({ ...base, userAnswers: [{ blankId: 'b9', userAnswer: 'x' }] })).toBe(
      false,
    );
  });
});

describe('S6 select-into-blank', () => {
  const base = {
    uuid: 'q6',
    type: 'NOTE_COMPLETION_WITH_HINT',
    semantic: 'select-into-blank',
    blanks: [{ id: 'b1', no: 1 }],
    options: [
      { key: 'w1', content: 'bank' },
      { key: 'w2', content: 'river' },
    ],
  };

  it('parse hợp lệ', () => {
    expect(isQuestionValid({ ...base, userAnswers: [{ blankId: 'b1', optionKey: 'w1' }] })).toBe(
      true,
    );
  });

  it('từ chối: optionKey lạ', () => {
    expect(isQuestionValid({ ...base, userAnswers: [{ blankId: 'b1', optionKey: 'w9' }] })).toBe(
      false,
    );
  });
});

describe('S7 drag-pair', () => {
  const base = {
    uuid: 'q7',
    type: 'DRAG_IN',
    semantic: 'drag-pair',
    imageRef: 'img/diagram.png',
    spots: [{ id: 'sp1', x: 10, y: 20 }],
    options: [{ key: 'A', content: 'Nhãn 1' }],
  };

  it('parse hợp lệ: spot × option', () => {
    expect(isQuestionValid({ ...base, userAnswers: [{ spotId: 'sp1', optionKey: 'A' }] })).toBe(
      true,
    );
  });

  it('từ chối: spot thiếu toạ độ', () => {
    expect(isQuestionValid({ ...base, spots: [{ id: 'sp1' }] })).toBe(false);
  });

  it('từ chối: userAnswer trỏ spot lạ', () => {
    expect(isQuestionValid({ ...base, userAnswers: [{ spotId: 'sp9', optionKey: 'A' }] })).toBe(
      false,
    );
  });
});

describe('S8 ordered-list', () => {
  const base = {
    uuid: 'q8',
    type: 'ARRANGEMENT_ORGANISE_THE_PHRASES',
    semantic: 'ordered-list',
    items: [
      { key: 'k1', content: 'I' },
      { key: 'k2', content: 'like' },
      { key: 'k3', content: 'tea' },
    ],
    correctSequence: ['k1', 'k2', 'k3'],
  };

  it('parse hợp lệ: sequence là hoán vị của item keys', () => {
    expect(isQuestionValid({ ...base, userSequence: ['k2', 'k1', 'k3'] })).toBe(true);
  });

  it('từ chối: sequence có key trùng', () => {
    expect(isQuestionValid({ ...base, userSequence: ['k1', 'k1'] })).toBe(false);
  });

  it('từ chối: sequence chứa key lạ', () => {
    expect(isQuestionValid({ ...base, userSequence: ['k1', 'k9'] })).toBe(false);
  });

  it('kendall partial scoring là config hợp lệ', () => {
    expect(isQuestionValid({ ...base, partialScoring: 'kendall', userSequence: [] })).toBe(true);
  });
});

describe('S9 record-audio', () => {
  const base = {
    uuid: 'q9',
    type: 'REPEATING',
    semantic: 'record-audio',
  };

  it('parse hợp lệ với duration limits + threshold', () => {
    expect(isQuestionValid({ ...base, minDurationSec: 5, maxDurationSec: 30, passThresholdPercent: 70 })).toBe(true);
  });

  it('từ chối: min > max duration', () => {
    expect(isQuestionValid({ ...base, minDurationSec: 30, maxDurationSec: 5 })).toBe(false);
  });

  it('từ chối: min duration âm', () => {
    expect(isQuestionValid({ ...base, minDurationSec: -1 })).toBe(false);
  });
});

describe('S10 categorize', () => {
  const base = {
    uuid: 'q10',
    type: 'VOCAB_CATEGORIZE',
    semantic: 'categorize',
    categories: [
      { id: 'c1', name: 'Fruit' },
      { id: 'c2', name: 'Animal' },
    ],
    items: [
      { id: 'i1', content: 'apple' },
      { id: 'i2', content: 'dog' },
    ],
  };

  it('parse hợp lệ: item → category', () => {
    expect(
      isQuestionValid({ ...base, userAssignments: [{ itemId: 'i1', categoryId: 'c1' }] }),
    ).toBe(true);
  });

  it('từ chối: categoryId lạ', () => {
    expect(
      isQuestionValid({ ...base, userAssignments: [{ itemId: 'i1', categoryId: 'c9' }] }),
    ).toBe(false);
  });
});

describe('QuestionUnion — entry point duy nhất', () => {
  it('từ chối semantic lạ', () => {
    expect(
      isQuestionValid({
        uuid: 'q',
        type: 'X',
        semantic: 'fill-in-the-blank',
      }),
    ).toBe(false);
  });

  it('từ chối thiếu uuid', () => {
    expect(isQuestionValid({ type: 'SINGLE_ANSWER', semantic: 'single-choice' })).toBe(false);
  });

  it('parseQuestion throw ZodError với payload sai', () => {
    expect(() => parseQuestion({ semantic: 'nope' })).toThrow();
  });
});
