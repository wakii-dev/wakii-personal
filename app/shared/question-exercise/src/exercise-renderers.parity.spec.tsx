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
// ── batch 2 (audio-family) ──────────────────────────────────────────────────
//   SpeakerMini        ← ui/ButtonSpeakerMiniWithLimit/ButtonSpeakerMiniWithLimit.tsx
//                         (padding 6, radius 10, bg blue100; disabled gray10/gray80)
//   AudioButtonBlue    ← libs/ui Media/AudioButtonBlueStyleAnimate.tsx (92px: 92×92
//                         radius 28, padding 16, bg blue100, shadow `0 4px 0 <đậm>` —
//                         doltech raw hex #154f80 → token gần nhất blue140, translateY(-4px))
//   AudioButtonMedium  ← shared/ui/AudioButtonMedium/AudioButtonMedium.tsx (padding
//                         8px 16px 8px 14px, radius 16, gap 8, shadow `0 4px 0 0 blue140`)
//   MultiQuestionAudio ← shared/ui/ExerciseMultiQuestionAudio.tsx (radius 16 viền
//                         neutral40 shadow `0 2px 0 0 neutral20`; block padding
//                         16px 32px gap 20; AudioButton 40×40)
//   OrderChip          ← ui/ExerciseOption/ExerciseOptionContent/ExerciseOptionNumber.tsx
//                         (QuestionItem 32×32 radius 8 nền neutral10 chữ neutral140)
//   WordButton         ← ui/ExerciseWordButton/ExerciseWordButton.tsx (padding 8 12,
//                         radius 16, innerBorder 1px neutral20, shadow `0 2px 0 neutral20`,
//                         translateY(-2px); empty nền neutral20)
//   EmptyWordBox       ← DictationSentenceMainIdeaPage/.../MainIdeaAnswerSheet.tsx
//                         (EmptyBox h48 radius 16 viền neutral40, width = textWidth + 2×20)
//   LetterButtonBlank  ← ui/ExerciseLetterButtonBlank/ExerciseLetterButtonBlank.tsx
//                         (default padding 4px 14px min 18×40 chữ 24/32; small min-height 32
//                         chữ 20/24; underline bottom qua ::after — active 2px blue100)
//   TextInputBox       ← VocabListeningCompletionPage/.../VocabAnswerTextArea.tsx +
//                         VocabIllustratedListeningTextAreaPage/...TextInput (320×52
//                         radius 16 innerBorder neutral20; textarea 600/18-24 center)
//   ConversationBubble ← ui/ItemConversationBubbleLayout/ItemConversationBubbleLayout.tsx
//                         (padding 16px 20px, radius 20, viền neutral40, minWidth 300)
//   CueCard            ← shared/ui/CueCard/CuecardContainer.tsx (card rotate -1.2deg
//                         radius 24 viền neutral40 shadow neutralShadowToBot3; content
//                         padding 16px 20px 20px radius 16 dashed neutral20)
//   ImageWrapper       ← shared/ui/ImageWrapper/ImageWrapper.tsx (max-width 500 padding 8
//                         radius 24 dashed neutral40 shadow neutralShadowToBot5; img radius 16)
//   ImageLargeWithAudio← shared/ui/ImageLargeWithAudio/ImageLargeWithAudio.tsx (container
//                         min-width 140 max-width 520 margin 0 auto; img max-height 390 radius 16)
//   Conversation cover ← ConversationPage/.../BlockItemConversationTitleCover.tsx
//                         (cover 175×175 radius 32; title ExerciseH2 800/24-32)
//   DoSpeakingLarge    ← ui/ButtonDoSpeakingLarge/ButtonDoSpeakingLargeRecorder.tsx
//                         (h72 padding 16px 20px radius 12; disabled neutral10 không viền)
// ── batch 3 (dictation-MC / listening / matching / note-completion) ─────────
//   AudioBubbleAvatar  ← ui/ExerciseAudioBubbleAvatar.tsx + ExerciseSpeechBubble
//                         AvatarLayout.tsx (align flex-end pb32; bubble trắng r16
//                         viền neutral40; BubbleAudio padding 16px 24px, 2 nút
//                         40×40 blue100 divider 1px neutral20 gap 16)
//   BlankAnswerText    ← ui/ExerciseTextBlankText.tsx (EmptyBox 61×24; answered
//                         pb4 + ::after bottom 2px neutral40, filled blue100)
//   BlankSelectBox     ← ui/ExerciseTextBlankSelection.tsx (container padding
//                         0 10px; EmptyBox 89×48; active ::after blue100;
//                         AnsweredBlock pb6)
//   AudioWordLine      ← ui/ItemAudioGapFillLine.tsx (line-height 28, child ml8
//                         :not(:first-child):not(.punctuation); loa 24)
//   WritingTextArea    ← DictationWithTextAreaPage .../WritingTextContent.tsx
//                         (min-height 164 padding 20px 24px radius 12 innerBorder
//                         1px gray40; TextAreaContentSimple textarea 500/16-24)
//   AudioPlayerFull    ← shared/ui/ExerciseAudioFull.tsx (grid auto 1fr auto
//                         colGap 12 padding 8px 12px bg gray10 viền gray20 r8;
//                         time medium/12-20 gray100)
//   FieldDropdown      ← ui/ExerciseFieldDropdown/ExerciseFieldDropdownText.tsx
//                         (DropdownAction grid 1fr auto colGap 12 padding
//                         12px 12px 12px 16px radius 8 innerBorder 1px gray20;
//                         placeholder "Chọn đáp án" black40)
//   LineConnector      ← shared/ui/LineConnector.tsx (svg 92×12, circle r5.25
//                         trắng viền currentColor + dashed 4 2)
//   ProcessTag         ← MiniMentalModalPage/ui/ProcessTag.tsx (padding 8px 16px
//                         radius 12 neutral10/neutral120; in-progress blue10)
//   OptionTextImageContent ← ui/ExerciseOption/.../ExerciseOptionContentTextImage
//                         .tsx (số tròn 28×28 radius 32 gray20/black70 → selected
//                         blue100; img aspect 4/3 radius 4)
//   ListeningTest chip ← BlockItemListeningTestAnswer.tsx (QuestionNumber 28×28
//                         radius 8 black80 → answered blue100; questionText
//                         bold/20-28 ml14; options gap 16; divider space 32)
//   MatchingInfo row   ← OptionTextShortDesktop.tsx (grid 176px 92px 1fr
//                         column-gap 48) + MatchingAnswerTextShort.tsx
//                         (OptionSection wrap gap 12 / AnswerSection space 24)
//   MiniMentalModal    ← IntroCategoryItem.tsx (tag blue10 padding 8px 14px r16;
//                         grid 3 cột gap 28) + BlockItemAnswer Layout (2 cột
//                         columnGap 20 rowGap 8)
//   NoteCompletion     ← FormTypeSentences.tsx (OrderNumber min-width 16 black40,
//                         Sentence gap 6) + BlockListFullQuestionForms.tsx
//                         ("Đoạn N" medium/14-20 black60 + ExerciseH2)
// ── batch 4 (completion family / predicting / simplify / vocab) ─────────────
//   PredictFlowItem    ← PredictingAnswersFullQuestionPage/.../PredictFlowFull
//                         QuestionMatchingItem.tsx (grid auto 60px 1fr colGap 20;
//                         chip tròn 28×28 radius 32 neutral20/black70 → filled
//                         blue100; connector 60) + BlockItem...Image (viền
//                         neutral20 r12 p12)
//   SingleAnswerInput  ← SingleAnswerGapFillPage/.../WritingTextContent.tsx
//                         (container p14/16 r16 innerBorder neutral20; input
//                         600/18-24 "Nhập nội dung"; ≥744 max-width 320) +
//                         BlockItem (rows minmax(130px,180px)/1fr gap 32)
//   SentenceBuilding   ← SentenceBuildingPage/.../ArrangementAnswerSheet.tsx
//                         (min-height 124 innerBorder top gray20; paper
//                         rowHeight 62; Answer p16/6) + CharacterSpeech (grid
//                         auto/1fr; bubble p16px 20px)
//   ConnectionPick     ← ui/ExerciseOptionPick/ExerciseOptionPick.tsx (grid
//                         auto/1fr colGap 16; chip tròn 24×24 gray20/black70;
//                         Options wrap gap 8)
//   VocabSpot          ← VocabSpotPage/.../BlockItemVocabSpotAnswer.tsx (x% =
//                         100x/containerWidth) + ui/ItemHotspotBlankSpot.tsx
//                         (p4 dashed 2px primaryAlpha60; content 44 white60
//                         → selected blueAlpha80/blue100)
//   AnswerHint         ← CompletionWithoutHintPage/...AnswerHint.tsx (label
//                         semi-bold/16-24 black40; pill p12/16 black5 r8)
//   CompletionSGF      ← CompletionSentenceGapFillPage/.../BlockItem...
//                         Answer.tsx (min-height 108 p14/16 r16 viền neutral20)
//   ConversationUser   ← CompletionConversationMultipleChoicePage/.../
//                         ConversationSpeakerUser.tsx (bubble phải blue10
//                         viền blue60; Answer min-width 120) + AnswerSelection
//                         (grid 1 cột gap 12 padding 60px 0 40px)
//   OptionAudioNumber  ← ui/ExerciseOption/ExerciseOptionContent/
//                         ExerciseOptionContentAudioNumber.tsx (chip 28×28 r8
//                         grid auto/1fr colGap 12; wave p2px 20px 2px 12px) +
//                         AnswerSelection (minmax(304px, max-content) center)
// ─────────────────────────────────────────────────────────────────────────────
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ExerciseRenderer } from './ExerciseRenderer';
import {
  completionConversationMultipleChoice,
  completionSentenceArrangement,
  completionSentenceGapFill,
  completionWithGivenLetters,
  completionWithHint,
  completionWithoutHint,
  connectionReading,
  conversation,
  dictation,
  dictationConnectionAndRelationship,
  dictationGapFillMultipleChoice,
  dictationGapFillSelection,
  dictationSentenceMainIdea,
  dictationSentenceMultipleChoice,
  dictationWithArrangement,
  dictationWithTextArea,
  dictationWordMultipleChoice,
  errorDetection,
  listeningTest,
  matchingInfo,
  miniMentalModal,
  multipleChoice,
  noteCompletionByParagraphSentences,
  noteCompletionFullQuestion,
  predictingAnswersFullQuestion,
  repeating,
  repeatingSimple,
  sentenceArrangement,
  sentenceBuilding,
  singleAnswerGapFill,
  speakingMiniMockCueCard,
  speakingMiniMockImage,
  vocabIllustratedListeningTextArea,
  vocabLabeling,
  vocabListeningAndGapFill,
  vocabListeningCompletion,
  vocabListeningCompletionTextArea,
  vocabMatchingText,
  vocabSpot,
  vocabWordMultipleChoiceAudio,
  wordScramble,
} from './fixtures';
import { colorsV2, shadows } from '../../dol-theme';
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

  it('batch 2: stylesheet có token của rule mới (speak-icon hover, word-chip, letter-blank-btn, text-input placeholder, audio playing)', () => {
    render(<ExerciseRenderer question={dictation} value={undefined} onChange={() => {}} />);
    const css = `${document.getElementById(EXERCISE_STYLES_ID)?.textContent}`;
    // ItemExerciseSpeakIconPlaybackIcon hover brightness
    expect(css).toContain('.wke-speak-icon:hover:not(.disabled){filter:brightness(1.2);}');
    // ExerciseWordButton status (hover shadow neutral40, empty nền neutral20)
    expect(css).toContain(`.wke-word-chip:hover:not(.empty):not(.readonly):not(.selected){background:${colorsV2.neutral5}`);
    expect(css).toContain(`.wke-word-chip.empty{transform:none;box-shadow:none;background:${colorsV2.neutral20}`);
    // ExerciseLetterButtonBlank underline (::after bottom)
    expect(css).toContain(`.wke-letter-blank-btn.active::after{border-bottom:2px solid ${colorsV2.blue100}`);
    expect(css).toContain(`.wke-letter-blank-btn:hover:not(.readonly):not(.empty):not(.active):not(.disabled)::after{border-bottom:2px solid ${colorsV2.blue40}`);
    // TextAreaContentSimple placeholder + correct/incorrect
    expect(css).toContain(`color:${colorsV2.inputColorTextColorInputTextPlaceHolder}`);
    expect(css).toContain(`.wke-text-input.correct::after{border:1px solid ${colorsV2.green40};}`);
    // AudioButtonMedium playing innerBorder 2px blue140
    expect(css).toContain(`.wke-audio-btn-medium.playing::after{border:2px solid ${colorsV2.blue140};}`);
    // ExerciseTextWord underline dashed gray20 + active blue100
    expect(css).toContain(`.wke-conversation-word.underline{border-bottom:2px dashed ${colorsV2.gray20};}`);
    expect(css).toContain('.wke-speak-icon');
  });
});

