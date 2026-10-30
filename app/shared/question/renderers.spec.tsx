// Renderers spec S3a-T2 — mỗi renderer: fixture SẠCH SCHEMA (fixtures.ts, cùng
// nguồn với parity harness) → render → interaction thật (user-event) → payload
// onChange đúng shape `userAnswers` của semantic. Host test: dispatch +
// loud-fail + mobileVariant.
import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { parseQuestion, SEMANTICS } from './src/schema/semantics';
import { QuestionRenderer, pickRendererId } from './src/renderers/QuestionRenderer';
import {
  singleChoice,
  multiChoice,
  threeWay,
  matching,
  textBlank,
  selectIntoBlank,
  dragPair,
  orderedList,
  recordAudio,
  categorize,
  tableCompletion,
  diagramLabel,
} from './fixtures';

/** Host có state thật — renderer là controlled component: mock onChange phải
 * feed ngược vào value thì input mới tích lũy chữ (typing test). */
function StatefulHost({
  question,
  initial,
  onChangeSpy,
}: {
  question: ReturnType<typeof parseQuestion>;
  initial?: unknown;
  onChangeSpy?: (value: unknown) => void;
}) {
  const [value, setValue] = useState<unknown>(initial);
  return (
    <QuestionRenderer
      question={question}
      value={value}
      onChange={(next) => {
        onChangeSpy?.(next);
        setValue(next);
      }}
    />
  );
}

// ── Host — dispatch + loud-fail ──────────────────────────────────────────────

describe('QuestionRenderer host', () => {
  it('dispatch mỗi semantic tới renderer đúng (không crash, có content đặc trưng)', () => {
    for (const [id, question] of [
      ['single-choice', singleChoice],
      ['multi-choice', multiChoice],
      ['three-way', threeWay],
      ['select-per-statement', matching],
      ['text-blank', textBlank],
      ['select-into-blank', selectIntoBlank],
      ['drag-pair', dragPair],
      ['ordered-list', orderedList],
      ['record-audio', recordAudio],
      ['categorize', categorize],
    ] as const) {
      const { unmount } = render(<QuestionRenderer question={question} value={undefined} onChange={() => {}} />);
      expect(pickRendererId(question), id).toBe(SEMANTICS[id].rendererId);
      unmount();
    }
  });

  it('unknown rendererId → throw loud (registry không có — thay cho silent default)', () => {
    const rogue = { ...singleChoice, semantic: 'khong-co' } as unknown as typeof singleChoice;
    expect(() =>
      render(<QuestionRenderer question={rogue} value={undefined} onChange={() => {}} />),
    ).toThrow('no renderer for khong-co');
  });

  it('pickRendererId: text-blank + x/y → diagram-label; có bảng → table-completion', () => {
    expect(pickRendererId(textBlank)).toBe('text-blank');
    expect(pickRendererId(tableCompletion)).toBe('table-completion');
    expect(pickRendererId(diagramLabel)).toBe('diagram-label');
  });

  it('disabled → renderer vẫn render nhưng chặn interaction', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={singleChoice} value={['a']} onChange={onChange} disabled={true} />);
    await user.click(screen.getByRole('radio', { name: /Lựa chọn B/i }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── S1 / S2 / S3 ─────────────────────────────────────────────────────────────

describe('SingleChoice (S1)', () => {
  it('click option → onChange([key])', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={singleChoice} value={undefined} onChange={onChange} />);
    await user.click(screen.getByRole('radio', { name: /Lựa chọn B/i }));
    expect(onChange).toHaveBeenCalledWith(['b']);
  });

  it('value hiện tại được checked', () => {
    render(<QuestionRenderer question={singleChoice} value={['c']} onChange={() => {}} />);
    expect(screen.getByRole('radio', { name: /Lựa chọn C/i })).toBeChecked();
  });
});

describe('MultiChoice (S2)', () => {
  it('tick 2 option → onChange([...])', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={multiChoice} value={['a']} onChange={onChange} />);
    await user.click(screen.getByRole('checkbox', { name: /Lựa chọn C/i }));
    expect(onChange).toHaveBeenCalledWith(['a', 'c']);
  });

  // doltech multiple-answer-progress.store.setUserAnswers: đủ cap → click
  // option mới là NO-OP, option KHÔNG bao giờ disabled (QuestionCheckbox chỉ
  // nhìn selected/state).
  it('đạt maxSelectedOptions → click option mới KHÔNG đổi state, không disable', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={multiChoice} value={['a', 'b']} onChange={onChange} />);
    const unticked = screen.getByRole('checkbox', { name: /Lựa chọn C/i });
    expect(unticked).toBeEnabled();
    await user.click(unticked);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('tick trùng option đã chọn → gỡ (toggle off luôn cho phép)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={multiChoice} value={['a', 'b']} onChange={onChange} />);
    await user.click(screen.getByRole('checkbox', { name: /Lựa chọn A/i }));
    expect(onChange).toHaveBeenCalledWith(['b']);
  });
});

