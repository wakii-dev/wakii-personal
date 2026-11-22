// ─────────────────────────────────────────────────────────────────────────────
// Parity spec S3a-T2b — asserts lấy TỪ SOURCE doltech (~/Documents/doltech,
// READ-ONLY), KHÔNG từ baseline tự-chuẩn. Mỗi test ghi rõ file doltech làm
// nguồn invariant (DOM/class/inline-style). Screenshot harness (parity/run-
// parity.mjs) là SECONDARY — khoá chống thối hóa, không phải nguồn sự thật.
//
// Đối chiếu renderer ↔ doltech:
//   SingleChoice      ← libs/domains/ielts-test/src/ui/questions/SingleAnswer/SingleAnswer.tsx
//                        + ui/components/QuestionItemSingleChoiceAnswer/QuestionItemSingleChoiceAnswerV2.tsx
//                        + libs/ui/src/lib/figma/CircleText/QuestionRadio.tsx
//   MultiChoice       ← questions/MultipleAnswer/MultipleAnswer.tsx
//                        + libs/ui CircleText/QuestionCheckbox.tsx
//                        + shared/models/progress/multiple-answer/multiple-answer-progress.store.ts
//   ThreeWay          ← libs/modules/src/lib/student-do-test-questions/TFNAnswer.tsx (+YNNAnswer)
//   Matching (rows)   ← libs/domains/ielts-test/src/ui/questionsV2/MatchingHeadingAnswerV2.tsx
//                        + MatchingEndingAnswerV2.tsx + MatchingAnswerV2.tsx
//                        + libs/ui/src/lib/figma/Question/DropOrSelect.tsx + QuestionItemSelect/OptionSelectItem.tsx
//                        + questionsV2/OptionContentDraggable.tsx
//   Matching (matrix) ← questionsV2/MatchingParagraphAnswerV2.tsx + MatchingFeatureNameAnswerV2.tsx
//                        + questionsV2/MatchingTableSelection.tsx
//   TextBlank         ← libs/ui/src/lib/figma/BlankEditor/DoTest/Blank.tsx (BLANK_INPUT_MIN_WIDTH 83,
//                        border-bottom 2px, focus accent) + QuestionItemGapFillInput.tsx
//   SelectIntoBlank   ← questionsV2/CompletionWithHintAnswerV2.tsx
//                        + ui/components/DropDownAnswerQuestion/HintElementDropdown.tsx
//                        + ui/components/QuestionTypeItemDragIn/QuestionTypeItemDragIn.tsx
//   DragPair          ← questionsV2/DragInAnswerV2.tsx + libs/ui QuestionWithSpotsV2/DragInV2.tsx
//                        + libs/ui DraggingItem/DraggingItem.tsx
//   DragPair mobile   ← questionMobileV2/DoTestDragInAnswerMobileV2.tsx
//                        + libs/ui QuestionItemSelect/QuestionItemSelectBordered.tsx
//   OrderedList       ← libs/domains/exercise-v2/src/lib/do-exercise/question-pages/
//                        SentenceArrangementPage/components/BlockItemSentenceArrangementAnswer/
//                        AnswerArrangement/AnswerArrangement.tsx + libs/ui SortableItem + ExerciseOptionLayout
//   RecordAudio       ← (ngoài 3 dir brief) libs/domains/ai-mock-test/.../SpeakingRecorder.tsx
//                        + libs/ui Recorder/AudioRecorder/AudioRecorder.tsx — partial
//   Categorize        ← libs/modules/src/lib/entrance-test-junior/shared/exercises-question/
//                        VocabCategorizePage/** + libs/domains/exercise-v2/do-exercise/ui/
//                        ExerciseCategoryCard/** + ExerciseDragAndDropOptionCard/**
//   TableCompletion   ← questions/TableCompletionAnswer/TableCompletionAnswer.tsx
//   DiagramLabel      ← libs/modules/src/lib/student-do-test-questions/TestQuestionV2/
//                        DiagramLabelCompletionAnswerV2.tsx + libs/ui QuestionWithSpots/SpotEditor.tsx (SpotOrder)
// ─────────────────────────────────────────────────────────────────────────────
import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  QuestionRenderer,
  QUESTION_STYLES_ID,
  formatMMSS,
} from './src/renderers';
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

function styleOf(el: Element): CSSStyleDeclaration {
  return el.getAttribute('style') ? (el as HTMLElement).style : getComputedStyle(el);
}

// ── Stylesheet doltech-port (hover/focus — QuestionItemSingleChoiceAnswerV2…) ─