// ═══ batch 2 (audio-family) parity anchors ═══════════════════════════════════

describe('SpeakerMiniButton ↔ doltech ButtonSpeakerMiniWithLimit', () => {
  it('padding 6, radius 10, nền blue100 chữ trắng; hết lượt → gray10/gray80 disabled', async () => {
    await renderAndClickSpeakerTwice();
    const exhausted = screen.getAllByTestId('wke-speaker-mini')[0];
    expect(styleOf(exhausted).padding).toBe('6px');
    expect(styleOf(exhausted).borderRadius).toBe('10px');
    expect(styleOf(exhausted).backgroundColor).toBe(cssColor(colorsV2.gray10));
    expect(styleOf(exhausted).color).toBe(cssColor(colorsV2.gray80));
  });

  it('còn lượt → nền blue100 (doltech Container background-color)', () => {
    render(<ExerciseRenderer question={vocabListeningAndGapFill} value={undefined} onChange={() => {}} />);
    const speaker = screen.getAllByTestId('wke-speaker-mini')[0];
    expect(styleOf(speaker).backgroundColor).toBe(cssColor(colorsV2.blue100));
    expect(styleOf(speaker).color).toBe(cssColor(colorsV2.white100));
    expect(styleOf(speaker).gap).toBe('4px');
  });
});

/** helper: render + click speaker 2 lần (hết lượt). */
async function renderAndClickSpeakerTwice() {
  const user = userEvent.setup();
  render(<ExerciseRenderer question={vocabListeningAndGapFill} value={undefined} onChange={() => {}} />);
  await user.click(screen.getAllByTestId('wke-speaker-mini')[0]);
  await user.click(screen.getAllByTestId('wke-speaker-mini')[0]);
  return { user };
}

describe('AudioButtonBlue ↔ doltech AudioButtonBlueStyleAnimate (92px)', () => {
  it('92×92 radius 28, padding 16, nền blue100, shadow 0 4px 0 blue140, translateY(-4px)', () => {
    render(<ExerciseRenderer question={vocabListeningCompletion} value={undefined} onChange={() => {}} />);
    const btn = screen.getByTestId('wke-audio-button-blue');
    expect(styleOf(btn).width).toBe('92px');
    expect(styleOf(btn).height).toBe('92px');
    expect(styleOf(btn).minWidth).toBe('92px');
    expect(styleOf(btn).borderRadius).toBe('28px');
    expect(styleOf(btn).padding).toBe('16px');
    expect(styleOf(btn).backgroundColor).toBe(cssColor(colorsV2.blue100));
    expect(styleOf(btn).color).toBe(cssColor(colorsV2.white100));
    // doltech raw hex #154f80 (ngoài colorsV2) → token gần nhất blue140
    expect(styleOf(btn).boxShadow).toBe(`0 4px 0 ${colorsV2.blue140}`);
    expect(styleOf(btn).transform).toContain('translateY(-4px)');
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain('.wke-audio-btn-blue:active{box-shadow:none;transform:translateY(0) translateZ(0);}');
  });
});