describe('ThreeWay (S3)', () => {
  it('preset TFNG → nhãn True/False/Not Given; click → onChange theo statement', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={threeWay} value={undefined} onChange={onChange} />);
    expect(screen.getByText(/The earth is flat\./)).toBeInTheDocument();
    // radio trùng nhãn ở MỖI statement — bắn trong group của statement 1
    const group1 = screen.getByRole('radiogroup', { name: /The earth is flat/ });
    await user.click(within(group1).getByRole('radio', { name: /^False$/i }));
    expect(onChange).toHaveBeenCalledWith([{ statementId: 's1', value: 'false' }]);
  });

  it('labels override preset (legacy đúng/sai)', () => {
    const q = parseQuestion({ ...threeWay, preset: 'correct-incorrect' });
    render(<QuestionRenderer question={q} value={undefined} onChange={() => {}} />);
    const group1 = screen.getByRole('radiogroup', { name: /The earth is flat/ });
    expect(within(group1).getByRole('radio', { name: /^Đúng$/ })).toBeInTheDocument();
  });
});

// ── S4 matching family — MỘT renderer tham số hoá ────────────────────────────

describe('Matching (S4 — 4 legacy near-dupe gộp 1)', () => {
  it('MATCHING_HEADING → UI rows: bank "List of heading" + pill Drop or Select; chọn → onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={matching} value={undefined} onChange={onChange} />);
    // doltech HeadingDraggable optionTitle="List of heading" (uppercase CSS)
    expect(screen.getByText(/List of heading/i)).toBeInTheDocument();
    // pill DropOrSelect trống → text literal "Drop or Select" (DropOrSelect.tsx)
    expect(screen.getAllByText('Drop or Select')).toHaveLength(2);
    await user.click(screen.getByLabelText('Chọn đáp án cho phát biểu 1'));
    await user.click(screen.getByRole('option', { name: /The beginnings of a drink/ }));
    expect(onChange).toHaveBeenCalledWith([{ statementId: 'p1', optionKey: 'h1' }]);
  });

  it('MATCHING_PARAGRAPH → UI matrix (MatchingTableSelection): ô tick per option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const q = parseQuestion({ ...matching, type: 'MATCHING_PARAGRAPH' });
    render(<QuestionRenderer question={q} value={undefined} onChange={onChange} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(4); // 2 statements × 2 options
    await user.click(screen.getByRole('checkbox', { name: /Talks about the origin of tea\. — A/ }));
    expect(onChange).toHaveBeenCalledWith([{ statementId: 'p1', optionKey: 'h1' }]);
  });

  it('allowReuse=false → option đã dùng bị khoá ở statement khác', async () => {
    const user = userEvent.setup();
    render(
      <QuestionRenderer
        question={matching}
        value={[{ statementId: 'p1', optionKey: 'h1' }]}
        onChange={() => {}}
      />,
    );
    await user.click(screen.getByLabelText('Chọn đáp án cho phát biểu 2'));
    const taken = screen.getByRole('option', { name: /The beginnings of a drink/ });
    expect(taken).toHaveAttribute('aria-disabled', 'true');
  });
});

// ── S5 family: TextBlank / TableCompletion / DiagramLabel ────────────────────

describe('TextBlank (S5 — blank plugin view mode)', () => {
  it('AST blank-v2 → input inline đúng vị trí; gõ → onChange theo blankId', async () => {
    const user = userEvent.setup();
    const calls: unknown[] = [];
    render(<StatefulHost question={textBlank} onChangeSpy={(v) => calls.push(v)} />);
    const input = screen.getByLabelText('Ô trống 1');
    expect(input).toHaveValue('');
    await user.type(input, 'Pacific Ocean');
    expect(calls.at(-1)).toEqual([{ blankId: 'bl1', userAnswer: 'Pacific Ocean' }]);
  });

  it('không có editorValue → fallback list số theo blanks', () => {
    const q = parseQuestion({ ...textBlank, editorValue: undefined });
    render(<QuestionRenderer question={q} value={undefined} onChange={() => {}} />);
    expect(screen.getByLabelText('Ô trống 2')).toBeInTheDocument();
  });
});

