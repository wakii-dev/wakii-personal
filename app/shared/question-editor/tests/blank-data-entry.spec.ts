// BlankDataEntryPlugin port — token passage ↔ segments ↔ Slate editorValue ↔
// question (S3a-T3 Step 4). Contract khóa: output LUÔN qua
// parseQuestion/isQuestionValid (question schema v1) + round-trip edit không
// mất hint/đáp án.
import { describe, expect, it } from 'vitest';

import { isQuestionValid, parseQuestion } from '../../question/src/schema/semantics';
import {
  buildCompletionWithHintQuestion,
  buildSelectIntoBlankQuestion,
  extractBlankHints,
  parsePassageTokens,
  passageFromQuestion,
  segmentsToEditorValue,
  segmentsToPassage,
} from '../src/editors/blank-data-entry';
import { assignBlankIds } from '../src/editors/blank-data-entry';

describe('token passage', () => {
  it('parse: {{gợi ý}} = blank, \\{{ thoát, paragraph tách dòng trống', () => {
    const paras = parsePassageTokens('A {{gợi ý nhỏ}} B\n\nC \\{{ không phải blank }} D');
    expect(paras).toHaveLength(2);
    expect(paras[0]).toEqual([
      { kind: 'text', text: 'A ' },
      { kind: 'blank', hint: 'gợi ý nhỏ' },
      { kind: 'text', text: ' B' },
    ]);
    expect(paras[1]).toEqual([{ kind: 'text', text: 'C {{ không phải blank }} D' }]);
  });

  it('round-trip text → segments → text (giữ nguyên passage)', () => {
    const passage = 'The capital {{thủ đô}} of France.\n\nSecond {{}} paragraph.';
    expect(segmentsToPassage(parsePassageTokens(passage))).toBe(passage);
  });

  it('token không đóng }} → coi như text thường (không nuốt cả đoạn)', () => {
    const paras = parsePassageTokens('abc {{ def');
    expect(paras[0]).toEqual([{ kind: 'text', text: 'abc {{ def' }]);
  });
});

describe('builders', () => {
  const passage = 'Paris is the {{thủ đô Pháp}} of France and {{thành phố lớn nhất}}.';

  it('buildCompletionWithHintQuestion → text-blank HỢP schema (parseQuestion PASS)', () => {
    const q = buildCompletionWithHintQuestion({
      uuid: 'u1',
      type: 'QuestionTypeEnum.NOTE_COMPLETION',
      passage,
      entries: [
        { correctAnswer: 'capital', hint: 'thủ đô Pháp' },
        { correctAnswer: 'largest city', hint: 'thành phố lớn nhất' },
      ],
    });
    expect(() => parseQuestion(q)).not.toThrow();
    expect(isQuestionValid(q)).toBe(true);
    expect(q.blanks.map((b) => b.no)).toEqual([1, 2]);
    expect(q.blanks[0]).toMatchObject({ id: 'blank-1', correctAnswer: 'capital' });
    // hint nằm trong AST cạnh blank — student renderer render được
    const serialized = JSON.stringify(q.editorValue);
    expect(serialized).toContain('blank-1');
    expect(serialized).toContain('(gợi ý: thủ đô Pháp)');
  });

  it('số blank lệch entries → THROW (không emit question sai)', () => {
    expect(() =>
      buildCompletionWithHintQuestion({
        uuid: 'u1',
        type: 'T',
        passage,
        entries: [{ correctAnswer: 'capital' }],
      }),
    ).toThrow(/2 blank nhưng có 1/);
  });

  it('buildSelectIntoBlankQuestion → select-into-blank HỢP schema', () => {
    const q = buildSelectIntoBlankQuestion({
      uuid: 'u2',
      type: 'QuestionTypeEnum.NOTE_COMPLETION_WITH_HINT',
      passage: 'Fill {{}} with words.',
      options: [
        { key: 'A', content: 'words' },
        { key: 'B', content: 'water' },
      ],
      correct: ['A'],
    });
    expect(isQuestionValid(q)).toBe(true);
    expect(q.correctAnswers).toEqual([{ blankId: 'blank-1', optionKey: 'A' }]);
  });

  it('segmentsToEditorValue + extractBlankHints: hint gối đầu đọc lại được', () => {
    const paras = parsePassageTokens('A {{gợi ý}} B');
    const ast = segmentsToEditorValue(paras, assignBlankIds(1));
    expect(extractBlankHints(ast).get('blank-1')).toBe('gợi ý');
  });

  it('passageFromQuestion round-trip: passage + entries (đáp án + hint) giữ nguyên', () => {
    const q = buildCompletionWithHintQuestion({
      uuid: 'u3',
      type: 'QuestionTypeEnum.NOTE_COMPLETION',
      passage,
      entries: [
        { correctAnswer: 'capital', hint: 'thủ đô Pháp' },
        { correctAnswer: 'largest city', hint: 'thành phố lớn nhất' },
      ],
    });
    const back = passageFromQuestion(q);
    expect(back.passage).toBe(passage);
    expect(back.entries).toEqual([
      { correctAnswer: 'capital', hint: 'thủ đô Pháp' },
      { correctAnswer: 'largest city', hint: 'thành phố lớn nhất' },
    ]);
  });

  it('passageFromQuestion select-into-blank: entry = option key', () => {
    const q = buildSelectIntoBlankQuestion({
      uuid: 'u4',
      type: 'Q',
      passage: 'Fill {{}} with words.',
      options: [
        { key: 'A', content: 'words' },
        { key: 'B', content: 'water' },
      ],
      correct: ['B'],
    });
    expect(passageFromQuestion(q).entries).toEqual([{ correctAnswer: 'B', hint: undefined }]);
  });
});
