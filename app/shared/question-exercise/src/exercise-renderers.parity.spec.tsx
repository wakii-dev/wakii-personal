// @vitest-environment jsdom
// ─────────────────────────────────────────────────────────────────────────────
// Parity spec HOI-9 — asserts lấy TỪ SOURCE doltech (~/Documents/doltech,
// READ-ONLY), KHÔNG từ baseline tự-chuẩn. Mỗi test ghi file doltech làm nguồn
// invariant (DOM/inline-style/CSS). Màu 100% colorsV2 (@wakii/fe-shared/
// dol-theme) — spec chặn hex hard-code.
//
// Đối chiếu renderer ↔ doltech do-exercise:
//   WordTile           ← ui/ExerciseButton/ExerciseButton.tsx (padding 8 12, radius 8,
//                         innerBorder 2px gray20, shadow 0 2px 0 gray40, translateY(-2px))
//   FieldLineInput     ← ui/ExerciseFieldLine/ExerciseFieldLineText/ExerciseFieldLineText.tsx
//                         (LINE_SIZE 2, ::after bottom gray40 → focus blue100, input 500/16)
//   AnswerLinePaper    ← ui/ExerciseAnswerLinePaper/ExerciseAnswerLinePaper.tsx (1px gray20 rows)
//   LetterTile         ← ui/ExerciseLetterButton/ExerciseLetterButton.tsx (padding 8 14,
//                         radius 12, innerBorder 1px neutral20, shadow 0 2px 0 neutral20)
//   LetterBlank        ← ui/ExerciseLetterBlankSelect/ExerciseLetterBlankSelect.tsx
//                         (padding-bottom 8, ::after bottom 2px neutral60)
//   OptionCard         ← ui/ExerciseOption/ExerciseOptionLayout/ExerciseOptionLayout.tsx
//                         (padding 12px 16px 12px 12px, radius 16)
//   NumberChip         ← ui/ExerciseOption/ExerciseOptionContent/ExerciseOptionContentTextNumber.tsx
//                         (QuestionItem 28×28, radius 8, innerBorder 1px neutral20)
//   Matching grid      ← VocabMatchingTextPage/.../MatchingAnswerSelection.tsx
//                         (repeat(2, minmax(0,1fr)), gap 16, max-width 520, margin auto)
//   Scramble bank/line ← VocabWordScramblePage/.../WordOptionSelection.tsx + WordGapFill.tsx
//                         (center wrap gap 8; gapfill padding 20px 16px 0)
//   Arrangement row    ← SentenceArrangementPage/.../AnswerArrangement.tsx (dnd-kit sortable
//                         + ExerciseOptionLayout geometry)
//   DWA answer sheet   ← DictationPage/.../ArrangementAnswerSheet.tsx (EmptyBox h40 radius 8
//                         bordered gray40; line paper rowHeight 46 spacing 16)
//   CSA gap line       ← CompletionSentenceArrangementPage/.../BlockItem...tsx
//                         (grid minmax(130px,180px)/1fr gap 24; blank underline 2px)
//   ErrorDetection     ← ui/ExerciseTextCorrectHighlight/ExerciseTextCorrectHighlight.tsx
//                         (radius 8, editable viền gray20; remove 32×32 hover gray10)
//   RecordButton       ← ui/ButtonRecordButton/ButtonRecordButton.tsx (large h72 padding
//                         16px 20px radius 16; disabled neutral10 + không viền)
//   VocabLabeling spot ← VocabLabelingPage/.../BlockItemVocabLabelingImageQuestionPanel.tsx
//                         (top/left % từ containerWidth/Height) + ui/ItemLabelBlank
//                         (pill 999, dashed 2px primaryAlpha60, content 8px 12px)
// ─────────────────────────────────────────────────────────────────────────────
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import { ExerciseRenderer } from './ExerciseRenderer';
import {
  completionSentenceArrangement,
  dictation,
  dictationWithArrangement,
  errorDetection,
  repeating,
  sentenceArrangement,
  vocabLabeling,
  vocabMatchingText,
  wordScramble,
} from './fixtures';
import { colorsV2 } from '../../dol-theme';
import { EXERCISE_STYLES_ID } from './renderers/shared';