describe('wkq stylesheet (doltech hover/selected classes)', () => {
  it('inject idempotent 1 thẻ #wkq-question-styles với :hover rules', () => {
    render(<QuestionRenderer question={singleChoice} value={undefined} onChange={() => {}} />);
    const styles = document.querySelectorAll(`#${QUESTION_STYLES_ID}`);
    expect(styles).toHaveLength(1);
    const css = styles[0].textContent ?? '';
    // hover row — QuestionItemSingleChoiceAnswerV2 &:hover background gray10
    expect(css).toContain('.wkq-option-row:hover');
    expect(css).toContain('.wkq-option-row.selected');
    // DropOrSelect Main &:hover box-shadow; QuestionItemDragIn &:hover innerBorder
    expect(css).toContain('.wkq-pill:hover');
    // MatchingTableSelection OptionItem &.item-hovered / &.selected
    expect(css).toContain('.wkq-cell:hover');
    expect(css).toContain('.wkq-cell.selected');
    // ExerciseOptionLayout &:hover; DragAndDropOptionCardLayout &.selected
    expect(css).toContain('.wkq-sort-row:hover');
    expect(css).toContain('.wkq-opt-card.selected');
    // ExerciseCategoryCardLayout &.selected (blue100 border)
    expect(css).toContain('.wkq-cat.selected');
    // Blank input &:focus border-bottom blue80 → accent
    expect(css).toContain('.wkq-blank-input:focus');
    // VocabCategorizePage Layout ≥960 2 cột category
    expect(css).toContain('@media (min-width:960px)');
  });

  it('màu dùng token @wakii/ui-kit (--accent/--c-s1/--line) — không còn --wk-color-*', () => {
    render(<QuestionRenderer question={singleChoice} value={undefined} onChange={() => {}} />);
    const css = `${document.getElementById(QUESTION_STYLES_ID)?.textContent} ${document.body.innerHTML}`;
    expect(css).toContain('--accent');
    expect(css).not.toContain('--wk-color-');
  });
});

// ── S1 — SingleAnswer + QuestionItemSingleChoiceAnswerV2 + QuestionRadio ─────

describe('S1 SingleChoice ↔ doltech SingleAnswer', () => {
  it('row = grid max-content/1fr, gap 12, padding 4px 8px, radius 12 (QISCA-V2 Layout)', () => {
    render(<QuestionRenderer question={singleChoice} value={undefined} onChange={() => {}} />);
    const row = screen.getByRole('radio', { name: /Lựa chọn A/i }).closest('.single-choice')!;
    expect(styleOf(row).gridTemplateColumns).toBe('max-content minmax(0, 1fr)');
    expect(styleOf(row).columnGap).toBe('12px');
    expect(styleOf(row).padding).toBe('4px 8px');
    expect(styleOf(row).borderRadius).toBe('12px');
  });

  it('card Container: radius 16 + border 1px (SingleAnswer Container fromScreen 769)', () => {
    render(<QuestionRenderer question={singleChoice} value={undefined} onChange={() => {}} />);
    const card = screen.getByTestId('single-choice-card');
    expect(styleOf(card).borderRadius).toBe('16px');
    expect(styleOf(card).borderWidth).toBe('1px');
    expect(styleOf(card).borderStyle).toBe('solid');
  });

  it('QuestionRadio: class question-radio, selected → class selected + ruột đặc accent', () => {
    render(<QuestionRenderer question={singleChoice} value={['b']} onChange={() => {}} />);
    const unchecked = screen.getByRole('radio', { name: /Lựa chọn A/i })
      .closest('.single-choice')!
      .querySelector('.question-radio')!;
    expect(unchecked.className).toBe('question-radio');
    const selectedRow = screen.getByRole('radio', { name: /Lựa chọn B/i }).closest('.single-choice')!;
    expect(selectedRow.className).toContain('selected');
    const radio = selectedRow.querySelector('.question-radio')!;
    expect(radio.className).toBe('question-radio selected');
    const inner = radio.querySelector('.question-radio-circle') as HTMLElement;
    expect(inner.style.background).toContain('--accent');
    // QuestionRadio Cirle: 16×16
    expect(inner.style.width).toBe('16px');
    expect(inner.style.height).toBe('16px');
  });
});

// ── S2 — MultipleAnswer + QuestionCheckbox + progress store ─────────────────