describe('AudioButtonMedium ↔ doltech AudioButtonMedium', () => {
  it('padding 8px 16px 8px 14px, radius 16, gap 8, shadow `0 4px 0 0 blue140`, translateY(-4px)', () => {
    render(
      <ExerciseRenderer question={vocabIllustratedListeningTextArea} value={undefined} onChange={() => {}} />,
    );
    const btn = screen.getByTestId('image-audio-button');
    expect(styleOf(btn).padding).toBe('8px 16px 8px 14px');
    expect(styleOf(btn).borderRadius).toBe('16px');
    expect(styleOf(btn).gap).toBe('8px');
    expect(styleOf(btn).backgroundColor).toBe(cssColor(colorsV2.blue100));
    expect(styleOf(btn).boxShadow).toBe(`0 4px 0 0 ${colorsV2.blue140}`);
    expect(styleOf(btn).transform).toContain('translateY(-4px)');
  });
});

describe('ImageLargeWithAudio ↔ doltech ImageLargeWithAudio', () => {
  it('container min-width 140 max-width 520 margin auto; img max-height 390 radius 16', () => {
    render(
      <ExerciseRenderer question={vocabIllustratedListeningTextArea} value={undefined} onChange={() => {}} />,
    );
    const container = screen.getByTestId('vil-image-audio');
    expect(styleOf(container).minWidth).toBe('140px');
    expect(styleOf(container).maxWidth).toBe('520px');
    expect(styleOf(container).margin).toBe('0px auto');
    const img = container.querySelector('img')!;
    expect(styleOf(img).maxHeight).toBe('390px');
    expect(styleOf(img).borderRadius).toBe('16px');
    expect(styleOf(img).objectFit).toBe('contain');
  });
});

describe('MultiQuestionAudio ↔ doltech ExerciseMultiQuestionAudio', () => {
  it('container radius 16 viền neutral40 shadow `0 2px 0 0 neutral20`; block padding 16px 32px gap 20', () => {
    render(
      <ExerciseRenderer question={dictationConnectionAndRelationship} value={undefined} onChange={() => {}} />,
    );
    const container = screen.getByTestId('dcar-multi-audio');
    expect(styleOf(container).borderRadius).toBe('16px');
    expect(styleOf(container).borderColor).toBe(cssColor(colorsV2.neutral40));
    expect(styleOf(container).boxShadow).toBe(`0 2px 0 0 ${colorsV2.neutral20}`);
    const block = container.firstElementChild as HTMLElement;
    expect(styleOf(block).padding).toBe('16px 32px');
    expect(styleOf(block).gap).toBe('20px');
    // nút 40×40 thường + chậm (Normal/SlowAudioAnimate) — 2 audio × 2 nút
    const normal = screen.getAllByTestId('wke-audio-normal')[0];
    expect(styleOf(normal).width).toBe('40px');
    expect(styleOf(normal).height).toBe('40px');
    expect(styleOf(normal).color).toBe(cssColor(colorsV2.blue100));
    expect(screen.getAllByTestId('wke-audio-slow')).toHaveLength(2);
  });
});

describe('OrderChip ↔ doltech ExerciseOptionNumber', () => {
  it('chip số mục 32×32 radius 8 nền neutral10 chữ neutral140', () => {
    render(<ExerciseRenderer question={vocabListeningAndGapFill} value={undefined} onChange={() => {}} />);
    const chip = document.querySelector('.option-number') as HTMLElement;
    expect(styleOf(chip).width).toBe('32px');
    expect(styleOf(chip).height).toBe('32px');
    expect(styleOf(chip).borderRadius).toBe('8px');
    expect(styleOf(chip).backgroundColor).toBe(cssColor(colorsV2.neutral10));
    expect(styleOf(chip).color).toBe(cssColor(colorsV2.neutral140));
  });
});

describe('WordButton/EmptyWordBox ↔ doltech ExerciseWordButton + MainIdeaAnswerSheet EmptyBox', () => {
  it('WordButton: radius 16, shadow `0 2px 0 neutral20`, translateY(-2px); empty nền neutral20', () => {
    render(
      <ExerciseRenderer question={dictationSentenceMainIdea} value={['k3']} onChange={() => {}} />,
    );
    const filled = screen.getByTestId('main-idea-filled-k3');
    expect(styleOf(filled).borderRadius).toBe('16px');
    expect(styleOf(filled).boxShadow).toBe(`0 2px 0 ${colorsV2.neutral20}`);
    expect(styleOf(filled).transform).toContain('translateY(-2px)');
    const empty = screen.getByTestId('main-idea-empty-k1');
    expect(styleOf(empty).borderColor).toBe(cssColor(colorsV2.neutral40));
  });

  it('EmptyBox: height 48 radius 16 viền 1px neutral40, width = text + 2×20', () => {
    render(
      <ExerciseRenderer question={dictationSentenceMainIdea} value={undefined} onChange={() => {}} />,
    );
    const box = screen.getByTestId('main-idea-empty-k1');
    expect(styleOf(box).height).toBe('48px');
    expect(styleOf(box).borderRadius).toBe('16px');
    expect(styleOf(box).borderColor).toBe(cssColor(colorsV2.neutral40));
    expect(styleOf(box).boxSizing).toBe('border-box');
    // kẻ dòng rowHeight 54 / spacing 16 (MainIdeaAnswerSheet props)
    const sheet = document.querySelector('.main-idea-answer-sheet')!;
    const paper = sheet.firstElementChild as HTMLElement;
    const row = paper.firstElementChild as HTMLElement;
    expect(styleOf(row).height).toBe('54px');
    // answer list columnGap 16 / rowGap 8, answer paddingBottom 6
    const list = document.querySelector('.main-idea-answer-list') as HTMLElement;
    expect(styleOf(list).columnGap).toBe('16px');
    expect(styleOf(list).rowGap).toBe('8px');
    const answer = list.querySelector('.main-idea-answer') as HTMLElement;
    expect(styleOf(answer).paddingBottom).toBe('6px');
  });

  it('bank word-selection center wrap gap 8 (MainIdeaWordSelection)', () => {
    render(
      <ExerciseRenderer question={dictationSentenceMainIdea} value={undefined} onChange={() => {}} />,
    );
    const bank = document.querySelector('.main-idea-word-selection') as HTMLElement;
    expect(styleOf(bank).justifyContent).toBe('center');
    expect(styleOf(bank).flexWrap).toBe('wrap');
    expect(styleOf(bank).gap).toBe('8px');
  });
});

describe('LetterButtonBlank ↔ doltech ExerciseLetterButtonBlank (small)', () => {
  it('small: min-height 32, chữ 20/24 weight 800 uppercase; underline active 2px blue100 (::after rule)', () => {
    render(<ExerciseRenderer question={vocabListeningCompletion} value={undefined} onChange={() => {}} />);
    const blank = screen.getByTestId('vlc-blank-b1');
    expect(blank.className).toContain('small');
    const text = blank.querySelector('.letter-button-text') as HTMLElement;
    expect(styleOf(text).minHeight).toBe('32px');
    expect(styleOf(text).fontSize).toBe('20px');
    expect(styleOf(text).fontWeight).toBe('800');
    expect(styleOf(text).textTransform).toBe('uppercase');
    // TEXT mở sẵn → disabled (doltech branch non-BLANK)
    const literal = screen.getByTestId('vlc-word-l1');
    expect(literal.className).toContain('disabled');
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`.wke-letter-blank-btn.active::after{border-bottom:2px solid ${colorsV2.blue100}`);
  });
});

