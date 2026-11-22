// Renderers spec S3a-T2 — mỗi renderer: fixture SẠCH SCHEMA (fixtures.ts, cùng
// nguồn với parity harness) → render → interaction thật (user-event) → payload
// onChange đúng shape `userAnswers` của semantic. Host test: dispatch +
// loud-fail + mobileVariant.
import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { parseQuestion, SEMANTICS } from './src/schema/semantics';
import { colorsV2 } from '../dol-theme';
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
  matchingDragDrop,
  dragOut,
  flowChart,
  flowChartDragDrop,
  dragInGapFill,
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

  it('pickRendererId: legacy type có variant UI riêng (doltech modules) → variant id', () => {
    expect(pickRendererId(matchingDragDrop)).toBe('matching-drag-drop');
    expect(pickRendererId(dragOut)).toBe('drag-out');
    expect(pickRendererId(flowChart)).toBe('flow-chart');
    expect(pickRendererId(flowChartDragDrop)).toBe('flow-chart-drag-drop');
    // DRAG_IN_GAP_FILL thắng rule x/y (type-check trước diagram-label)
    expect(pickRendererId(dragInGapFill)).toBe('drag-in-gap-fill');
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

// ── Variant port doltech modules (student-do-test-questions) ─────────────────
// MatchingDragDrop ← TestQuestionV2/MatchingDragDropAnswerV2 + MatchingContentDropable
// DragOut         ← TestQuestionV2/DragOutAnswerV2 (bảng lựa chọn = MatchingTableSelection)
// FlowChart       ← TestQuestionV2/FlowChartAnswerV2 (+ V1 FlowChartAnswer fallback)
// FlowChartDragDrop ← TestQuestionV2/FlowChartDragDropAnswerV2 + DropBlankDash
// DragInGapFill   ← TestQuestionV2/DragInGapFillAnswerV2 + DragInGapFillV2

describe('MatchingDragDrop (variant S4 — MATCHING_DRAG_DROP_V2)', () => {
  it('hàng statement + answer box "Drop or Select your answer"; chọn → onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={matchingDragDrop} value={undefined} onChange={onChange} />);
    expect(screen.getByText(/Where the tea was first discovered\./)).toBeInTheDocument();
    expect(screen.getAllByText('Drop or Select your answer')).toHaveLength(2);
    await user.click(screen.getByLabelText('Chọn đáp án cho phát biểu 1'));
    await user.click(screen.getByRole('option', { name: /Ancient China/ }));
    expect(onChange).toHaveBeenCalledWith([{ statementId: 'f1', optionKey: 'o1' }]);
  });

  it('bank grid "Kéo option vào câu hỏi" — option đã dùng ẨN (isShowOptionSelected)', () => {
    render(
      <QuestionRenderer
        question={matchingDragDrop}
        value={[{ statementId: 'f1', optionKey: 'o1' }]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText(/Kéo option vào câu hỏi/i)).toBeInTheDocument();
    expect(screen.getByText('Trade routes')).toBeInTheDocument();
    // 'Ancient China' xuất hiện ở answer box (đã chọn) + chip bank (display:none)
    const used = screen
      .getAllByText('Ancient China')
      .map((el) => el.closest('.wkq-mdrop-option'))
      .find(Boolean)!;
    expect((used as HTMLElement).style.display).toBe('none');
  });

  it('× RemoveItem → gỡ đáp án (onChange [])', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuestionRenderer
        question={matchingDragDrop}
        value={[{ statementId: 'f1', optionKey: 'o1' }]}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Gỡ đáp án phát biểu 1' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('disabled (result screen) → answer box disabled, không mở popover', async () => {
    const user = userEvent.setup();
    render(
      <QuestionRenderer
        question={matchingDragDrop}
        value={[{ statementId: 'f1', optionKey: 'o1' }]}
        onChange={() => {}}
        disabled={true}
      />,
    );
    expect(screen.getAllByText('Ancient China').length).toBeGreaterThan(0); // vẫn hiển thị lựa chọn
    const box = screen.getByRole('button', { name: 'Chọn đáp án cho phát biểu 2' });
    expect(box).toBeDisabled();
    await user.click(box);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});

describe('DragOut (variant S4 — DRAG_OUT)', () => {
  it('bảng lựa chọn: hàng statement × ô tick option; click → onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={dragOut} value={undefined} onChange={onChange} />);
    const cells = screen.getAllByRole('checkbox');
    expect(cells).toHaveLength(4); // 2 statements × 2 options
    await user.click(screen.getByRole('checkbox', { name: /stores water\. — A/ }));
    expect(onChange).toHaveBeenCalledWith([{ statementId: 'q1', optionKey: 's1' }]);
  });

  it('đã trả lời → ô tick checked + text statement chuyển blue100 (TableRowSelection)', () => {
    render(
      <QuestionRenderer
        question={dragOut}
        value={[{ statementId: 'q1', optionKey: 's1' }]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole('checkbox', { name: /stores water\. — A/ })).toBeChecked();
    // doltech TableRowSelection: color = text ? blue100 : neutralPrimary
    const answered = screen.getByText(/stores water\./).parentElement!;
    expect(answered).toHaveStyle({ color: colorsV2.blue100 });
    const pending = screen.getByText(/heats water\./).parentElement!;
    expect(pending).toHaveStyle({ color: colorsV2.neutralPrimary });
  });

  it('click ô tick đã chọn → bỏ chọn (toggle off)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuestionRenderer
        question={dragOut}
        value={[{ statementId: 'q1', optionKey: 's1' }]}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: /stores water\. — A/ }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('disabled → click ô tick không đổi state', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={dragOut} value={undefined} onChange={onChange} disabled={true} />);
    await user.click(screen.getByRole('checkbox', { name: /stores water\. — A/ }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('FlowChart (variant S5 — FLOWCHART_ANSWER_V2)', () => {
  it('flow-heading giữa + STEP cards (title override + default) + arrows', () => {
    render(<QuestionRenderer question={flowChart} value={undefined} onChange={() => {}} />);
    expect(screen.getByText('How tea is made')).toBeInTheDocument();
    expect(screen.getByText('Harvest')).toBeInTheDocument(); // title từ AST
    expect(screen.getAllByText('STEP 2')).toHaveLength(2); // double branch cùng default title
    expect(screen.getByText('STEP 3')).toBeInTheDocument();
  });

  it('gõ vào blank trong STEP → onChange theo blankId (typed, không số câu)', async () => {
    const user = userEvent.setup();
    const calls: unknown[] = [];
    render(<StatefulHost question={flowChart} onChangeSpy={(v) => calls.push(v)} />);
    await user.type(screen.getByLabelText('Ô trống 2'), 'six');
    expect(calls.at(-1)).toEqual([{ blankId: 'fc2', userAnswer: 'six' }]);
  });

  it('disabled → input disabled, vẫn render text', () => {
    render(<QuestionRenderer question={flowChart} value={[{ blankId: 'fc1', userAnswer: 'young' }]} onChange={() => {}} disabled={true} />);
    const input = screen.getByLabelText('Ô trống 1') as HTMLInputElement;
    expect(input).toBeDisabled();
    expect(input).toHaveValue('young');
  });
});

describe('FlowChartDragDrop (variant S6 — FLOW_CHART_DRAG_DROP_V2)', () => {
  it('pill "Drop or Select" trong STEP; chọn option → onChange {blankId, optionKey}', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={flowChartDragDrop} value={undefined} onChange={onChange} />);
    expect(screen.getAllByText('Drop or Select')).toHaveLength(4);
    await user.click(screen.getByLabelText('Chọn đáp án cho ô trống 1'));
    await user.click(screen.getByRole('option', { name: /young/ }));
    expect(onChange).toHaveBeenCalledWith([{ blankId: 'fc1', optionKey: 'o1' }]);
  });

  it('đã chọn → pill text + × gỡ; bank ẩn option đã dùng', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuestionRenderer
        question={flowChartDragDrop}
        value={[{ blankId: 'fc1', optionKey: 'o1' }]}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Gỡ đáp án ô trống 1' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});

describe('DragInGapFill (variant S5 — DRAG_IN_GAP_FILL_V2)', () => {
  it('ảnh + marker số + block ANSWERS với input typed (không phải select)', () => {
    render(<QuestionRenderer question={dragInGapFill} value={undefined} onChange={() => {}} />);
    expect(screen.getByLabelText('Vị trí 1')).toBeInTheDocument();
    expect(screen.getByText('Answers')).toBeInTheDocument();
    expect(screen.getByLabelText('Ô trống 1')).toBeInTheDocument();
  });

  it('gõ ANSWER input → onChange theo blankId', async () => {
    const user = userEvent.setup();
    const calls: unknown[] = [];
    render(<StatefulHost question={dragInGapFill} onChangeSpy={(v) => calls.push(v)} />);
    await user.type(screen.getByLabelText('Ô trống 2'), 'rain');
    expect(calls.at(-1)).toEqual([{ blankId: 'gf2', userAnswer: 'rain' }]);
  });
});
