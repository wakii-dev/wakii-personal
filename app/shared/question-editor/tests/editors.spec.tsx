// Editors registry + components (S3a-T3 Step 4). Contract khóa:
//   - resolve precedence: legacy:<ENUM> → semantic:variant → semantic (loud-fail);
//   - FLOW_CHART_COMPLEX (legacy stuck V1) → editor V2 riêng;
//   - MỌI editor output qua onChange đều parseQuestion PASS;
//   - CompletionWithHint flow: chèn token → data-entry panel → emit valid.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { isQuestionValid, parseQuestion, type AnyQuestion } from '../../question/src/schema/semantics';
import { buildSelectIntoBlankQuestion } from '../src/editors/blank-data-entry';
import { CompletionWithHintEditor } from '../src/editors/CompletionWithHintEditor';
import { FlowChartComplexEditor } from '../src/editors/FlowChartComplexEditor';
import { MatchingEditor } from '../src/editors/MatchingEditor';
import { editorKeysForQuestion, registeredEditorKeys, resolveEditor, resolveEditorForQuestion } from '../src/editors/registry';
import { registerAllEditors } from '../src/editors/registerAll';
import type { SelectPerStatementQuestion, TextBlankQuestion } from '../../question/src/schema/semantics';

registerAllEditors();

const MATCHING_DRAFT = parseQuestion({
  uuid: 'm1',
  type: 'QuestionTypeEnum.MATCHING_HEADING',
  semantic: 'select-per-statement',
  marked: [],
  markedForReview: false,
  statements: [
    { id: 'st-1', text: 'Paragraph A' },
    { id: 'st-2', text: 'Paragraph B' },
  ],
  options: [
    { key: 'A', content: 'Heading one' },
    { key: 'B', content: 'Heading two' },
  ],
  correctAnswers: [],
  userAnswers: [],
  allowReuse: true,
}) as SelectPerStatementQuestion;

const COMPLETION_DRAFT = parseQuestion({
  uuid: 'c1',
  type: 'QuestionTypeEnum.NOTE_COMPLETION',
  semantic: 'text-blank',
  marked: [],
  markedForReview: false,
  editorValue: [],
  blanks: [],
  userAnswers: [],
}) as TextBlankQuestion;

describe('editor registry', () => {
  it('registerAllEditors idempotent + keys đầy đủ', () => {
    registerAllEditors();
    const keys = registeredEditorKeys();
    expect(keys).toContain('text-blank');
    expect(keys).toContain('select-into-blank');
    expect(keys).toContain('select-per-statement');
    expect(keys).toContain('text-blank:spots');
    expect(keys).toContain('legacy:QuestionTypeEnum.FLOW_CHART_COMPLEX');
    expect(keys.filter((k) => k === 'text-blank')).toHaveLength(1);
  });

  it('thiếu registration → THROW LOUD (khác legacy silent default)', () => {
    expect(() => resolveEditor('semantic-không-tồn-tại')).toThrow(/no editor for/);
  });

  it('precedence: legacy rule FLOW_CHART_COMPLEX thắng semantic:variant + semantic', () => {
    const flowDraft = {
      uuid: 'f1',
      type: 'QuestionTypeEnum.FLOW_CHART_COMPLEX',
      semantic: 'text-blank',
      marked: [],
      markedForReview: false,
      editorValue: [],
      blanks: [{ id: 'blank-1', no: 1, correctAnswer: 'x' }],
      userAnswers: [],
    };
    const q = parseQuestion(flowDraft) as TextBlankQuestion;
    expect(editorKeysForQuestion(q)[0]).toBe('legacy:QuestionTypeEnum.FLOW_CHART_COMPLEX');
    expect(resolveEditorForQuestion(q).componentKey).toBe('FlowChartComplexEditor');
    // text-blank:spots variant (legacy-map variant của FLOW_CHART_COMPLEX) cũng → V2
    expect(resolveEditor('text-blank:spots').componentKey).toBe('FlowChartComplexEditor');
    // text-blank thường → CompletionWithHint (CompletionAdvanceEditor port)
    expect(resolveEditorForQuestion(COMPLETION_DRAFT).componentKey).toBe('CompletionWithHintEditor');
    expect(resolveEditorForQuestion(MATCHING_DRAFT).componentKey).toBe('MatchingEditor');
  });
});

describe('CompletionWithHintEditor (CompletionAdvanceEditor + BlankDataEntryPlugin port)', () => {
  it('gõ passage token + nhập data-entry → onChange emit text-blank HỢP schema', async () => {
    let emitted: unknown;
    render(
      <CompletionWithHintEditor
        question={COMPLETION_DRAFT}
        onChange={(next) => {
          emitted = next;
        }}
      />,
    );
    const passage = 'Paris is the {{thủ đô Pháp}} of France.';
    fireEvent.change(screen.getByLabelText('Passage'), { target: { value: passage } });
    const answer = await screen.findByLabelText('Đáp án chỗ trống 1');
    fireEvent.change(answer, { target: { value: 'capital' } });
    await waitFor(() => {
      expect(emitted).toBeDefined();
      expect(isQuestionValid(emitted)).toBe(true);
    });
    const q = emitted as TextBlankQuestion;
    expect(q.blanks[0]).toMatchObject({ id: 'blank-1', no: 1, correctAnswer: 'capital' });
  });

  it('nút "Chèn chỗ trống" chèn token {{}} vào passage', () => {
    render(<CompletionWithHintEditor question={COMPLETION_DRAFT} onChange={() => undefined} />);
    fireEvent.click(screen.getByText('+ Chèn chỗ trống'));
    const textarea = screen.getByLabelText('Passage') as HTMLTextAreaElement;
    expect(textarea.value).toContain('{{}}');
  });
});