describe('TextInputBox ↔ doltech VocabAnswerTextArea / TextAreaAnswer TextInput', () => {
  it('320×52 radius 16 nền trắng; textarea 600/18-24 centered (stylesheet)', () => {
    render(
      <ExerciseRenderer question={vocabListeningCompletionTextArea} value={undefined} onChange={() => {}} />,
    );
    const box = screen.getByTestId('vlc-text-area');
    expect(styleOf(box).width).toBe('320px');
    expect(styleOf(box).minHeight).toBe('52px');
    expect(styleOf(box).borderRadius).toBe('16px');
    expect(styleOf(box).backgroundColor).toBe(cssColor(colorsV2.white100));
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain('.wke-text-input textarea{font-family:Nunito,sans-serif;font-weight:600;font-size:18px;line-height:24px;text-align:center;');
    expect(css).toContain('resize:none');
  });
});

describe('ConversationBubble/BubbleAvatar/cover ↔ doltech conversation UI', () => {
  it('bubble: padding 16px 20px, radius 20, viền neutral40, minWidth 300, maxWidth 70%', () => {
    render(
      <ExerciseRenderer question={conversation} value={undefined} onChange={() => {}} disabled />,
    );
    const bubble = document.querySelector('.item-conversation-bubble-layout') as HTMLElement;
    expect(styleOf(bubble).padding).toBe('16px 20px');
    expect(styleOf(bubble).borderRadius).toBe('20px');
    expect(styleOf(bubble).borderColor).toBe(cssColor(colorsV2.neutral40));
    expect(styleOf(bubble).minWidth).toBe('300px');
    expect(styleOf(bubble).maxWidth).toBe('70%');
  });

  it('cover 175×175 radius 32 (BlockItemConversationTitleCover); avatar pill 48', () => {
    render(
      <ExerciseRenderer question={conversation} value={undefined} onChange={() => {}} disabled />,
    );
    const cover = screen.getByTestId('conversation-card').querySelector('img')!;
    expect(styleOf(cover).width).toBe('175px');
    expect(styleOf(cover).height).toBe('175px');
    expect(styleOf(cover).borderRadius).toBe('32px');
    const avatar = document.querySelector('.item-conversation-image-bubble-avatar img') as HTMLElement;
    expect(styleOf(avatar).borderRadius).toBe('999px');
  });
});

describe('CueCard ↔ doltech CuecardContainer', () => {
  it('card radius 24 rotate -1.2deg shadow neutralShadowToBot3; content dashed neutral20 padding 16px 20px 20px', () => {
    render(
      <ExerciseRenderer question={speakingMiniMockCueCard} value={undefined} onChange={() => {}} />,
    );
    const card = screen.getByTestId('mini-mock-cue-card');
    expect(styleOf(card).borderRadius).toBe('24px');
    expect(styleOf(card).transform).toContain('rotate(-1.2deg)');
    expect(styleOf(card).boxShadow).toBe(shadows.neutralShadowToBot3);
    expect(styleOf(card).borderColor).toBe(cssColor(colorsV2.neutral40));
    const content = card.querySelector('.card-content') as HTMLElement;
    expect(styleOf(content).padding).toBe('16px 20px 20px');
    expect(styleOf(content).borderRadius).toBe('16px');
    expect(styleOf(content).borderStyle).toBe('dashed');
    expect(styleOf(content).borderColor).toBe(cssColor(colorsV2.neutral20));
  });
});

describe('ImageWrapper ↔ doltech ImageWrapper (mini-mock image)', () => {
  it('max-width 500 padding 8 radius 24 dashed neutral40 shadow neutralShadowToBot5; img radius 16', () => {
    render(
      <ExerciseRenderer question={speakingMiniMockImage} value={undefined} onChange={() => {}} />,
    );
    const wrapper = screen.getByTestId('mini-mock-image-wrapper');
    expect(styleOf(wrapper).maxWidth).toBe('500px');
    expect(styleOf(wrapper).padding).toBe('8px');
    expect(styleOf(wrapper).borderRadius).toBe('24px');
    expect(styleOf(wrapper).borderStyle).toBe('dashed');
    expect(styleOf(wrapper).borderColor).toBe(cssColor(colorsV2.neutral40));
    expect(styleOf(wrapper).boxShadow).toBe(shadows.neutralShadowToBot5);
    const img = wrapper.querySelector('img')!;
    expect(styleOf(img).borderRadius).toBe('16px');
    // layout ≥744: 480px | 1fr, column-gap 68, row-gap 20 (AnswerAreaLayout)
    const layout = document.querySelector('.content-layout') as HTMLElement;
    expect(styleOf(layout).gridTemplateColumns).toBe('480px minmax(0, 1fr)');
    expect(styleOf(layout).columnGap).toBe('68px');
    expect(styleOf(layout).rowGap).toBe('20px');
  });
});

describe('RepeatingSimple bubble ↔ doltech ExerciseSpeechBubbleAvatarLayout', () => {
  it('content card radius 16 viền neutral40; BubbleContent padding 16px 20px; bubble phải (align flex-end)', () => {
    render(<ExerciseRenderer question={repeatingSimple} value={undefined} onChange={() => {}} />);
    const speech = screen.getByTestId('repeating-simple-speech');
    expect(styleOf(speech).alignItems).toBe('flex-end');
    const card = speech.querySelector('.item-conversation-bubble-layout')?.nextSibling as HTMLElement
      ?? (screen.getByTestId('repeating-simple-line').parentElement?.parentElement as HTMLElement);
    expect(styleOf(card).borderRadius).toBe('16px');
    expect(styleOf(card).borderColor).toBe(cssColor(colorsV2.neutral40));
    const bubbleContent = screen.getByTestId('repeating-simple-line').parentElement as HTMLElement;
    expect(styleOf(bubbleContent).padding).toBe('16px 20px');
  });
});

describe('RecordButtonPlaceholder do-speaking ↔ doltech ButtonDoSpeakingLargeRecorder (disabled)', () => {
  it('radius 12 (khác record 16); vẫn height 72 padding 16px 20px nền neutral10', () => {
    render(
      <ExerciseRenderer question={speakingMiniMockCueCard} value={undefined} onChange={() => {}} />,
    );
    const btn = screen.getByTestId('mini-mock-cue-card-recorder-placeholder')
      .firstElementChild as HTMLElement;
    expect(styleOf(btn).height).toBe('72px');
    expect(styleOf(btn).padding).toBe('16px 20px');
    expect(styleOf(btn).borderRadius).toBe('12px');
    expect(styleOf(btn).backgroundColor).toBe(cssColor(colorsV2.neutral10));
    expect(styleOf(btn).borderWidth).toBe('');
    expect(btn.getAttribute('aria-disabled')).toBe('true');
  });
});

describe('ConversationLine ↔ doltech ItemConversationLine + ExerciseTextWord', () => {
  it('line inline line-height 28; word cách 6px (trừ đầu); punct không margin-left', () => {
    render(
      <ExerciseRenderer question={conversation} value={undefined} onChange={() => {}} disabled />,
    );
    const line = screen.getByTestId('conversation-line-s1');
    expect(styleOf(line).lineHeight).toBe('28px');
    const words = line.querySelectorAll('.line-word');
    expect(words.length).toBeGreaterThan(2);
    // word đầu không margin-left; word kế 6px
    expect(styleOf(words[0]).marginLeft).toBe('0px');
    expect(styleOf(words[1]).marginLeft).toBe('6px');
    // punctuation KHÔNG margin-left (doltech :not(.punctuation))
    const punct = line.querySelector('.line-word.punctuation') as HTMLElement;
    expect(punct).not.toBeNull();
    expect(styleOf(punct).marginLeft).toBe('');
    // word có meaning → underline dashed gray20 (rule) — class anchor
    const hinted = line.querySelector('.wke-conversation-word.underline') as HTMLElement;
    expect(hinted).not.toBeNull();
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`.wke-conversation-word.underline{border-bottom:2px dashed ${colorsV2.gray20};}`);
  });
});