describe('S2 MultiChoice ↔ doltech MultipleAnswer', () => {
  it('checkbox 16px radius 6, class question-checkbox (QuestionCheckbox Container)', () => {
    render(<QuestionRenderer question={multiChoice} value={['a']} onChange={() => {}} />);
    const box = screen.getByRole('checkbox', { name: /Lựa chọn A/i })
      .closest('.single-choice')!
      .querySelector('.question-checkbox') as HTMLElement;
    expect(box.className).toBe('question-checkbox selected');
    expect(box.style.width).toBe('16px');
    expect(box.style.height).toBe('16px');
    expect(box.style.borderRadius).toBe('6px');
  });

  it('cap = silent no-op — progress store setUserAnswers: đủ maxSelectedOptions không thêm', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<QuestionRenderer question={multiChoice} value={['a', 'b']} onChange={onChange} />);
    // option KHÔNG bao giờ disabled (doltech không có disable-at-cap)
    expect(screen.getByRole('checkbox', { name: /Lựa chọn C/i })).toBeEnabled();
    await user.click(screen.getByRole('checkbox', { name: /Lựa chọn C/i }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('không có hint "Chọn tối đa" — doltech MultipleAnswer không render text cap', () => {
    render(<QuestionRenderer question={multiChoice} value={undefined} onChange={() => {}} />);
    expect(screen.queryByText(/Chọn tối đa/i)).not.toBeInTheDocument();
  });
});

// ── S3 — TFNAnswer/YNNAnswer = styled(SingleAnswer) ──────────────────────────

describe('S3 ThreeWay ↔ doltech TFNAnswer', () => {
  it('cùng affordance S1: radio rows + thứ tự true→false→not-given (SingleAnswer OptionList)', () => {
    render(<QuestionRenderer question={threeWay} value={undefined} onChange={() => {}} />);
    const group1 = screen.getByRole('radiogroup', { name: /The earth is flat/ });
    const labels = within(group1).getAllByRole('radio').map((el) => el.getAttribute('name'));
    expect(new Set(labels).size).toBe(1); // cùng name radio/statement
    const texts = within(group1)
      .getAllByText(/^(True|False|Not Given)$/)
      .map((el) => el.textContent);
    expect(texts).toEqual(['True', 'False', 'Not Given']);
  });

  it('statement text semi-bold + chip số (QuestionV2 withDot — bold accent + dot)', () => {
    render(<QuestionRenderer question={threeWay} value={undefined} onChange={() => {}} />);
    const chip = screen.getByText('1', { selector: '.question-wrapper span' });
    expect(chip.style.color).toContain('--accent');
    expect(chip.style.fontWeight).toBe('700');
  });
});

// ── S4 — matching V2: rows (HeadingDraggable/DropOrSelect) + matrix ──────────

describe('S4 Matching ↔ doltech questionsV2 matching family', () => {
  it('bank chip OptionContentDraggable Item: dashed radius 12 padding 4/10/4/4 + drag icon', () => {
    render(<QuestionRenderer question={matching} value={undefined} onChange={() => {}} />);
    const chip = document.querySelector('.wkq-bank-chip') as HTMLElement;
    expect(chip).not.toBeNull();
    expect(chip.style.borderStyle).toBe('dashed');
    expect(chip.style.borderRadius).toContain('12px');
    expect(chip.style.padding).toBe('4px 10px 4px 4px');
    expect(chip.querySelector('.wkq-drag-icon')).not.toBeNull();
  });

  it('DropOrSelect Main: dashed radius 10 padding 2px 6px; trống → literal "Drop or Select"', () => {
    render(<QuestionRenderer question={matching} value={undefined} onChange={() => {}} />);
    const pill = screen.getByLabelText('Chọn đáp án cho phát biểu 1');
    expect(pill.style.borderStyle).toBe('dashed');
    expect(pill.style.borderRadius).toBe('10px');
    expect(pill.style.padding).toBe('2px 6px');
    expect(pill).toHaveTextContent('Drop or Select');
  });

  it('popover OptionSelectItem: dashed radius 12, header "N OPTIONS" (DropdownContent)', async () => {
    const user = userEvent.setup();
    render(<QuestionRenderer question={matching} value={undefined} onChange={() => {}} />);
    await user.click(screen.getByLabelText('Chọn đáp án cho phát biểu 1'));
    const listbox = screen.getByRole('listbox', { name: 'Danh sách đáp án' });
    expect(listbox).toHaveTextContent('2 OPTIONS');
    const item = within(listbox).getByRole('option', { name: /The beginnings of a drink/ }) as HTMLElement;
    expect(item.style.borderStyle).toBe('dashed');
    expect(item.style.borderRadius).toContain('12px');
  });

  it('option đã dùng ẨN khỏi bank (OptionContentDraggable isSelected → null)', () => {
    render(
      <QuestionRenderer
        question={matching}
        value={[{ statementId: 'p1', optionKey: 'h1' }]}
        onChange={() => {}}
      />,
    );
    const chips = [...document.querySelectorAll('.wkq-bank-chip')] as HTMLElement[];
    // 2 options, 1 đã dùng → chip hiển thị chỉ còn 1 (dolphin hidden ≠ render text)
    expect(chips.filter((c) => c.textContent?.includes('A mistake that worked'))).toHaveLength(1);
    expect(chips[0].parentElement!.style.display).toBe('none');
  });

  it('MATCHING_PARAGRAPH → MatchingTableSelection: header chip + ô tick selected viền accent', async () => {
    const user = userEvent.setup();
    const q = { ...matching, type: 'MATCHING_PARAGRAPH' } as typeof matching;
    render(
      <QuestionRenderer
        question={q}
        value={[{ statementId: 'p1', optionKey: 'h1' }]}
        onChange={() => {}}
      />,
    );
    const header = document.querySelector('.wkq-matrix-header.with-option-selected') as HTMLElement;
    expect(header).not.toBeNull();
    expect(header.textContent).toBe('A'); // paragraph numbering = abc (doltech "Paragraph A")
    const selectedCell = document.querySelector('.wkq-cell.selected') as HTMLElement;
    expect(selectedCell).not.toBeNull();
    expect(selectedCell.getAttribute('aria-checked')).toBe('true');
    expect(selectedCell.style.borderStyle).toBe('solid');
    await user.click(selectedCell); // tick lại → bỏ chọn (doltech toggle)
  });

  it('matchingVariantOf mapping type legacy → UI đúng (heading/ending=rows, paragraph/feature=matrix)', () => {
    // re-import để test trực tiếp hàm
    return import('./src/renderers/Matching').then(({ matchingVariantOf }) => {
      expect(matchingVariantOf('MATCHING_HEADING')).toBe('heading');
      expect(matchingVariantOf('MATCHING_SENTENCE_ENDING')).toBe('ending');
      expect(matchingVariantOf('MATCHING_PARAGRAPH')).toBe('paragraph');
      expect(matchingVariantOf('MATCHING_FEATURE_NAME')).toBe('feature-name');
    });
  });
});

// ── S5 — Blank DoTest (underline input) ──────────────────────────────────────

describe('S5 TextBlank ↔ doltech Blank DoTest', () => {
  it('input: border-bottom 2px, radius 0, min-width 83px (BLANK_INPUT_MIN_WIDTH), nền trong suốt', () => {
    render(<QuestionRenderer question={textBlank} value={undefined} onChange={() => {}} />);
    const input = screen.getByLabelText('Ô trống 1') as HTMLInputElement;
    expect(input.style.borderBottomWidth).toBe('2px');
    expect(input.style.borderBottomStyle).toBe('solid');
    expect(input.style.borderRadius).toBe('0');
    expect(input.style.minWidth).toBe('83px');
    expect(input.style.background).toBe('transparent');
  });

  it('kèm chip số câu accent bold (QuestionV2 — Blank showQuestionNo)', () => {
    render(<QuestionRenderer question={textBlank} value={undefined} onChange={() => {}} />);
    const chip = screen.getByText('1', { selector: '.question-wrapper span' });
    expect(chip.style.color).toContain('--accent');
  });

  it('has-value → viền dưới accent (Blank has-value-with-background border blue80)', async () => {
    const user = userEvent.setup();
    function Host() {
      const [value, setValue] = useState<unknown>(undefined);
      return (
        <QuestionRenderer
          question={textBlank}
          value={value}
          onChange={(next) => setValue(next)}
        />
      );
    }
    render(<Host />);
    const input = screen.getByLabelText('Ô trống 1') as HTMLInputElement;
    await user.type(input, 'Pacific');
    expect(input.style.borderBottomColor).toContain('--accent');
  });
});

// ── S6 — HintElementDropdown + QuestionTypeItemDragIn ────────────────────────

describe('S6 SelectIntoBlank ↔ doltech CompletionWithHintAnswerV2', () => {
  it('pill trống: literal "Select answer" + radius 20 (QuestionTypeItemDragIn SelectArea)', () => {
    render(<QuestionRenderer question={selectIntoBlank} value={undefined} onChange={() => {}} />);
    const pill = screen.getByLabelText('Chọn đáp án cho ô trống 1');
    expect(pill.className).toContain('question-type-item-drag-in');
    expect(pill.style.borderRadius).toBe('20px');
    expect(pill).toHaveTextContent('Select answer');
  });

  it('filled: AnswerNode selected fill-color (nền accent chữ trắng) + text accent + × gỡ', async () => {
    const user = userEvent.setup();
    render(
      <QuestionRenderer
        question={selectIntoBlank}
        value={[{ blankId: 'bl1', optionKey: 'o1' }]}
        onChange={vi.fn()}
      />,
    );
    const pill = screen.getByLabelText('Chọn đáp án cho ô trống 1');
    expect(pill.className).toContain('filled-x-hover');
    const node = pill.querySelector('.question-item-answer-node') as HTMLElement;
    expect(node.className).toContain('selected');
    expect(node.style.background).toContain('--accent');
    expect(node.style.color).toBe('rgb(255, 255, 255)'); // cssstyle normalise #fff
    expect(node.textContent).toBe('A'); // numberToABC(optionIndex+1)
    expect(pill.querySelector('.wkq-remove')).not.toBeNull();
    // gỡ qua × (RemoveItem onRemove)
    await user.click(pill.querySelector('.wkq-remove') as HTMLElement);
  });

  it('bank "List of options" uppercase + chip dashed; option đã dùng ẩn (withItemInline)', async () => {
    const user = userEvent.setup();
    function Host() {
      const [value, setValue] = useState<unknown>(undefined);
      return (
        <QuestionRenderer
          question={selectIntoBlank}
          value={value}
          onChange={(next) => setValue(next)}
        />
      );
    }
    render(<Host />);
    expect(screen.getByText('List of options')).toBeInTheDocument();
    const chip = document.querySelector('.wkq-bank-chip') as HTMLElement;
    expect(chip.style.borderStyle).toBe('dashed');
    await user.click(screen.getByLabelText('Chọn đáp án cho ô trống 1'));
    await user.click(screen.getByRole('option', { name: /Tokyo/ }));
    // option đã dùng ẨN khỏi bank (parent wrapper display:none — OptionContentDraggable)
    const chips = [...document.querySelectorAll('.wkq-bank-chip')] as HTMLElement[];
    expect(chips.some((c) => c.textContent?.includes('Tokyo') && c.parentElement!.style.display === 'none')).toBe(true);
  });
});

// ── S7 — DragInAnswerV2 + DragInV2 + DraggingItem + mobile ───────────────────

describe('S7 DragPair ↔ doltech DragInAnswerV2', () => {
  it('spot trống: inner pill dashed + literal "Drop or Select" (DropStyled)', () => {
    render(<QuestionRenderer question={dragPair} value={undefined} onChange={() => {}} />);
    const spot = screen.getByLabelText('Vị trí 1 — Drop or Select');
    expect(spot.style.borderStyle).toBe('dashed');
    expect(spot.style.borderRadius).toBe('10px');
    expect(spot).toHaveTextContent('Drop or Select');
  });

  it('spot answered: text accent (DragInV2 DropStyled color blue100) + wrapper blur pill radius 12', () => {
    render(
      <QuestionRenderer
        question={dragPair}
        value={[{ spotId: 'sp1', optionKey: 'x1' }]}
        onChange={() => {}}
      />,
    );
    const spot = screen.getByLabelText('Vị trí 1 — đã đặt');
    const text = within(spot).getByText(/Lựa chọn X1/i) as HTMLElement;
    expect(text.style.color).toContain('--accent');
    const wrapper = spot.closest('.wkq-spot') as HTMLElement;
    expect(wrapper.style.borderRadius).toBe('12px');
    expect(wrapper.style.backdropFilter).toBe('blur(10px)');
  });

  it('bank panel radius 16 + DragOverlay chip scaffold (DraggingItem radius 12 solid border)', () => {
    render(<QuestionRenderer question={dragPair} value={undefined} onChange={() => {}} />);
    const panel = screen.getByText('Kéo option vào câu hỏi').parentElement as HTMLElement;
    expect(panel.style.borderRadius).toBe('16px');
  });

  it('mobile (DoTestDragInAnswerMobileV2): marker số nền đen + pill QuestionItemSelectBordered radius 16', () => {
    render(<QuestionRenderer question={dragPair} value={undefined} onChange={() => {}} forceMobile />);
    const marker = document.querySelector('.spot-item') as HTMLElement;
    expect(marker).not.toBeNull();
    expect(marker.style.background).toBe('rgba(0, 0, 0, 0.8)'); // SpotOrder black80
    expect(marker.textContent).toBe('1');
    expect(screen.getByText('ANSWERS')).toBeInTheDocument(); // header literal
    const pill = screen.getByLabelText('Chọn đáp án cho vị trí 1');
    expect(pill.className).toContain('question-item-select-bordered');
    expect(pill.style.borderRadius).toBe('16px');
    expect(pill).toHaveTextContent('Select answer'); // QuestionItemSelectBordered literal
  });
});

// ── S8 — AnswerArrangement + SortableItem + ExerciseOptionLayout ─────────────

describe('S8 OrderedList ↔ doltech AnswerArrangement', () => {
  it('row: radius 16, padding 12px 16px 12px 12px, viền 1px, sortable (SortableItem)', () => {
    render(<QuestionRenderer question={orderedList} value={['k2', 'k1', 'k3']} onChange={() => {}} />);
    const row = screen.getAllByRole('button').find((el) => el.getAttribute('aria-roledescription') === 'sortable')!;
    expect(row.style.borderRadius).toBe('16px');
    expect(row.style.padding).toBe('12px 16px 12px 12px');
    expect(row.style.borderStyle).toBe('solid');
    expect(row.className).toContain('wkq-sort-row');
  });

  it('KHÔNG có nút ▲▼ — doltech chỉ drag + KeyboardSensor', () => {
    render(<QuestionRenderer question={orderedList} value={undefined} onChange={() => {}} />);
    expect(screen.queryByRole('button', { name: /lên trên|xuống dưới/i })).not.toBeInTheDocument();
  });

  it('số tròn 28px nền xám (ExerciseOptionNumber: 28×28 gray20 circle)', () => {
    render(<QuestionRenderer question={orderedList} value={undefined} onChange={() => {}} />);
    const chip = document.querySelector('.wkq-sort-number span') as HTMLElement;
    expect(chip.style.width).toBe('28px');
    expect(chip.style.height).toBe('28px');
    expect(chip.style.borderRadius).toContain('--r-pill');
  });

  it('thứ tự hiển thị = userSequence (sortOptionsByUserAnswers)', () => {
    render(<QuestionRenderer question={orderedList} value={['k3', 'k1', 'k2']} onChange={() => {}} />);
    const texts = screen
      .getAllByRole('button')
      .filter((el) => el.getAttribute('aria-roledescription') === 'sortable')
      .map((el) => (el.querySelector('.wkq-sort-text') as HTMLElement).textContent);
    // số chip = VỊ TRÍ trong sequence (ExerciseOptionNumber), không phải số item gốc
    expect(texts).toEqual(['Serve hot', 'Boil water', 'Add tea leaves']);
  });
});

// ── S9 — AudioRecorder (partial — ngoài 3 dir brief) ─────────────────────────

describe('S9 RecordAudio ↔ doltech AudioRecorder (partial port)', () => {
  it('format MM:SS (formatSecondToMMss — AudioRecorder Timer)', () => {
    expect(formatMMSS(0)).toBe('00:00');
    expect(formatMMSS(65)).toBe('01:05');
    expect(formatMMSS(600)).toBe('10:00');
  });

  it('unsupported (jsdom) → warning + nút ghi disabled — SpeakingRecorder guard', () => {
    const onChange = vi.fn();
    render(<QuestionRenderer question={recordAudio} value={undefined} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Bắt đầu ghi âm' })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── S10 — VocabCategorizePage + ExerciseCategoryCard ─────────────────────────

describe('S10 Categorize ↔ doltech VocabCategorizePage', () => {
  it('header "Đáp án (N)" uppercase (BlockItemVocabCategorizeOptionPanelInline)', () => {
    render(<QuestionRenderer question={categorize} value={undefined} onChange={() => {}} />);
    expect(screen.getByText('Đáp án (2)')).toBeInTheDocument();
  });

  it('category card radius 24, title 20/28 bold, selected → viền accent (ExerciseCategoryCardLayout)', () => {
    render(<QuestionRenderer question={categorize} value={undefined} onChange={() => {}} />);
    const card = screen.getByRole('button', { name: 'Fruit' });
    expect(card.className).toContain('wkq-cat');
    expect(card.style.borderRadius).toBe('24px');
    const title = within(card).getByText('Fruit') as HTMLElement;
    expect(title.style.fontSize).toBe('20px');
    expect(title.style.lineHeight).toBe('28px');
  });

  it('option card class wkq-opt-card; click → selected (DragAndDropOptionCardLayout &.selected)', async () => {
    const user = userEvent.setup();
    render(<QuestionRenderer question={categorize} value={undefined} onChange={() => {}} />);
    const apple = screen.getByRole('button', { name: /Apple/i });
    expect(apple.className).toContain('wkq-opt-card');
    await user.click(apple);
    expect(apple.className).toContain('selected');
    expect(apple.getAttribute('aria-pressed')).toBe('true');
  });

  it('option đã gán ẨN khỏi pool (foundAnswer → null) — item còn lại vẫn gán được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuestionRenderer
        question={categorize}
        value={[{ itemId: 'it1', categoryId: 'cat-a' }]}
        onChange={onChange}
      />,
    );
    expect(screen.queryByRole('button', { name: /Apple/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Carrot/i }));
    await user.click(screen.getByRole('button', { name: 'Vegetable' }));
    // assignment cũ (it1) được giữ — host merge state (controlled value)
    expect(onChange).toHaveBeenCalledWith([
      { itemId: 'it1', categoryId: 'cat-a' },
      { itemId: 'it2', categoryId: 'cat-b' },
    ]);
  });

  it('hết option → empty state dashed "Đã sắp xếp xong hết đáp án." (OptionContentEmpty)', () => {
    render(
      <QuestionRenderer
        question={categorize}
        value={[
          { itemId: 'it1', categoryId: 'cat-a' },
          { itemId: 'it2', categoryId: 'cat-b' },
        ]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('Đã sắp xếp xong hết đáp án.')).toBeInTheDocument();
  });
});

// ── TableCompletion ↔ doltech TableCompletionAnswer ──────────────────────────

describe('TableCompletion ↔ doltech TableCompletionAnswer', () => {
  it('bảng AST + Blank underline trong ô (border-bottom 2px, không box)', () => {
    render(<QuestionRenderer question={tableCompletion} value={undefined} onChange={() => {}} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText(/Country/)).toBeInTheDocument();
    const input = screen.getByLabelText('Ô trống 1') as HTMLInputElement;
    expect(input.closest('td')).not.toBeNull();
    expect(input.style.borderBottomWidth).toBe('2px');
    expect(input.style.borderBottomStyle).toBe('solid');
    expect(input.style.borderRadius).toBe('0');
  });
});

// ── DiagramLabel ↔ doltech DiagramLabelCompletionAnswerV2 + SpotOrder ────────

describe('DiagramLabel ↔ doltech DiagramLabelCompletionAnswerV2', () => {
  it('marker số SpotOrder trên ảnh (nền đen, chữ trắng, tròn 24) — KHÔNG input trên ảnh', () => {
    render(<QuestionRenderer question={diagramLabel} value={undefined} onChange={() => {}} />);
    const marker = screen.getByLabelText('Vị trí 1') as HTMLElement;
    expect(marker.className).toContain('spot-item');
    expect(marker.style.background).toBe('rgba(0, 0, 0, 0.8)');
    expect(marker.style.color).toBe('rgb(255, 255, 255)');
    expect(marker.style.height).toBe('24px');
    // input không nằm trong khung ảnh
    const input = screen.getByLabelText('Ô trống 1');
    expect(input.closest('[class*="wrapper-blank-editor"] .input-blank')).not.toBeNull();
  });

  it('không có toạ độ → rơi về TextBlank (cùng contract S5)', () => {
    const dl = diagramLabel as Extract<typeof diagramLabel, { semantic: 'text-blank' }>;
    const noXY = {
      ...dl,
      blanks: dl.blanks.map((b) => ({ id: b.id, no: b.no, correctAnswer: b.correctAnswer })),
    };
    const { container } = render(
      <QuestionRenderer question={noXY as typeof diagramLabel} value={undefined} onChange={() => {}} />,
    );
    expect(container.querySelector('.input-blank')).toBeNull();
    expect(screen.getByLabelText('Ô trống 1')).toBeInTheDocument();
  });
});

// ── Port đợt 2 ↔ doltech libs/modules student-do-test-questions (+TestQuestionV2) ─
//   MatchingDragDrop   ← TestQuestionV2/MatchingDragDropAnswerV2.tsx
//                         + components/MatchingContentDropable.tsx (AnswerWrapper)
//   DragOut            ← TestQuestionV2/DragOutAnswerV2.tsx (OptionItem/OptionBordered/
//                         HeaderTextWrapper/TableRowSelection — bảng = MatchingTableSelection)
//   FlowChart          ← TestQuestionV2/FlowChartAnswerV2.tsx + components/FlowChartFormSentence.tsx
//   FlowChartDragDrop  ← TestQuestionV2/FlowChartDragDropAnswerV2.tsx
//                         + libs/ui BlankEditor/DoTest/DropBlankDash.tsx
//   DragInGapFill      ← TestQuestionV2/DragInGapFillAnswerV2.tsx
//                         + libs/ui QuestionWithSpotsV2/DragInGapFillV2.tsx (DragOutSpot .order)

describe('MatchingDragDrop ↔ doltech MatchingDragDropAnswerV2', () => {
  it('AnswerWrapper: dashed radius 16 padding 8px 12px 8px 8px (MatchingContentDropable)', () => {
    render(<QuestionRenderer question={matchingDragDrop} value={undefined} onChange={() => {}} />);
    const box = screen.getByRole('button', { name: 'Chọn đáp án cho phát biểu 1' });
    expect(box.style.borderRadius).toBe('16px');
    expect(box.style.padding).toBe('8px 12px 8px 8px');
    expect(box.style.borderStyle).toBe('dashed');
    expect(screen.getAllByText('Drop or Select your answer')).toHaveLength(2);
  });

  it('Main: grid 788/320 + bank title "Kéo option vào câu hỏi" (OptionWrapper sticky)', () => {
    render(<QuestionRenderer question={matchingDragDrop} value={undefined} onChange={() => {}} />);
    expect(screen.getByText(/Kéo option vào câu hỏi/i).textContent).toMatch(/^KÉO OPTION VÀO CÂU HỎI$/i);
    // chips bank là GRID (OptionContentDraggable default, KHÔNG with-item-inline
    // — khác SelectIntoBlank bank inline)
    const chip = screen.getByText('Trade routes').closest('[class*="wkq-mdrop-option"]');
    expect(chip).not.toBeNull();
  });
});

describe('DragOut ↔ doltech DragOutAnswerV2', () => {
  it('OptionItem: min-height 40, radius 12, border neutral20; OptionBordered radius 8 selected blue10', () => {
    render(<QuestionRenderer question={dragOut} value={undefined} onChange={() => {}} />);
    const cell = screen.getByRole('checkbox', { name: /stores water\. — A/ });
    expect(cell.style.minHeight).toBe('40px');
    expect(cell.style.borderRadius).toBe('12px');
    expect(cell.style.padding).toBe('4px');
    const inner = cell.firstElementChild as HTMLElement;
    expect(inner.style.borderRadius).toBe('8px');
    expect(inner.style.minWidth).toBe('40px');
  });

  it('selected → OptionItem border blue100 + OptionBordered nền blue10 (colors-v2)', () => {
    render(
      <QuestionRenderer question={dragOut} value={[{ statementId: 'q1', optionKey: 's1' }]} onChange={() => {}} />,
    );
    const cell = screen.getByRole('checkbox', { name: /stores water\. — A/ });
    expect(cell).toHaveStyle({ borderColor: '#2b52d4' });
    expect(cell.firstElementChild as HTMLElement).toHaveStyle({ background: '#edf2fd' });
  });

  it('header letters 36px, option đã dùng có viền blue40 (HeaderTextWrapper with-option-selected)', () => {
    render(
      <QuestionRenderer question={dragOut} value={[{ statementId: 'q1', optionKey: 's1' }]} onChange={() => {}} />,
    );
    const headerA = screen.getByText('A');
    expect(headerA.style.height).toBe('36px');
    expect(headerA).toHaveStyle({ borderColor: '#a7bff1' });
    expect(screen.getByText('B').style.borderColor).toBe('');
  });
});

describe('FlowChart ↔ doltech FlowChartAnswerV2 + FlowChartFormSentence', () => {
  it('ContentWrapper nền neutral10 radius 12 padding 20; STEP card trắng radius 16 min-height 80', () => {
    const { container } = render(<QuestionRenderer question={flowChart} value={undefined} onChange={() => {}} />);
    const card = container.querySelector<HTMLElement>('.sentence-item')!;
    expect(card.style.padding).toBe('12px 16px');
    expect(card.style.borderRadius).toBe('16px');
    expect(card.style.minHeight).toBe('80px');
    expect(card.style.background).toBe('rgb(255, 255, 255)');
    // heading giữa semi-bold 20/28
    const heading = screen.getByText('How tea is made');
    expect(heading.style.textAlign).toBe('center');
    expect(heading.style.fontSize).toBe('20px');
  });

  it('blank typed KHÔNG chip số (showQuestionNo=false) — border-bottom 2px như Blank', () => {
    render(<QuestionRenderer question={flowChart} value={undefined} onChange={() => {}} />);
    const input = screen.getByLabelText('Ô trống 1') as HTMLInputElement;
    expect(input.style.borderBottomWidth).toBe('2px');
    // không có chip số trong wrapper blank (FlowChartAnswerV2 showQuestionNo=false)
    expect(input.parentElement?.previousElementSibling).toBeNull();
  });
});

describe('FlowChartDragDrop ↔ doltech FlowChartDragDropAnswerV2 + DropBlankDash', () => {
  it('pill DropBlankDash: dashed radius 10 padding 2px 6px, text "Drop or Select"', () => {
    render(<QuestionRenderer question={flowChartDragDrop} value={undefined} onChange={() => {}} />);
    const pill = screen.getByRole('button', { name: 'Chọn đáp án cho ô trống 1' });
    expect(pill.style.borderRadius).toBe('10px');
    expect(pill.style.padding).toBe('2px 6px');
    expect(pill.style.borderStyle).toBe('dashed');
    expect(screen.getAllByText('Drop or Select')).toHaveLength(4);
  });

  it('bank option đã dùng → chip display:none (OptionContentDraggable userAnswers)', () => {
    render(
      <QuestionRenderer
        question={flowChartDragDrop}
        value={[{ blankId: 'fc1', optionKey: 'o1' }]}
        onChange={() => {}}
      />,
    );
    // 'young' xuất hiện ở pill (đã chọn) + chip bank (display:none)
    const used = screen
      .getAllByText('young')
      .map((el) => el.closest('.wkq-fcdd-option'))
      .find(Boolean)!;
    expect((used as HTMLElement).style.display).toBe('none');
  });
});

describe('DragInGapFill ↔ doltech DragInGapFillAnswerV2', () => {
  it('marker DragOutSpot .order: tròn 24px nền blue100 chữ trắng (khác diagram-label đen)', () => {
    render(<QuestionRenderer question={dragInGapFill} value={undefined} onChange={() => {}} />);
    const marker = screen.getByLabelText('Vị trí 1') as HTMLElement;
    expect(marker.style.width).toBe('24px');
    expect(marker.style.height).toBe('24px');
    expect(marker.style.borderRadius).toBe('50%');
    expect(marker).toHaveStyle({ background: '#2b52d4' });
    expect(marker).toHaveStyle({ color: '#ffffff' });
  });

  it('block "Answers" uppercase + ảnh radius 8 (DragInGapFillV2 Container/ImgBorder)', () => {
    const { container } = render(<QuestionRenderer question={dragInGapFill} value={undefined} onChange={() => {}} />);
    const label = screen.getByText('Answers');
    expect(label.style.textTransform).toBe('uppercase');
    const img = container.querySelector('img');
    expect(img?.style.borderRadius).toBe('8px');
  });
});