describe('MatchingEditor (1 form thay 4 near-dupe legacy)', () => {
  it('sửa statement + chọn đáp án → onChange emit select-per-statement HỢP schema', async () => {
    // MatchingEditor thuần controlled (đọc prop) — host giữ state như wizard thật
    let emitted: unknown;
    function Host() {
      const [q, setQ] = useState<AnyQuestion>(MATCHING_DRAFT);
      return (
        <MatchingEditor
          question={q}
          onChange={(next) => {
            emitted = next;
            setQ(next);
          }}
        />
      );
    }
    render(<Host />);
    fireEvent.change(screen.getByLabelText('Câu 1'), { target: { value: 'Paragraph A (sửa)' } });
    // Select là custom listbox (ui-kit): mở trigger → click option
    fireEvent.click(screen.getByLabelText('Đáp án đúng câu 1'));
    fireEvent.click(await screen.findByText('A: Heading one'));
    await waitFor(() => {
      const q = emitted as SelectPerStatementQuestion;
      expect(q.statements[0].text).toBe('Paragraph A (sửa)');
      expect(q.correctAnswers).toEqual([{ statementId: 'st-1', optionKey: 'A' }]);
      expect(isQuestionValid(q)).toBe(true);
    });
  });

  it('thêm option mới sinh key tiếp theo không đụng key cũ', () => {
    let emitted: unknown;
    function Host() {
      const [q, setQ] = useState<AnyQuestion>(MATCHING_DRAFT);
      return (
        <MatchingEditor
          question={q}
          onChange={(next) => {
            emitted = next;
            setQ(next);
          }}
        />
      );
    }
    render(<Host />);
    fireEvent.click(screen.getByText('+ Option'));
    const q = emitted as SelectPerStatementQuestion;
    expect(q.options.map((o) => o.key)).toEqual(['A', 'B', 'C']);
    expect(isQuestionValid(q)).toBe(true);
  });
});

describe('FlowChartComplexEditor (V2 — legacy stuck V1)', () => {
  it('node tĩnh KHÔNG sinh blank; node blank đánh số riêng + nhập đáp án', () => {
    let emitted: unknown;
    render(
      <FlowChartComplexEditor
        question={COMPLETION_DRAFT}
        onChange={(next) => {
          emitted = next;
        }}
      />,
    );
    fireEvent.click(screen.getByText('+ Node blank'));
    fireEvent.click(screen.getByText('+ Node tĩnh'));
    fireEvent.click(screen.getByText('+ Node blank'));
    fireEvent.change(screen.getByLabelText('Nhãn node 1'), { target: { value: 'Water heats' } });
    fireEvent.change(screen.getByLabelText('Đáp án node 1'), { target: { value: 'evaporation' } });
    const q = emitted as TextBlankQuestion;
    expect(q.semantic).toBe('text-blank');
    expect(q.blanks.map((b) => b.no)).toEqual([1, 2]); // node tĩnh không chiếm số
    expect(q.blanks[0]).toMatchObject({ id: 'blank-1', correctAnswer: 'evaporation' });
    // label của node 1 nằm trong AST trước blank
    expect(JSON.stringify(q.editorValue)).toContain('Water heats');
    expect(isQuestionValid(q)).toBe(true);
  });

  it('xoá node giữa → blankId GIỮ NGUYÊN (ổn định), no đánh lại liền mạch', () => {
    let emitted: unknown;
    render(
      <FlowChartComplexEditor
        question={COMPLETION_DRAFT}
        onChange={(next) => {
          emitted = next;
        }}
      />,
    );
    fireEvent.click(screen.getByText('+ Node blank'));
    fireEvent.click(screen.getByText('+ Node blank'));
    fireEvent.click(screen.getByText('+ Node blank'));
    fireEvent.click(screen.getAllByText('Xoá')[1]); // xoá node 2
    const q = emitted as TextBlankQuestion;
    expect(q.blanks.map((b) => b.id)).toEqual(['blank-1', 'blank-3']); // id giữ nguyên — không renumber
    expect(q.blanks.map((b) => b.no)).toEqual([1, 2]); // no liền mạch
    expect(isQuestionValid(q)).toBe(true);
  });
});

describe('select-into-blank mode (option bank)', () => {
  it('editor mở question option-bank có sẵn → round-trip option + binding', () => {
    const existing = buildSelectIntoBlankQuestion({
      uuid: 'ob1',
      type: 'QuestionTypeEnum.NOTE_COMPLETION_WITH_HINT',
      passage: 'Fill {{}} in.',
      options: [{ key: 'A', content: 'blank' }],
      correct: ['A'],
    });
    let emitted: unknown;
    render(<CompletionWithHintEditor question={existing} onChange={(n) => (emitted = n)} />);
    fireEvent.change(screen.getByLabelText('Option nội dung 1'), { target: { value: 'blanks' } });
    expect((emitted as { options: Array<{ content: string }> }).options[0].content).toBe('blanks');
    expect(isQuestionValid(emitted)).toBe(true);
  });
});