// ═══ batch 3 (dictation-MC / listening / matching / note-completion) ═════════

describe('AudioBubbleAvatar ↔ doltech ExerciseAudioBubbleAvatar + SpeechBubbleAvatarLayout', () => {
  it('container align flex-end pb32; bubble trắng r16 viền neutral40; BubbleAudio padding 16px 24px gap 16, nút 40×40 blue100', () => {
    render(
      <ExerciseRenderer question={dictationSentenceMultipleChoice} value={undefined} onChange={() => {}} />,
    );
    const container = screen.getByTestId('dsmc-audio-bubble');
    expect(styleOf(container).alignItems).toBe('flex-end');
    expect(styleOf(container).paddingBottom).toBe('32px');
    const bubble = container.querySelector('.exercise-audio-bubble-avatar > div') as HTMLElement;
    expect(styleOf(bubble).backgroundColor).toBe(cssColor(colorsV2.white100));
    expect(styleOf(bubble).borderRadius).toBe('16px');
    expect(styleOf(bubble).borderColor).toBe(cssColor(colorsV2.neutral40));
    const audioRow = bubble.firstElementChild as HTMLElement;
    expect(styleOf(audioRow).padding).toBe('16px 24px');
    expect(styleOf(audioRow).gap).toBe('16px');
    const normal = screen.getByTestId('dsmc-audio-bubble-normal');
    expect(styleOf(normal).width).toBe('40px');
    expect(styleOf(normal).height).toBe('40px');
    expect(styleOf(normal).color).toBe(cssColor(colorsV2.blue100));
    const divider = audioRow.children[1] as HTMLElement;
    expect(styleOf(divider).width).toBe('1px');
    expect(styleOf(divider).backgroundColor).toBe(cssColor(colorsV2.neutral20));
  });

  it('AnswerSelection (sentence-mc): grid minmax(0,1fr) gap 12 paddingTop 40', () => {
    render(
      <ExerciseRenderer question={dictationSentenceMultipleChoice} value={undefined} onChange={() => {}} />,
    );
    const grid = screen.getByTestId('dsmc-grid');
    expect(styleOf(grid).gridTemplateColumns).toBe('minmax(0, 1fr)');
    expect(styleOf(grid).gap).toBe('12px');
    expect(styleOf(grid).paddingTop).toBe('40px');
  });
});

describe('DictationWordMultipleChoice AnswerSelection ↔ doltech type-styles audioStyles', () => {
  it('grid repeat(2, minmax(0,1fr)) gap 12 (≥744); AudioButtonBlue 92px', () => {
    render(
      <ExerciseRenderer question={dictationWordMultipleChoice} value={undefined} onChange={() => {}} />,
    );
    const grid = screen.getByTestId('dwmc-grid');
    expect(styleOf(grid).gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    expect(styleOf(grid).gap).toBe('12px');
    const audio = screen.getByTestId('wke-audio-button-blue');
    expect(styleOf(audio).width).toBe('92px');
    expect(styleOf(audio).height).toBe('92px');
  });
});

describe('BlankAnswerText ↔ doltech ExerciseTextBlankText (dictation-gap-fill-multiple-choice)', () => {
  it('empty → EmptyBox 61×24 + viền bottom 2px (::after rule); bubble line loa 24 + word ml8', () => {
    render(
      <ExerciseRenderer question={dictationGapFillMultipleChoice} value={undefined} onChange={() => {}} />,
    );
    const blank = screen.getByTestId('dgfm-blank-b1');
    const box = blank.firstElementChild as HTMLElement;
    expect(styleOf(box).width).toBe('61px');
    expect(styleOf(box).height).toBe('24px');
    expect(blank.className).toContain('b-2-bottom');
    // ItemAudioGapFillMultipleChoiceLine — line-height 28, word kế margin-left 8
    const line = screen.getByTestId('dgfm-audio-bubble').querySelector('.line-word')?.parentElement as HTMLElement;
    expect(styleOf(line).lineHeight).toBe('28px');
    const words = line.querySelectorAll('.line-word');
    expect(styleOf(words[0]).marginLeft).toBe('0px');
    expect(styleOf(words[1]).marginLeft).toBe('8px');
    const speak = line.querySelector('button[aria-label="Phát audio câu"]') as HTMLElement;
    expect(styleOf(speak).width).toBe('24px');
  });

  it('answered → text medium/18-24 blue100 + pb4 (::after bottom 2px neutral40 qua class b-2-bottom)', () => {
    render(
      <ExerciseRenderer question={dictationGapFillMultipleChoice} value="o1" onChange={() => {}} />,
    );
    const blank = screen.getByTestId('dgfm-blank-b1');
    expect(blank.className).toContain('filled');
    expect(styleOf(blank).paddingBottom).toBe('4px');
    expect(styleOf(blank).color).toBe(cssColor(colorsV2.blue100));
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`.wke-blank-answer.filled{color:${colorsV2.blue100};}`);
  });
});

describe('BlankSelectBox ↔ doltech ExerciseTextBlankSelection (dictation-gap-fill-selection)', () => {
  it('container padding 0 10px; EmptyBox 89×48; active ::after bottom 2px blue100; answered pb6', () => {
    render(
      <ExerciseRenderer question={dictationGapFillSelection} value={{ b1: 'o1' }} onChange={() => {}} />,
    );
    const empty = screen.getByTestId('dgfs-blank-b2');
    expect(styleOf(empty).padding).toBe('0px 10px');
    const box = empty.firstElementChild!.firstElementChild as HTMLElement;
    expect(styleOf(box).width).toBe('89px');
    expect(styleOf(box).height).toBe('48px');
    const answered = screen.getByTestId('dgfs-blank-b1');
    expect(styleOf(answered.firstElementChild as HTMLElement).paddingBottom).toBe('6px');
    // active qua bấm ô trống → rule stylesheet
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain(`.wke-blank-select.active::after{border-bottom:2px solid ${colorsV2.blue100};}`);
  });

  it('bank WordOptionSelection — paddingTop 32 center wrap gap 8', () => {
    render(
      <ExerciseRenderer question={dictationGapFillSelection} value={undefined} onChange={() => {}} />,
    );
    const bank = screen.getByTestId('dgfs-bank');
    expect(styleOf(bank).paddingTop).toBe('32px');
    expect(styleOf(bank).justifyContent).toBe('center');
    expect(styleOf(bank).flexWrap).toBe('wrap');
    expect(styleOf(bank).gap).toBe('8px');
    // Answer paddingBottom 32 (BlockItemDictationGapFillSelectionAnswer)
    const answer = bank.previousElementSibling as HTMLElement;
    expect(styleOf(answer).paddingBottom).toBe('32px');
  });
});

describe('WritingTextArea ↔ doltech WritingTextContent + TextAreaContentSimple', () => {
  it('min-height 164 padding 20px 24px radius 12 viền gray40 (::after); textarea 500/16-24 rows 5', () => {
    render(
      <ExerciseRenderer question={dictationWithTextArea} value={undefined} onChange={() => {}} />,
    );
    const area = screen.getByTestId('dwta-writing-text-area');
    expect(styleOf(area).minHeight).toBe('164px');
    expect(styleOf(area).padding).toBe('20px 24px');
    expect(styleOf(area).borderRadius).toBe('12px');
    const textarea = area.querySelector('textarea')!;
    expect(textarea.getAttribute('rows')).toBe('5');
    expect(textarea).toHaveAttribute('placeholder', 'Nhập câu viết lại bằng tiếng Anh');
    const css = document.getElementById(EXERCISE_STYLES_ID)?.textContent ?? '';
    expect(css).toContain('.wke-writing-text textarea{font-weight:500;font-size:16px;line-height:24px;');
  });
});