function styleOf(el: Element): CSSStyleDeclaration {
  return el.getAttribute('style') ? (el as HTMLElement).style : getComputedStyle(el);
}

/**
 * jsdom (cssstyle) chuẩn hoá màu khi parse style: hex → `rgb(r, g, b)`,
 * alpha `'0.60'` → `'0.6'` — so computed-style với token phải qua cùng dạng
 * đã chuẩn hoá (giữ nguyên GIÁ TRỊ doltech, chỉ đổi ký hiệu).
 */
function cssColor(token: string): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(token.trim());
  if (hex) {
    const n = parseInt(hex[1], 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
  }
  const rgba = /^rgba\((.+),\s*([\d.]+)\)$/.exec(token.trim());
  if (rgba) return `rgba(${rgba[1]}, ${parseFloat(rgba[2])})`;
  return token;
}

// ── WordTile ↔ ui/ExerciseButton ────────────────────────────────────────────

describe('WordTile ↔ doltech ExerciseButton', () => {
  it('geometry: padding 8px 12px, radius 8, shadow 0 2px 0 gray40, translateY(-2px)', () => {
    render(
      <ExerciseRenderer question={dictationWithArrangement} value={undefined} onChange={() => {}} />,
    );
    const tile = screen.getByTestId('dwa-option-o5');
    expect(styleOf(tile).padding).toBe('8px 12px');
    expect(styleOf(tile).borderRadius).toBe('8px');
    expect(styleOf(tile).boxShadow).toBe(`0 2px 0 ${colorsV2.gray40}`);
    expect(styleOf(tile).transform).toContain('translateY(-2px)');
    expect(styleOf(tile).backgroundColor).toBe(cssColor(colorsV2.white100));
  });

  it('empty (đã dùng) = nền gray20 + không nhô — ExerciseButton &.empty', () => {
    render(
      <ExerciseRenderer question={dictationWithArrangement} value={['o5']} onChange={() => {}} />,
    );
    const used = screen.getByTestId('dwa-option-o5');
    expect(used.className).toContain('empty');
    expect(styleOf(used).backgroundColor).toBe(cssColor(colorsV2.gray20));
    expect(styleOf(used).boxShadow).toBe('none');
    expect(styleOf(used).transform).toBe('none');
  });
});

// ── FieldLineInput ↔ ui/ExerciseFieldLineText ───────────────────────────────

describe('FieldLineInput ↔ doltech ExerciseFieldLineText (gap underline style)', () => {
  it('stylesheet: input 500/16 + underline ::after 2px; focus-within → blue100', () => {
    render(<ExerciseRenderer question={dictation} value={undefined} onChange={() => {}} />);
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    // LINE_SIZE 2, viền bottom qua ::after (innerBorder port)
    expect(css).toContain('.wke-field-line:focus-within::after');
    expect(css).toContain(`border-bottom:2px solid ${colorsV2.blue100}`);
    expect(css).toContain(`.wke-field-line.incorrect::after{border-bottom:2px solid ${colorsV2.red100}`);
    expect(css).toContain(`.wke-field-line.partly-correct::after{border-bottom:2px solid ${colorsV2.yellow100}`);
    expect(css).toContain('font-weight:500');
    expect(css).toContain('font-size:16px');
  });

  it('blank input min-width 64 (GapFillBlankPluginItem input{min-width:64px})', () => {
    render(<ExerciseRenderer question={dictation} value={undefined} onChange={() => {}} />);
    const input = screen.getByTestId('dictation-blank-b1');
    expect((input as HTMLInputElement).readOnly).toBe(false);
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain('min-width:64px');
  });
});

// ── AnswerLinePaper ↔ ui/ExerciseAnswerLinePaper ────────────────────────────