describe('TableCompletion (variant S5)', () => {
  it('node table → <table> + input trong ô; nhập → payload chuẩn', async () => {
    const user = userEvent.setup();
    const calls: unknown[] = [];
    render(<StatefulHost question={tableCompletion} onChangeSpy={(v) => calls.push(v)} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText(/Country/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Ô trống 1'), '125M');
    expect(calls.at(-1)).toEqual([{ blankId: 'tb1', userAnswer: '125M' }]);
  });
});

describe('DiagramLabel (variant S5 + toạ độ)', () => {
  // doltech DiagramLabelCompletionAnswerV2: ảnh CHỈ có marker số (SpotOrder),
  // inputs nằm trong cột .input-blank — KHÔNG đặt input trên ảnh.
  it('blank x/y → marker số trên ảnh + input nằm trong cột .input-blank', () => {
    render(<QuestionRenderer question={diagramLabel} value={undefined} onChange={() => {}} />);
    const marker = screen.getByLabelText('Vị trí 1');
    expect(marker).toHaveStyle({ position: 'absolute', left: '30%', top: '20%' });
    // SpotOrder tròn: borderRadius = var(--r-pill)
    expect(marker.style.borderRadius).toContain('--r-pill');
    const input = screen.getByLabelText('Ô trống 1');
    expect(input.closest('.input-blank')).toBeInTheDocument();
    expect(input.closest('.input-blank')).not.toContain(marker);
  });
});

// ── S6 / S7 (+ mobileVariant policy) / S8 / S9 / S10 ─────────────────────────

describe('SelectIntoBlank (S6)', () => {
  it('pill Select answer + popover option; chọn → onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={selectIntoBlank} value={undefined} onChange={onChange} />);
    await user.click(screen.getByLabelText('Chọn đáp án cho ô trống 1'));
    await user.click(screen.getByRole('option', { name: /Tokyo/ }));
    expect(onChange).toHaveBeenCalledWith([{ blankId: 'bl1', optionKey: 'o1' }]);
  });
});

describe('DragPair (S7 — mobileVariant duy nhất theo policy)', () => {
  it('desktop: ảnh + spot pill (đã đặt → text + × gỡ); xóa → onChange []', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuestionRenderer
        question={dragPair}
        value={[{ spotId: 'sp1', optionKey: 'x1' }]}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('img', { name: 'Question' })).toBeInTheDocument();
    // spot 1 đã đặt — × gỡ (RemoveItem doltech) trả option về bank
    await user.click(screen.getByRole('button', { name: 'Gỡ đáp án vị trí 1' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  // doltech DoTestDragInAnswerMobileV2: marker số trên ảnh + list "ANSWERS"
  // per spot (QuestionItemSelectBordered) — tap pill → popover chọn.
  it('forceMobile → marker số trên ảnh + pill Select answer → popover → payload', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuestionRenderer
        question={dragPair}
        value={undefined}
        onChange={onChange}
        forceMobile={true}
      />,
    );
    expect(screen.getByText('ANSWERS')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Chọn đáp án cho vị trí 2'));
    await user.click(screen.getByRole('option', { name: /Lựa chọn X1/ }));
    expect(onChange).toHaveBeenCalledWith([{ spotId: 'sp2', optionKey: 'x1' }]);
  });
});

describe('OrderedList (S8)', () => {
  // doltech AnswerArrangement: kéo TOÀN row (SortableItem) + KeyboardSensor —
  // KHÔNG có nút ▲▼; row duy nhất tương tác = chính sortable row (dnd-kit
  // gắn role="button" + aria-roledescription="sortable").
  it('hiển thị userSequence như các row sortable; KHÔNG nút ▲▼ (doltech)', () => {
    render(<QuestionRenderer question={orderedList} value={['k2', 'k1', 'k3']} onChange={() => {}} />);
    const rows = screen.getAllByRole('button').filter((el) => el.getAttribute('aria-roledescription') === 'sortable');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Add tea leaves');
    expect(rows[1]).toHaveTextContent('Boil water');
    // không còn nút mũi tên lên/xuống của v1
    expect(screen.queryByRole('button', { name: /lên trên|xuống dưới/i })).not.toBeInTheDocument();
  });

  it('chưa trả lời → fallback thứ tự items gốc', () => {
    render(<QuestionRenderer question={orderedList} value={undefined} onChange={() => {}} />);
    expect(screen.getByText('Boil water')).toBeInTheDocument();
  });
});

describe('RecordAudio (S9)', () => {
  it('jsdom thiếu MediaRecorder → Alert + nút ghi disabled, không crash', () => {
    const onChange = vi.fn();
    render(<QuestionRenderer question={recordAudio} value={undefined} onChange={onChange} />);
    expect(screen.getByText(/không hỗ trợ ghi âm/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bắt đầu ghi âm' })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Categorize (S10)', () => {
  // doltech VocabCategorizePage: click-option → click-category (state
  // click-option/click-category của ExerciseCategoryCard).
  it('tap item → tap category → onChange assignment', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={categorize} value={undefined} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: /Apple/i }));
    await user.click(screen.getByRole('button', { name: 'Fruit' }));
    expect(onChange).toHaveBeenCalledWith([{ itemId: 'it1', categoryId: 'cat-a' }]);
  });
});