describe('AudioPlayerFull ↔ doltech ExerciseAudioFull', () => {
  it('container grid auto/1fr/auto colGap 12 padding 8px 12px bg gray10 viền gray20 r8; time gray100', () => {
    render(<ExerciseRenderer question={listeningTest} value={undefined} onChange={() => {}} />);
    const player = screen.getByTestId('listening-test-audio-full');
    expect(styleOf(player).gridTemplateColumns).toBe('auto minmax(0, 1fr) auto');
    expect(styleOf(player).columnGap).toBe('12px');
    expect(styleOf(player).padding).toBe('8px 12px');
    expect(styleOf(player).backgroundColor).toBe(cssColor(colorsV2.gray10));
    expect(styleOf(player).borderRadius).toBe('8px');
    expect(styleOf(player).borderColor).toBe(cssColor(colorsV2.gray20));
  });

  it('QuestionNumber 28×28 radius 8 black80 → answered blue100; questionText bold/20-28 ml14; options gap 16; divider space 32', () => {
    render(
      <ExerciseRenderer question={listeningTest} value={{ 'q1:a1': 'a1' }} onChange={() => {}} />,
    );
    const chip = screen.getByTestId('listening-test-item-q1').querySelector('.question-number') as HTMLElement;
    expect(styleOf(chip).width).toBe('28px');
    expect(styleOf(chip).height).toBe('28px');
    expect(styleOf(chip).borderRadius).toBe('8px');
    expect(styleOf(chip).backgroundColor).toBe(cssColor(colorsV2.blue100));
    const chipIdle = screen.getByTestId('listening-test-item-q2').querySelector('.question-number') as HTMLElement;
    expect(styleOf(chipIdle).backgroundColor).toBe(cssColor(colorsV2.black80));
    const text = chip.nextElementSibling as HTMLElement;
    expect(styleOf(text).fontSize).toBe('20px');
    expect(styleOf(text).fontWeight).toBe('700');
    expect(styleOf(text).marginLeft).toBe('14px');
    const options = screen.getByTestId('listening-test-item-q1').querySelector('.test-options') as HTMLElement;
    expect(styleOf(options).gap).toBe('16px');
    expect(styleOf(options).gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    // BlockListListeningTestAnswers — LineDivider 1px neutral20 space 32
    const item = screen.getByTestId('listening-test-item-q1');
    const divider = item.nextElementSibling as HTMLElement;
    expect(divider.tagName).toBe('HR');
    expect(styleOf(divider).borderTopColor).toBe(cssColor(colorsV2.neutral20));
  });
});

describe('FieldDropdown/LineConnector ↔ doltech ExerciseFieldDropdownText + LineConnector', () => {
  it('trigger padding 12px 12px 12px 16px radius 8 grid 1fr/auto colGap 12; filled → class + connector blue100', () => {
    render(<ExerciseRenderer question={matchingInfo} value={{ s1: 'm1' }} onChange={() => {}} />);
    const dropdown = screen.getByTestId('matching-info-dropdown-s1');
    expect(styleOf(dropdown).padding).toBe('12px 12px 12px 16px');
    expect(styleOf(dropdown).borderRadius).toBe('8px');
    expect(styleOf(dropdown).gridTemplateColumns).toBe('minmax(0, 1fr) auto');
    expect(styleOf(dropdown).columnGap).toBe('12px');
    // filled (đã chọn) → class + select hiển thị value
    expect(dropdown.className).toContain('filled');
    const select = screen.getByTestId('matching-info-dropdown-s1-select') as HTMLSelectElement;
    expect(select.value).toBe('m1');
    // LineConnector 92×12 dashed — filled → blue100, empty → gray40
    const row = screen.getByTestId('matching-info-question-s1');
    const svg = row.querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe('92');
    expect(svg.getAttribute('height')).toBe('12');
    expect(svg.querySelector('line')?.getAttribute('stroke-dasharray')).toBe('4 2');
    const rowEmpty = screen.getByTestId('matching-info-question-s2');
    expect((rowEmpty.querySelector('svg') as SVGElement).style.color).toBe(cssColor(colorsV2.gray40));
    expect((svg as SVGElement).style.color).toBe(cssColor(colorsV2.blue100));
  });

  it('OptionTextShortDesktop — hàng grid 176px 92px 1fr column-gap 48; OptionSection wrap gap 12 / AnswerSection space 24', () => {
    render(<ExerciseRenderer question={matchingInfo} value={undefined} onChange={() => {}} />);
    const row = screen.getByTestId('matching-info-question-s1');
    expect(styleOf(row).gridTemplateColumns).toBe('176px 92px minmax(0, 1fr)');
    expect(styleOf(row).columnGap).toBe('48px');
    const options = screen.getByTestId('matching-info-options');
    expect(styleOf(options).flexWrap).toBe('wrap');
    expect(styleOf(options).gap).toBe('12px');
    const questions = screen.getByTestId('matching-info-questions');
    expect(styleOf(questions).gap).toBe('24px');
    expect(styleOf(questions).paddingTop).toBe('24px');
  });
});

describe('ProcessTag ↔ doltech MiniMentalModalPage/ui/ProcessTag', () => {
  it('padding 8px 16px radius 12 neutral10/neutral120; in-progress blue10/blue100; grid answer columnGap 20 rowGap 8', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ExerciseRenderer question={miniMentalModal} value={undefined} onChange={() => {}} />,
    );
    // Intro — ExerciseH1 + IntroCategoryItem (tag blue10 padding 8px 14px radius 16; grid 3 cột gap 28)
    const categories = screen.getByTestId('mini-mental-categories');
    expect(styleOf(categories).gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
    expect(styleOf(categories).gap).toBe('28px');
    const tag = categories.querySelector('.result-item-with-answer > span') as HTMLElement;
    expect(styleOf(tag).padding).toBe('8px 14px');
    expect(styleOf(tag).backgroundColor).toBe(cssColor(colorsV2.blue10));
    expect(styleOf(tag).borderRadius).toBe('16px');
    await user.click(screen.getByTestId('mini-mental-modal-continue'));
    rerender(
      <ExerciseRenderer question={miniMentalModal} value={{ 'cat1:c1': 'c1' }} onChange={() => {}} />,
    );
    const process = screen.getByTestId('mini-mental-modal-process-tag');
    expect(process).toHaveTextContent('1 / 2');
    expect(process.className).toContain('in-progress');
    expect(styleOf(process).padding).toBe('8px 16px');
    expect(styleOf(process).borderRadius).toBe('12px');
    expect(styleOf(process).backgroundColor).toBe(cssColor(colorsV2.blue10));
    expect(styleOf(process).color).toBe(cssColor(colorsV2.blue100));
    const answerGrid = screen.getByTestId('mini-mental-modal-answers').firstElementChild as HTMLElement;
    expect(styleOf(answerGrid).gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    expect(styleOf(answerGrid).columnGap).toBe('20px');
    expect(styleOf(answerGrid).rowGap).toBe('8px');
  });
});

describe('MultipleChoice AnswerSelection ↔ doltech type-styles (text short/image)', () => {
  it('TEXT SHORT — grid repeat(2, minmax(0,1fr)) gap 12; IMAGE — 3 cột + số tròn 28×28 radius 32 gray20 + img radius 4', () => {
    const { unmount } = render(
      <ExerciseRenderer question={multipleChoice} value={undefined} onChange={() => {}} />,
    );
    const grid = screen.getByTestId('multiple-choice-grid');
    expect(styleOf(grid).gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    expect(styleOf(grid).gap).toBe('12px');
    unmount();
    const imageMc = {
      ...multipleChoice,
      answerType: 'image' as const,
      options: multipleChoice.options.map((o, i) => ({
        ...o,
        image: { path: `img-${i}.svg`, name: o.value },
      })),
    };
    render(<ExerciseRenderer question={imageMc} value={undefined} onChange={() => {}} />);
    const imageGrid = screen.getByTestId('multiple-choice-grid');
    expect(styleOf(imageGrid).gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
    const chip = document.querySelector('.wke-num-round') as HTMLElement;
    expect(styleOf(chip).width).toBe('28px');
    expect(styleOf(chip).height).toBe('28px');
    expect(styleOf(chip).borderRadius).toBe('32px');
    expect(styleOf(chip).backgroundColor).toBe(cssColor(colorsV2.gray20));
    expect(styleOf(chip).color).toBe(cssColor(colorsV2.black70));
    const img = document.querySelector<HTMLImageElement>('.block-item-multiple-choice-answer img')!;
    expect(styleOf(img).borderRadius).toBe('4px');
  });
});

describe('NoteCompletion ↔ doltech FormTypeSentences + BlockListFullQuestionForms', () => {
  it('SENTENCES — OrderNumber min-width 16 black40, Sentence gap 6; FormTypeSentences gap 16', () => {
    render(
      <ExerciseRenderer question={noteCompletionByParagraphSentences} value={undefined} onChange={() => {}} />,
    );
    const list = screen.getByTestId('note-completion-sentences');
    expect(styleOf(list).gap).toBe('16px');
    const row = list.firstElementChild as HTMLElement;
    expect(styleOf(row).gap).toBe('6px');
    const order = row.firstElementChild as HTMLElement;
    expect(styleOf(order).minWidth).toBe('16px');
    expect(styleOf(order).color).toBe(cssColor(colorsV2.black40));
  });

  it('full-question — "Đoạn N" medium/14-20 black60 + title ExerciseH2 800/24-32; list gap 40', () => {
    render(
      <ExerciseRenderer question={noteCompletionFullQuestion} value={undefined} onChange={() => {}} />,
    );
    const list = screen.getByTestId('note-completion-full-list');
    expect(styleOf(list).gap).toBe('40px');
    const header = screen.getByText('Đoạn 1');
    expect(styleOf(header).fontSize).toBe('14px');
    expect(styleOf(header).fontWeight).toBe('500');
    expect(styleOf(header).color).toBe(cssColor(colorsV2.black60));
    const title = header.nextElementSibling as HTMLElement;
    expect(styleOf(title).fontSize).toBe('24px');
    expect(styleOf(title).fontWeight).toBe('800');
  });
});

// ═══ batch 4 (completion family / predicting / simplify / vocab) parity ══════

describe('PredictingAnswersFullQuestion ↔ doltech PredictFlowFullQuestionMatchingItem', () => {
  it('matching item grid auto/60px/1fr colGap 20; chip tròn 28×28 radius 32 → filled blue100', () => {
    render(
      <ExerciseRenderer
        question={predictingAnswersFullQuestion}
        value={{ q1: 'a1' }}
        onChange={() => {}}
      />,
    );
    const item = screen.getByTestId('paf-item-q1');
    expect(styleOf(item).gridTemplateColumns).toBe('auto 60px minmax(0, 1fr)');
    expect(styleOf(item).columnGap).toBe('20px');
    const chip = item.querySelector('.wke-num-round-chip') as HTMLElement;
    expect(styleOf(chip).width).toBe('28px');
    expect(styleOf(chip).height).toBe('28px');
    expect(styleOf(chip).borderRadius).toBe('32px');
    expect(styleOf(chip).backgroundColor).toBe(cssColor(colorsV2.blue100));
    expect(styleOf(chip).color).toBe(cssColor(colorsV2.white100));
    // connector 60×12 dashed — filled blue100
    const svg = item.querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe('60');
    expect(svg.style.color).toBe(cssColor(colorsV2.blue100));
    // chip chưa chọn → neutral20/black70
    const chip2 = screen.getByTestId('paf-item-q2').querySelector('.wke-num-round-chip') as HTMLElement;
    expect(styleOf(chip2).backgroundColor).toBe(cssColor(colorsV2.neutral20));
    expect(styleOf(chip2).color).toBe(cssColor(colorsV2.black70));
  });

  it('SectionHeader — "Phần làm bài" bolder/16-20 uppercase neutral120; ảnh viền neutral20 r12 p12', () => {
    render(
      <ExerciseRenderer question={predictingAnswersFullQuestion} value={undefined} onChange={() => {}} />,
    );
    const header = screen.getByText('Phần làm bài');
    expect(styleOf(header).fontWeight).toBe('800');
    expect(styleOf(header).fontSize).toBe('16px');
    expect(styleOf(header).textTransform).toBe('uppercase');
    expect(styleOf(header).color).toBe(cssColor(colorsV2.neutral120));
    const image = screen.getByTestId('paf-image');
    expect(styleOf(image).borderRadius).toBe('12px');
    expect(styleOf(image).padding).toBe('12px');
    expect(styleOf(image).borderColor).toBe(cssColor(colorsV2.neutral20));
  });
});

describe('SingleAnswerGapFill ↔ doltech WritingTextContent (SingleAnswerGapFill)', () => {
  it('grid rows minmax(130px,180px)/1fr gap 32; input container p14/16 r16, input 600/18-24', () => {
    render(<ExerciseRenderer question={singleAnswerGapFill} value={undefined} onChange={() => {}} />);
    const grid = screen.getByTestId('sagf-answer');
    expect(styleOf(grid).gridTemplateRows).toBe('minmax(130px, 180px) minmax(0, 1fr)');
    expect(styleOf(grid).gap).toBe('32px');
    const input = screen.getByTestId('sagf-input');
    expect(styleOf(input).padding).toBe('14px 16px');
    expect(styleOf(input).borderRadius).toBe('16px');
    expect(styleOf(input).maxWidth).toBe('320px');
    const field = screen.getByTestId('sagf-input-field') as HTMLInputElement;
    expect(field.style.fontSize).toBe('18px');
    expect(field.style.fontWeight).toBe('600');
    expect(field).toHaveAttribute('placeholder', 'Nhập nội dung');
  });
});

describe('SentenceBuilding ↔ doltech ArrangementAnswerSheet + CharacterSpeech', () => {
  it('sheet min-height 124 viền top gray20; line paper rowHeight 62; bank WordTile', () => {
    render(<ExerciseRenderer question={sentenceBuilding} value={['w1']} onChange={() => {}} />);
    const sheet = document.querySelector('.arrangement-answer-sheet') as HTMLElement;
    expect(styleOf(sheet).minHeight).toBe('124px');
    expect(styleOf(sheet).borderTop).toBe(`1px solid ${cssColor(colorsV2.gray20)}`);
    const paper = sheet.firstElementChild as HTMLElement;
    const row = paper.firstElementChild as HTMLElement;
    expect(styleOf(row).height).toBe('62px');
    // bubble trái — ConversationBubble padding 16px 20px + speak 24
    const speech = screen.getByTestId('sentence-building-speech');
    expect(styleOf(speech).gridTemplateColumns).toBe('auto minmax(0, 1fr)');
    const bubble = speech.querySelector('.item-conversation-bubble-layout') as HTMLElement;
    expect(styleOf(bubble).padding).toBe('16px 20px');
  });
});

describe('ConnectionReading ↔ doltech ExerciseOptionPick + BlockItemConnectionReading', () => {
  it('pick row grid auto/1fr colGap 16; chip tròn 24×24 gray20/black70; word flow wrap gap 8', () => {
    render(<ExerciseRenderer question={connectionReading} value={undefined} onChange={() => {}} />);
    const row = screen.getByTestId('connection-reading-sentence-0');
    expect(styleOf(row).gridTemplateColumns).toBe('auto minmax(0, 1fr)');
    expect(styleOf(row).columnGap).toBe('16px');
    const chip = row.querySelector('.question-item') as HTMLElement;
    expect(styleOf(chip).width).toBe('24px');
    expect(styleOf(chip).height).toBe('24px');
    expect(styleOf(chip).borderRadius).toBe('32px');
    expect(styleOf(chip).backgroundColor).toBe(cssColor(colorsV2.gray20));
    expect(styleOf(chip).color).toBe(cssColor(colorsV2.black70));
    const options = row.querySelector('.option-list') as HTMLElement;
    expect(styleOf(options).flexWrap).toBe('wrap');
    expect(styleOf(options).gap).toBe('8px');
  });
});

describe('VocabSpot ↔ doltech ItemHotspotBlankSpot + FloatingSpot', () => {
  it('spot pill: dashed 2px primaryAlpha60 → selected blueAlpha80; content 44 nền white60 → blue100', () => {
    render(<ExerciseRenderer question={vocabSpot} value={['s1']} onChange={() => {}} />);
    const selected = screen.getByTestId('vocab-spot-item-s1');
    expect(styleOf(selected).borderStyle).toBe('dashed');
    expect(styleOf(selected).borderWidth).toBe('2px');
    expect(styleOf(selected).borderColor).toBe(cssColor(colorsV2.blueAlpha80));
    const content = selected.querySelector('.blank-content') as HTMLElement;
    expect(styleOf(content).width).toBe('44px');
    expect(styleOf(content).height).toBe('44px');
    expect(styleOf(content).borderRadius).toBe('999px');
    expect(styleOf(content).backgroundColor).toBe(cssColor(colorsV2.blue100));
    // spot chưa chọn → primaryAlpha60 + white60
    const idle = screen.getByTestId('vocab-spot-item-s2');
    expect(styleOf(idle).borderColor).toBe(cssColor(colorsV2.primaryAlpha60));
    expect((idle.querySelector('.blank-content') as HTMLElement).style.backgroundColor).toBe(
      cssColor(colorsV2.white60),
    );
  });
});

describe('Completion family ↔ doltech AnswerHint + AttachedQuestion + gap-fill form', () => {
  it('AnswerHint — label semi-bold/16-24 black40 + pill p12/16 black5 r8 text medium/18-24', () => {
    render(<ExerciseRenderer question={completionWithoutHint} value={undefined} onChange={() => {}} />);
    const hint = screen.getByTestId('cwoh-answer-hint');
    const label = hint.firstElementChild as HTMLElement;
    expect(styleOf(label).fontSize).toBe('18px');
    expect(styleOf(label).lineHeight).toBe('24px');
    expect(styleOf(label).fontWeight).toBe('600');
    expect(styleOf(label).color).toBe(cssColor(colorsV2.black40));
    const pill = hint.querySelector('span[style] + span > span') as HTMLElement;
    expect(styleOf(pill).padding).toBe('12px 16px');
    expect(styleOf(pill).backgroundColor).toBe(cssColor(colorsV2.black5));
    expect(styleOf(pill).borderRadius).toBe('8px');
    // attached audio player (ExerciseAudioFull mock) có mặt trên form
    expect(screen.getByTestId('cwoh-attached-audio')).toBeInTheDocument();
  });

  it('completion-sentence-gap-fill — answer box min-height 108 p14/16 r16 viền neutral20', () => {
    render(<ExerciseRenderer question={completionSentenceGapFill} value={undefined} onChange={() => {}} />);
    const answer = screen.getByTestId('csgf-answer');
    expect(styleOf(answer).minHeight).toBe('108px');
    expect(styleOf(answer).padding).toBe('14px 16px');
    expect(styleOf(answer).borderRadius).toBe('16px');
    expect(styleOf(answer).borderColor).toBe(cssColor(colorsV2.neutral20));
    // bubble avatar passage — ItemPassageLine gap 6 (word kế ml 6)
    const line = screen.getByTestId('csgf-passage-line');
    expect(styleOf(line).lineHeight).toBe('28px');
    const words = line.querySelectorAll('.line-word');
    expect(styleOf(words[0]).marginLeft).toBe('0px');
    expect(styleOf(words[1]).marginLeft).toBe('6px');
  });

  it('completion-with-given-letters — blank revealed prefix + input min-width 40', () => {
    render(
      <ExerciseRenderer question={completionWithGivenLetters} value={undefined} onChange={() => {}} />,
    );
    expect(screen.getByTestId('cwgl-revealed-b1')).toHaveTextContent('li');
    // FieldLineInput — input min-width 64 (CSS) với placeholder = hint chữ cái
    const input = screen.getByTestId('cwgl-blank-b1') as HTMLInputElement;
    expect(input.tagName).toBe('INPUT');
    expect(input.getAttribute('placeholder')).toBe('k');
  });

  it('completion-with-hint — blank dropdown trong line (FieldDropdown trigger r8)', () => {
    render(<ExerciseRenderer question={completionWithHint} value={undefined} onChange={() => {}} />);
    const dropdown = screen.getByTestId('cwh-blank-b1');
    expect(styleOf(dropdown).padding).toBe('12px 12px 12px 16px');
    expect(styleOf(dropdown).borderRadius).toBe('8px');
  });
});

describe('CompletionConversationMultipleChoice ↔ doltech ConversationSpeakerUser/Dol', () => {
  it('USER bubble phải nền blue10 viền blue60; answer grid 1 cột gap 12 padding 60px 0 40px', () => {
    render(
      <ExerciseRenderer
        question={completionConversationMultipleChoice}
        value="o1"
        onChange={() => {}}
      />,
    );
    const bubble = screen.getByTestId('ccmc-user-bubble-s2').querySelector('.speaker-bubble') as HTMLElement;
    expect(styleOf(bubble).backgroundColor).toBe(cssColor(colorsV2.blue10));
    expect(styleOf(bubble).borderColor).toBe(cssColor(colorsV2.blue60));
    expect(styleOf(bubble).minWidth).toBe('120px');
    const grid = screen.getByTestId('ccmc-grid');
    expect(styleOf(grid).gridTemplateColumns).toBe('minmax(0, 1fr)');
    expect(styleOf(grid).gap).toBe('12px');
    expect(styleOf(grid).padding).toBe('60px 0px 40px');
  });
});

describe('VocabWordMultipleChoiceAudio ↔ doltech ExerciseOptionContentAudioNumber', () => {
  it('option audio: chip 28×28 r8 + vùng wave padding 2px 20px 2px 12px; grid minmax(304px, max-content)', () => {
    render(
      <ExerciseRenderer question={vocabWordMultipleChoiceAudio} value={undefined} onChange={() => {}} />,
    );
    const grid = screen.getByTestId('vwmca-grid');
    expect(styleOf(grid).gridTemplateColumns).toBe('minmax(304px, max-content)');
    expect(styleOf(grid).justifyContent).toBe('center');
    expect(styleOf(grid).gap).toBe('12px');
    const audio = document.querySelector('.exercise-option-content-audio-number') as HTMLElement;
    expect(styleOf(audio).gridTemplateColumns).toBe('auto minmax(0, 1fr)');
    expect(styleOf(audio).columnGap).toBe('12px');
    const chip = audio.querySelector('.wke-num-chip') as HTMLElement;
    expect(styleOf(chip).width).toBe('28px');
    expect(styleOf(chip).borderRadius).toBe('8px');
    const wave = chip.nextElementSibling as HTMLElement;
    expect(styleOf(wave).padding).toBe('2px 20px 2px 12px');
  });
});