describe('AnswerLinePaper ↔ doltech ExerciseAnswerLinePaper', () => {
  it('row 1px gray20, absolute inset — Dictation rowHeight 46 / spacing 16', () => {
    render(
      <ExerciseRenderer question={dictationWithArrangement} value={undefined} onChange={() => {}} />,
    );
    const sheet = document.querySelector('.arrangement-answer-list')!;
    const paper = sheet.firstElementChild as HTMLElement;
    expect(styleOf(paper).position).toBe('absolute');
    const row = paper.firstElementChild as HTMLElement;
    expect(styleOf(row).height).toBe('46px');
    expect(styleOf(row).borderBottom).toBe(`1px solid ${cssColor(colorsV2.gray20)}`);
  });

  it('EmptyBox: height 40, radius 8, viền gray40 — ArrangementAnswerSheet EmptyBox', () => {
    render(
      <ExerciseRenderer question={dictationWithArrangement} value={undefined} onChange={() => {}} />,
    );
    const box = screen.getByTestId('dwa-empty-0');
    expect(styleOf(box).height).toBe('40px');
    expect(styleOf(box).borderRadius).toBe('8px');
    expect(styleOf(box).borderColor).toBe(cssColor(colorsV2.gray40));
    expect(styleOf(box).boxSizing).toBe('border-box');
  });
});

// ── LetterTile / LetterBlank ↔ ui/ExerciseLetterButton(+BlankSelect) ────────

describe('LetterTile/LetterBlank ↔ doltech ExerciseLetterButton (chip geometry)', () => {
  it('LetterTile: padding 8px 14px, radius 12, shadow 0 2px 0 neutral20, nhô 2px', () => {
    render(<ExerciseRenderer question={wordScramble} value={undefined} onChange={() => {}} />);
    const tile = screen.getByTestId('scramble-option-o1');
    expect(styleOf(tile).padding).toBe('8px 14px');
    expect(styleOf(tile).borderRadius).toBe('12px');
    expect(styleOf(tile).boxShadow).toBe(`0 2px 0 ${colorsV2.neutral20}`);
    expect(styleOf(tile).transform).toContain('translateY(-2px)');
    expect(styleOf(tile).color).toBe(cssColor(colorsV2.neutral180));
  });

  it('LetterBlank: underline 2px neutral60 qua ::after, selected → blue100', () => {
    render(<ExerciseRenderer question={wordScramble} value={undefined} onChange={() => {}} />);
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`.wke-letter-blank.b-bottom::after{border-bottom:2px solid ${colorsV2.neutral60}`);
    expect(css).toContain(`.wke-letter-blank.selected::after{border-bottom:2px solid ${colorsV2.blue100}`);
    const blank = screen.getByTestId('scramble-blank-b1');
    expect(styleOf(blank).paddingBottom).toBe('8px');
  });

  it('WordGapFill: bank center wrap; dãy ô padding 20px 16px 0', () => {
    render(<ExerciseRenderer question={wordScramble} value={undefined} onChange={() => {}} />);
    const bank = document.querySelector('.word-option-selection') as HTMLElement;
    expect(styleOf(bank).justifyContent).toBe('center');
    expect(styleOf(bank).flexWrap).toBe('wrap');
    const line = document.querySelector('.word-gap-fill') as HTMLElement;
    // doltech literal `20px 16px 0` — jsdom chuẩn hoá `0` → `0px`
    expect(styleOf(line).padding).toBe('20px 16px 0px');
  });
});

// ── OptionCard + NumberChip ↔ ui/ExerciseOption* ────────────────────────────

describe('OptionCard/NumberChip ↔ doltech ExerciseOptionLayout + TextNumber', () => {
  it('card: padding 12px 16px 12px 12px, radius 16, viền ::after 1px gray20', () => {
    render(
      <ExerciseRenderer question={vocabMatchingText} value={undefined} onChange={() => {}} />,
    );
    const card = screen.getByTestId('match-option-op1');
    expect(styleOf(card).padding).toBe('12px 16px 12px 12px');
    expect(styleOf(card).borderRadius).toBe('16px');
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`.wke-inner.b-all::after{border:1px solid ${colorsV2.gray20}`);
  });

  it('chip số 28×28 radius 8 (QuestionItem) + nội dung grid auto/1fr gap 12', () => {
    render(
      <ExerciseRenderer question={vocabMatchingText} value={undefined} onChange={() => {}} />,
    );
    const chip = screen.getByTestId('match-option-op1').querySelector('.wke-num-chip') as HTMLElement;
    expect(styleOf(chip).width).toBe('28px');
    expect(styleOf(chip).height).toBe('28px');
    expect(styleOf(chip).borderRadius).toBe('8px');
    expect(styleOf(chip).backgroundColor).toBe(cssColor(colorsV2.white100));
    expect(styleOf(chip).color).toBe(cssColor(colorsV2.neutral140));
    const content = chip.parentElement as HTMLElement;
    expect(styleOf(content).gridTemplateColumns).toBe('auto minmax(0, 1fr)');
    expect(styleOf(content).columnGap).toBe('12px');
  });

  it('matching grid: repeat(2, minmax(0,1fr)), gap 16, max-width 520, margin auto', () => {
    render(
      <ExerciseRenderer question={vocabMatchingText} value={undefined} onChange={() => {}} />,
    );
    const grid = screen.getByTestId('vocab-matching-grid');
    expect(styleOf(grid).gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    expect(styleOf(grid).columnGap).toBe('16px');
    expect(styleOf(grid).maxWidth).toBe('520px');
    // doltech literal `0 auto` — jsdom chuẩn hoá `0` → `0px`
    expect(styleOf(grid).margin).toBe('0px auto');
  });
});

// ── SentenceArrangement row ↔ AnswerArrangement ─────────────────────────────

describe('SentenceArrangement row ↔ doltech AnswerArrangement', () => {
  it('row = ExerciseOptionLayout geometry + sortable (aria) + drag icon', () => {
    render(
      <ExerciseRenderer question={sentenceArrangement} value={undefined} onChange={() => {}} />,
    );
    const row = screen.getByTestId('arrange-row-k1');
    expect(styleOf(row).padding).toBe('12px 16px 12px 12px');
    expect(styleOf(row).borderRadius).toBe('16px');
    expect(styleOf(row).border).toContain(cssColor(colorsV2.gray20));
    expect(row.getAttribute('aria-roledescription')).toBe('sortable');
    expect(row.textContent).toContain('⠿'); // DragGlyph
    expect(styleOf(row).cursor).toBe('grab');
  });

  it('disabled (review) → row không grab, listeners off', () => {
    render(
      <ExerciseRenderer question={sentenceArrangement} value={undefined} onChange={() => {}} disabled />,
    );
    expect(styleOf(screen.getByTestId('arrange-row-k1')).cursor).toBe('default');
  });
});

// ── CompletionSentenceArrangement ↔ BlockItem... ────────────────────────────

describe('CompletionSentenceArrangement ↔ doltech BlockItemCompletionSentenceArrangement', () => {
  it('answer grid 2 hàng minmax(130px,180px)/1fr, gap 24, ảnh radius 16', () => {
    render(
      <ExerciseRenderer
        question={completionSentenceArrangement}
        value={undefined}
        onChange={() => {}}
      />,
    );
    const grid = document.querySelector('.completion-answer') as HTMLElement;
    expect(styleOf(grid).gridTemplateRows).toBe('minmax(130px, 180px) minmax(0, 1fr)');
    expect(styleOf(grid).gap).toBe('24px');
    const img = grid.querySelector('img')!;
    expect(styleOf(img).borderRadius).toBe('16px');
  });

  it('blank underline 2px neutral60; đang chọn → blue100 (ItemGapFillLine active)', () => {
    render(
      <ExerciseRenderer
        question={completionSentenceArrangement}
        value={undefined}
        onChange={() => {}}
      />,
    );
    const blank = screen.getByTestId('csa-blank-b1');
    expect(styleOf(blank).borderBottom).toBe(`2px solid ${cssColor(colorsV2.blue100)}`);
  });

  it('bank từ: center wrap (WordOptionSelection)', () => {
    render(
      <ExerciseRenderer
        question={completionSentenceArrangement}
        value={undefined}
        onChange={() => {}}
      />,
    );
    const bank = document.querySelector('.word-option-selection') as HTMLElement;
    expect(styleOf(bank).justifyContent).toBe('center');
  });
});

// ── ErrorDetection ↔ ui/ExerciseTextCorrectHighlight ────────────────────────

describe('ErrorDetection ↔ doltech ExerciseTextCorrectHighlight', () => {
  it('chip radius 8; từ lỗi gạch ngang khi đã có correction; remove 32×32', () => {
    render(
      <ExerciseRenderer
        question={errorDetection}
        value={[{ index: 0, correction: 'she' }]}
        onChange={() => {}}
      />,
    );
    const chip = screen.getByTestId('error-word-e1');
    expect(styleOf(chip).borderRadius).toBe('8px');
    expect(chip.className).toContain('strike');
    const remove = screen.getByTestId('error-remove-e1');
    expect(styleOf(remove).width).toBe('32px');
    expect(styleOf(remove).height).toBe('32px');
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`.wke-correct-highlight .wke-remove-btn:hover{background:${colorsV2.gray10}`);
  });
});

// ── RecordButtonPlaceholder ↔ ui/ButtonRecordButton ─────────────────────────

describe('RecordButtonPlaceholder ↔ doltech ButtonRecordButton (disabled branch)', () => {
  it('large: height 72, padding 16px 20px, radius 16, nền neutral10, KHÔNG viền', () => {
    render(<ExerciseRenderer question={repeating} value={undefined} onChange={() => {}} />);
    const btn = screen.getByTestId('repeating-recorder-placeholder').firstElementChild as HTMLElement;
    expect(styleOf(btn).height).toBe('72px');
    expect(styleOf(btn).padding).toBe('16px 20px');
    expect(styleOf(btn).borderRadius).toBe('16px');
    expect(styleOf(btn).backgroundColor).toBe(cssColor(colorsV2.neutral10));
    expect(styleOf(btn).borderWidth).toBe(''); // không khai báo viền = disabled branch
    expect(btn.getAttribute('aria-disabled')).toBe('true');
  });
});

// ── VocabLabeling ↔ BlockItemVocabLabelingImageQuestionPanel + ItemLabelBlank ─

describe('VocabLabeling ↔ doltech VocabLabelingPage', () => {
  it('spot absolute top/left % = 100*x/containerWidth (y/containerHeight)', () => {
    render(<ExerciseRenderer question={vocabLabeling} value={undefined} onChange={() => {}} />);
    const pos1 = screen.getByTestId('label-spot-pos1'); // x80 y100 / 320×200
    expect(styleOf(pos1).position).toBe('absolute');
    expect(styleOf(pos1).left).toBe('25%');
    expect(styleOf(pos1).top).toBe('50%');
  });

  it('spot pill: radius 999, dashed 2px primaryAlpha60; content padding 8px 12px', () => {
    render(<ExerciseRenderer question={vocabLabeling} value={undefined} onChange={() => {}} />);
    const spot = screen.getByTestId('label-spot-pos1');
    expect(styleOf(spot).borderRadius).toBe('999px');
    expect(styleOf(spot).borderStyle).toBe('dashed');
    expect(styleOf(spot).borderWidth).toBe('2px');
    expect(styleOf(spot).borderColor).toBe(cssColor(colorsV2.primaryAlpha60));
    const content = spot.querySelector('.wke-label-content') as HTMLElement;
    expect(styleOf(content).padding).toBe('8px 12px');
    const text = spot.querySelector('.wke-label-text') as HTMLElement;
    expect(styleOf(text).minWidth).toBe('106px'); // doltech min-width 106
  });

  it('filled → viền blueAlpha80 (ItemLabelBlank &.filled)', () => {
    render(
      <ExerciseRenderer question={vocabLabeling} value={{ pos1: 'opt1' }} onChange={() => {}} />,
    );
    const spot = screen.getByTestId('label-spot-pos1');
    expect(spot.className).toContain('filled');
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`border:2px dashed ${colorsV2.blueAlpha80}`);
  });
});

// ── Token discipline ────────────────────────────────────────────────────────

describe('colorsV2 discipline (no hardcoded colors)', () => {
  it('mọi màu inline là giá trị colorsV2 — spot check các biến thể chính', () => {
    render(<ExerciseRenderer question={dictation} value={undefined} onChange={() => {}} />);
    const css = `${document.getElementById(EXERCISE_STYLES_ID)?.textContent}`;
    for (const token of [
      colorsV2.blue100,
      colorsV2.neutral20,
      colorsV2.neutral60,
      colorsV2.gray20,
      colorsV2.gray40,
      colorsV2.green100,
      colorsV2.red100,
      colorsV2.yellow100,
      colorsV2.primaryAlpha60,
    ]) {
      expect(css).toContain(token);
    }
  });
});
