// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-exercise renderers — primitives doltech-port (HOI-9).
//
// Nguồn UI/UX 1:1 (READ-ONLY): doltech libs/domains/exercise-v2/src/lib/
// do-exercise/ui/** — interaction + geometry giữ nguyên; styled-components
// doltech chuyển sang inline style + stylesheet `wke-*` inject idempotent
// (fe-shared consumed qua source, không css pipeline — cùng approach
// question/src/renderers/shared.tsx). Màu 100% từ
// @wakii/fe-shared/dol-theme colorsV2 (port 1:1 colors-v2 doltech) — KHÔNG
// hex hard-code.
//
// `innerBorder` doltech = viền ::after (không ảnh hưởng layout) — port bằng
// rule `.wke-inner::after` + modifier trạng thái (all|bottom).
// ─────────────────────────────────────────────────────────────────────────────

import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useState } from 'react';

import { colorsV2, shadows } from '../../../dol-theme';
import type {
  AnswerHintContent,
  AttachedQuestionContent,
  ExerciseAudioAsset,
  ExerciseImageAsset,
  ExerciseOption,
  ExerciseWord,
} from '../types';

// ── Stylesheet inject (hover/focus/::after — inline không diễn đạt được) ─────

export const EXERCISE_STYLES_ID = 'wke-exercise-styles';

export const EXERCISE_STYLES_CSS = `
.wke-inner{position:relative;}
.wke-inner::after{content:'';position:absolute;top:0;left:0;bottom:0;right:0;border-radius:inherit;pointer-events:none;user-select:none;box-sizing:border-box;}
.wke-inner.b-all::after{border:1px solid ${colorsV2.gray20};}
.wke-inner.b-2::after{border:2px solid ${colorsV2.gray20};}
.wke-inner.b-bottom::after{border-bottom:2px solid ${colorsV2.gray40};}
.wke-inner.b-2-bottom::after{border-bottom:2px solid ${colorsV2.neutral60};}
.wke-inner.b-1-bottom::after{border-bottom:1px solid ${colorsV2.gray40};}
/* ExerciseButton — do-exercise/ui/ExerciseButton */
.wke-word-btn{transition:background-color 120ms ease-out,box-shadow 120ms ease-out,transform 120ms ease-out;}
.wke-word-btn:hover:not(.empty):not(.readonly):not(.selected){background:${colorsV2.gray10};}
.wke-word-btn.empty{cursor:default;}
.wke-word-btn.selected::after{border:2px solid ${colorsV2.blue100};}
.wke-word-btn.correct::after{border:2px solid ${colorsV2.green100};}
.wke-word-btn.incorrect::after{border:2px solid ${colorsV2.red100};}
.wke-word-btn.empty::after{border:2px solid ${colorsV2.gray20};}
/* ExerciseLetterButton — ui/ExerciseLetterButton */
.wke-letter-btn{transition:background-color 120ms ease-out,box-shadow 120ms ease-out,transform 120ms ease-out;}
.wke-letter-btn:hover:not(.empty):not(.readonly):not(.selected):not(.active){background:${colorsV2.neutral5};box-shadow:0 2px 0 ${colorsV2.neutral40};}
.wke-letter-btn:hover:not(.empty):not(.readonly):not(.selected):not(.active)::after{border:1px solid ${colorsV2.neutral80};}
.wke-letter-btn.selected{background:${colorsV2.blue10};color:${colorsV2.blue100};box-shadow:none;transform:none;}
.wke-letter-btn.selected::after{border:1px solid ${colorsV2.blue100};}
.wke-letter-btn.correct{background:${colorsV2.green10};color:${colorsV2.green100};}
.wke-letter-btn.correct::after{border:1px solid ${colorsV2.green100};}
.wke-letter-btn.incorrect{background:${colorsV2.red10};color:${colorsV2.red100};}
.wke-letter-btn.incorrect::after{border:1px solid ${colorsV2.red100};}
.wke-letter-btn.empty{background:${colorsV2.neutral20};color:transparent;box-shadow:none;transform:none;cursor:default;}
.wke-letter-btn.empty::after{border:1px solid ${colorsV2.neutral20};}
.wke-letter-btn.filled-disabled::after{border:1px solid ${colorsV2.neutral20};}
/* ExerciseLetterBlankSelect — underline wrapper */
.wke-letter-blank.b-bottom::after{border-bottom:2px solid ${colorsV2.neutral60};}
.wke-letter-blank.selected::after{border-bottom:2px solid ${colorsV2.blue100};}
.wke-letter-blank.filled-disabled::after,.wke-letter-blank.correct::after,.wke-letter-blank.incorrect::after{border-bottom:none;}
/* ExerciseFieldLineText — ui/ExerciseFieldLine/ExerciseFieldLineText */
.wke-field-line input{font-weight:500;font-size:16px;line-height:0;border:none;outline:none;background:transparent;padding:0;min-width:64px;width:100%;}
.wke-field-line input:focus{color:${colorsV2.blue100};}
.wke-field-line:focus-within::after{border-bottom:2px solid ${colorsV2.blue100};}
.wke-field-line.filled input{color:${colorsV2.blue100};}
.wke-field-line.readonly input{color:${colorsV2.black100};}
.wke-field-line.correct input{color:${colorsV2.green100};}
.wke-field-line.correct::after{border-bottom:2px solid ${colorsV2.green100};}
.wke-field-line.incorrect input{color:${colorsV2.red100};}
.wke-field-line.incorrect::after{border-bottom:2px solid ${colorsV2.red100};}
.wke-field-line.partly-correct input{color:${colorsV2.yellow100};}
.wke-field-line.partly-correct::after{border-bottom:2px solid ${colorsV2.yellow100};}
/* ExerciseOptionLayout — ui/ExerciseOption/ExerciseOptionLayout */
.wke-opt-card{transition:all 150ms ease-out;cursor:pointer;}
.wke-opt-card:hover:not(.selected):not(.readonly):not(.disabled){background:${colorsV2.neutral5};}
.wke-opt-card:hover:not(.selected):not(.readonly):not(.disabled)::after{border:1px solid ${colorsV2.neutral80};}
.wke-opt-card.selected::after{border:1px solid ${colorsV2.blue100};}
.wke-opt-card.selected.fill{background:${colorsV2.blue10};}
.wke-opt-card.correct::after{border:1px solid ${colorsV2.green100};}
.wke-opt-card.correct.fill{background:${colorsV2.green10};}
.wke-opt-card.incorrect::after{border:1px solid ${colorsV2.red100};}
.wke-opt-card.incorrect.fill{background:${colorsV2.red10};}
.wke-opt-card.disabled{cursor:not-allowed;}
.wke-opt-card.disabled::after{border:none;}
/* Số thứ tự chip — ui/ExerciseOption/ExerciseOptionContentTextNumber */
.wke-num-chip{transition:all 120ms ease-out;}
.wke-opt-card:hover:not(.selected):not(.readonly):not(.disabled) .wke-num-chip{background:${colorsV2.neutral10};color:${colorsV2.neutral140};}
.wke-opt-card.selected .wke-num-chip{background:${colorsV2.blue20};color:${colorsV2.blue100};}
.wke-opt-card.correct .wke-num-chip{background:${colorsV2.green20};color:${colorsV2.green100};}
.wke-opt-card.incorrect .wke-num-chip{background:${colorsV2.red20};color:${colorsV2.red100};}
.wke-opt-card.locked .wke-num-chip{background:${colorsV2.neutral10};color:${colorsV2.neutral100};}
.wke-opt-card.locked .wke-opt-text{color:${colorsV2.neutral100};}
.wke-opt-card.locked{cursor:default;}
.wke-opt-card.locked::after{border:1px solid ${colorsV2.gray20};}
/* ButtonRecordButton — ui/ButtonRecordButton */
.wke-record-btn{transition:all 150ms ease-out;}
.wke-record-btn:hover:not(.disabled){border:1px solid ${colorsV2.blue100};}
/* ItemLabelBlank — ui/ItemLabelBlank */
.wke-label-blank{transition:all 150ms ease-out;border:2px dashed ${colorsV2.primaryAlpha60};}
.wke-label-blank.filled{border:2px dashed ${colorsV2.blueAlpha80};cursor:pointer;}
.wke-label-blank.drag-over{border:2px dashed ${colorsV2.blueAlpha80};}
.wke-label-blank.drag-over .wke-label-content{background:${colorsV2.blueAlpha70};}
.wke-label-blank.filled .wke-label-content{background:${colorsV2.white90};box-shadow:0 0 12px 0 ${colorsV2.blue80} inset;}
.wke-label-blank.correct{border:2px solid ${colorsV2.green100};}
.wke-label-blank.correct .wke-label-content{background:${colorsV2.greenAlpha80};}
.wke-label-blank.correct .wke-label-text{color:${colorsV2.white100};}
.wke-label-blank.incorrect{border:2px solid ${colorsV2.red100};}
.wke-label-blank.incorrect .wke-label-content{background:${colorsV2.redAlpha80};}
.wke-label-blank.incorrect .wke-label-text{color:${colorsV2.white100};}
.wke-label-remove{opacity:0.45;transition:opacity 150ms ease-out;}
.wke-label-blank.filled:hover:not(.readonly) .wke-label-remove{opacity:1;}
/* ErrorDetection — ExerciseTextCorrectHighlight */
.wke-correct-highlight.editable,.wke-correct-highlight.filled{box-shadow:0 0 0 1px ${colorsV2.gray20};}
.wke-correct-highlight .wke-remove-btn:hover{background:${colorsV2.gray10};}
.wke-correct-highlight.strike .wke-ch-label{text-decoration:line-through;}
/* ── batch 2 (audio-family) — anchor doltech ghi ở từng rule ─────────────── */
/* ItemExerciseSpeakIconPlaybackIcon — shared/ui/ItemExerciseSpeakIconPlaybackIcon */
.wke-speak-icon{transition:filter 150ms ease-out;}
.wke-speak-icon:hover:not(.disabled){filter:brightness(1.2);}
/* ExerciseWordButton — ui/ExerciseWordButton (hover/active/selected/status) */
.wke-word-chip{transition:all 120ms ease-out;}
.wke-word-chip:hover:not(.empty):not(.readonly):not(.selected){background:${colorsV2.neutral5};box-shadow:0 2px 0 ${colorsV2.neutral40};}
.wke-word-chip:hover:not(.empty):not(.readonly):not(.selected)::after{border:1px solid ${colorsV2.neutral80};}
.wke-word-chip.selected{background:${colorsV2.blue10};color:${colorsV2.blue100};box-shadow:none;transform:none;}
.wke-word-chip.selected::after{border:1px solid ${colorsV2.blue100};}
.wke-word-chip.correct{background:${colorsV2.green10};color:${colorsV2.green100};}
.wke-word-chip.correct::after{border:1px solid ${colorsV2.green100};}
.wke-word-chip.incorrect{background:${colorsV2.red10};color:${colorsV2.red100};}
.wke-word-chip.incorrect::after{border:1px solid ${colorsV2.red100};}
.wke-word-chip.missed{background:${colorsV2.yellow10};color:${colorsV2.yellow100};}
.wke-word-chip.missed::after{border:1px solid ${colorsV2.yellow100};}
.wke-word-chip.empty{transform:none;box-shadow:none;background:${colorsV2.neutral20};color:transparent;cursor:default;}
.wke-word-chip.empty::after{border:1px solid ${colorsV2.neutral20};}
/* ExerciseLetterButtonBlank — ui/ExerciseLetterButtonBlank (innerBorder bottom) */
.wke-letter-blank-btn:hover:not(.readonly):not(.empty):not(.active):not(.disabled)::after{border-bottom:2px solid ${colorsV2.blue40};}
.wke-letter-blank-btn.active::after{border-bottom:2px solid ${colorsV2.blue100};}
.wke-letter-blank-btn.correct::after{border-bottom:2px solid ${colorsV2.green100};}
.wke-letter-blank-btn.incorrect::after{border-bottom:2px solid ${colorsV2.red100};}
.wke-letter-blank-btn.error-alert::after{border-bottom:2px solid ${colorsV2.yellow100};}
.wke-letter-blank-btn.disabled::after{border:none;}
/* VocabAnswerTextArea + BlockItemVocabIllustratedListeningTextAreaAnswer
   (TextAreaContentSimple + correct/incorrect variants) */
.wke-text-input textarea{font-family:Nunito,sans-serif;font-weight:600;font-size:18px;line-height:24px;text-align:center;border:none;outline:none;background:transparent;resize:none;width:100%;padding:0;}
.wke-text-input textarea::placeholder{color:${colorsV2.inputColorTextColorInputTextPlaceHolder};transition:all 0.15s ease-out;}
.wke-text-input.correct{background-color:${colorsV2.green10};color:${colorsV2.green100};}
.wke-text-input.correct::after{border:1px solid ${colorsV2.green40};}
.wke-text-input.incorrect{background-color:${colorsV2.red10};color:${colorsV2.red100};}
.wke-text-input.incorrect::after{border:1px solid ${colorsV2.red40};}
/* AudioButtonBlueStyleAnimate — libs/ui Media/AudioButtonBlueStyleAnimate (:active nhấn xuống) */
.wke-audio-btn-blue:active{box-shadow:none;transform:translateY(0) translateZ(0);}
/* AudioButtonMedium — shared/ui/AudioButtonMedium (:active + playing innerBorder) */
.wke-audio-btn-medium:active{box-shadow:none;transform:translateY(0) translateZ(0);}
.wke-audio-btn-medium.playing::after{border:2px solid ${colorsV2.blue140};}
/* ExerciseTextWord — ui/ExerciseTextWord (underline dashed + trạng thái màu) */
.wke-conversation-word.underline{border-bottom:2px dashed ${colorsV2.gray20};}
.wke-conversation-word.underline:hover,.wke-conversation-word.underline.hover{border-bottom-color:${colorsV2.neutral100};}
.wke-conversation-word.active{color:${colorsV2.blue100};}
.wke-conversation-word.active.underline{border-bottom-color:${colorsV2.blue100};}
.wke-conversation-word.hidden .wke-conversation-word-text{visibility:hidden;}
/* ── batch 3 (dictation-MC / listening / matching / note-completion) ──────── */
/* ExerciseTextBlankText — ui/ExerciseTextBlankText (AnsweredBlock innerBorder bottom) */
.wke-blank-answer.filled{color:${colorsV2.blue100};}
.wke-blank-answer.active{color:${colorsV2.blue100};}
.wke-blank-answer.correct{color:${colorsV2.green100};}
.wke-blank-answer.incorrect{color:${colorsV2.red100};}
/* ExerciseTextBlankSelection — ui/ExerciseTextBlankSelection (AnsweredBlock bottom) */
.wke-blank-select.active::after{border-bottom:2px solid ${colorsV2.blue100};}
/* WritingTextContent + TextAreaContentSimple — dictation-with-text-area */
.wke-writing-text textarea{font-weight:500;font-size:16px;line-height:24px;flex:1;background-color:transparent;border:none;outline:none;resize:none;width:100%;padding:0;color:${colorsV2.inputColorTextColorInputTextFilled};}
.wke-writing-text textarea::placeholder{color:${colorsV2.inputColorTextColorInputTextPlaceHolder};transition:all 0.15s ease-out;}
/* ExerciseFieldDropdownText — ui/ExerciseFieldDropdown/ExerciseFieldDropdownText */
.wke-dropdown{transition:all 150ms ease-out;}
.wke-dropdown select{appearance:none;-webkit-appearance:none;border:none;outline:none;background:transparent;font-weight:500;font-size:16px;line-height:24px;padding:0;width:100%;cursor:pointer;text-align:center;text-align-last:center;color:${colorsV2.black100};}
.wke-dropdown.filled select{color:${colorsV2.black100};}
`;

/** Inject stylesheet 1 lần (idempotent). */
export function ensureExerciseStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(EXERCISE_STYLES_ID)) return;
  const el = document.createElement('style');
  el.id = EXERCISE_STYLES_ID;
  el.setAttribute('data-wke', '1');
  el.textContent = EXERCISE_STYLES_CSS;
  document.head.appendChild(el);
}

// ── Text variants (ResponsiveTypography port) ────────────────────────────────

export const textMedium16: CSSProperties = {
  fontSize: 16,
  lineHeight: '24px',
  fontWeight: 500,
  color: colorsV2.black100,
};
export const textSemiBold18: CSSProperties = {
  fontSize: 18,
  lineHeight: '24px',
  fontWeight: 600,
  color: colorsV2.neutral180,
};
export const textBolder24: CSSProperties = {
  fontSize: 24,
  lineHeight: '32px',
  fontWeight: 700,
  color: colorsV2.neutral180,
};

/** Hook tiện: đảm bảo stylesheet có mặt khi render (gọi trong body). */
export function useExerciseStyles(): void {
  useEffect(() => {
    ensureExerciseStyles();
  }, []);
}

// ── Card + heading (ExerciseLayoutPageBodyQuestion + Heading) ────────────────

/** Card trắng radius 16 viền gray20 — mọi question block (tương ứng question/ QuestionCard). */
export function ExerciseCard({
  children,
  testId,
}: {
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      style={{
        background: colorsV2.white100,
        borderRadius: 16,
        border: `1px solid ${colorsV2.gray20}`,
        padding: '20px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      {children}
    </div>
  );
}

/** Heading câu hỏi — doltech Heading: title bold + hint (nếu có). */
export function ExerciseHeading({ title, hint }: { title?: string; hint?: string }) {
  if (!title && !hint) return null;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {title ? (
        <div style={{ fontSize: 18, lineHeight: '28px', fontWeight: 600, color: colorsV2.neutral180 }}>
          {title}
        </div>
      ) : null}
      {hint ? (
        <div style={{ fontSize: 14, lineHeight: '20px', fontWeight: 400, color: colorsV2.neutral120 }}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}

// ── ExerciseButton — word tile click-fill (Dictation arrangement…) ────────────

/**
 * Word tile — doltech ui/ExerciseButton: padding 8px 12px, radius 8, viền
 * (::after) 2px, shadow `0 2px 0 gray40` nhô 2px; selected blue, empty xám
 * trong suốt (đã dùng), correct/incorrect green/red.
 */
export function WordTile({
  text,
  status = 'default',
  selected,
  empty,
  disabled,
  onClick,
  testId,
  title,
}: {
  text?: string;
  status?: 'default' | 'correct' | 'incorrect';
  selected?: boolean;
  empty?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
  title?: string;
}) {
  const readonly = status !== 'default';
  const clickable = !readonly && !empty && !disabled;
  return (
    <button
      type="button"
      data-testid={testId}
      title={title}
      className={[
        'wke-word-btn',
        'wke-inner',
        status,
        readonly ? 'readonly' : '',
        selected ? 'selected' : '',
        empty ? 'empty' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={clickable ? onClick : undefined}
      style={{
        padding: '8px 12px',
        backgroundColor: empty
          ? colorsV2.gray20
          : selected
            ? colorsV2.blue10
            : status === 'correct'
              ? colorsV2.green10
              : status === 'incorrect'
                ? colorsV2.red10
                : colorsV2.white100,
        color: empty
          ? 'transparent'
          : selected
            ? colorsV2.blue100
            : status === 'correct'
              ? colorsV2.green100
              : status === 'incorrect'
                ? colorsV2.red100
                : colorsV2.black100,
        border: 'none',
        borderRadius: 8,
        cursor: clickable ? 'pointer' : 'default',
        userSelect: 'none',
        boxShadow: empty || readonly || selected ? 'none' : `0 2px 0 ${colorsV2.gray40}`,
        transform: empty || readonly || selected ? 'none' : 'translateY(-2px)',
      }}
    >
      <span style={textMedium16}>{text}</span>
    </button>
  );
}

// ── ExerciseLetterButton — chữ cái tile (WordScramble…) ──────────────────────

/**
 * Letter tile — doltech ui/ExerciseLetterButton: padding 8px 14px, radius 12,
 * viền 1px neutral20, shadow 0 2px 0 neutral20; chữ bolder/24-32 UPPERCASE.
 */
export function LetterTile({
  text,
  status = 'default',
  selected,
  empty,
  filledDisabled,
  disabled,
  onClick,
  testId,
}: {
  text?: string;
  status?: 'default' | 'correct' | 'incorrect';
  selected?: boolean;
  empty?: boolean;
  /** TEXT đã mở sẵn trong scramble — không tương tác (filled-disabled). */
  filledDisabled?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  const readonly = status !== 'default' || filledDisabled;
  const clickable = !readonly && !empty && !disabled;
  return (
    <button
      type="button"
      data-testid={testId}
      className={[
        'wke-letter-btn',
        'wke-inner',
        status,
        filledDisabled ? 'filled-disabled' : '',
        readonly ? 'readonly' : '',
        selected ? 'selected' : '',
        empty ? 'empty' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={clickable ? onClick : undefined}
      style={{
        padding: filledDisabled ? '3px 9px' : '8px 14px',
        backgroundColor: empty
          ? colorsV2.neutral20
          : selected
            ? colorsV2.blue10
            : status === 'correct'
              ? colorsV2.green10
              : status === 'incorrect'
                ? colorsV2.red10
                : colorsV2.white100,
        color: empty
          ? 'transparent'
          : selected
            ? colorsV2.blue100
            : status === 'correct'
              ? colorsV2.green100
              : status === 'incorrect'
                ? colorsV2.red100
                : colorsV2.neutral180,
        border: 'none',
        borderRadius: 12,
        cursor: clickable ? 'pointer' : 'default',
        userSelect: 'none',
        boxShadow: empty || readonly || selected ? 'none' : `0 2px 0 ${colorsV2.neutral20}`,
        transform: empty || readonly || selected ? 'none' : 'translateY(-2px)',
      }}
    >
      <span
        style={{
          ...textBolder24,
          color: 'inherit',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 28,
          padding: 4,
          textTransform: 'uppercase',
        }}
      >
        {text}
      </span>
    </button>
  );
}

/**
 * Blank underline bọc LetterTile — doltech ui/ExerciseLetterBlankSelect:
 * padding-bottom 8px + viền bottom 2px neutral60 (::after); selected xanh.
 */
export function LetterBlank({
  text,
  status = 'default',
  selected,
  empty,
  disabled,
  onRemove,
  onSelect,
  testId,
}: {
  text?: string;
  status?: 'default' | 'correct' | 'incorrect' | 'filled-disabled';
  selected?: boolean;
  empty?: boolean;
  disabled?: boolean;
  /** Bấm chữ đã điền → gỡ (doltech onWordClick). */
  onRemove?: () => void;
  /** Bấm ô trống → chọn blank này (a11y click-to-place). */
  onSelect?: () => void;
  testId?: string;
}) {
  return (
    <span
      data-testid={testId}
      className={['wke-letter-blank', 'wke-inner', 'b-bottom', status, selected ? 'selected' : '']
        .filter(Boolean)
        .join(' ')}
      onClick={() => {
        if (disabled) return;
        if (empty) onSelect?.();
      }}
      style={{ display: 'inline-block', paddingBottom: 8, cursor: empty ? 'pointer' : undefined }}
    >
      <span style={{ visibility: empty ? 'hidden' : undefined }}>
        <LetterTile
          text={text}
          status={status === 'filled-disabled' ? 'default' : status}
          selected={selected}
          disabled={disabled}
          onClick={onRemove}
        />
      </span>
    </span>
  );
}

// ── ExerciseFieldLineText — ô điền underline (Dictation gap-fill) ────────────

/**
 * Ô điền trên dòng kẻ — doltech ui/ExerciseFieldLine/ExerciseFieldLineText:
 * input 500/16, viền bottom 2px gray40; focus/filled blue100; correct green /
 * incorrect red / partly-correct yellow.
 */
export function FieldLineInput({
  value,
  status = 'default',
  width,
  placeholder,
  disabled,
  onChange,
  testId,
}: {
  value?: string;
  status?: 'default' | 'correct' | 'incorrect' | 'partly-correct';
  width?: number;
  placeholder?: string;
  disabled?: boolean;
  onChange?: (next: string) => void;
  testId?: string;
}) {
  return (
    <span
      className={['wke-field-line', 'wke-inner', status, value ? 'filled' : '']
        .filter(Boolean)
        .join(' ')}
      style={{ display: 'inline-block', minWidth: width }}
    >
      <input
        data-testid={testId}
        value={value ?? ''}
        placeholder={placeholder}
        readOnly={disabled || status !== 'default'}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </span>
  );
}

// ── ExerciseAnswerLinePaper — giấy kẻ dòng ───────────────────────────────────

/** Giấy kẻ — doltech ui/ExerciseAnswerLinePaper: các dòng border-bottom 1px gray20. */
export function AnswerLinePaper({ rows = 6, rowHeight = 20, rowSpacing = 0 }: {
  rows?: number;
  rowHeight?: number;
  rowSpacing?: number;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          style={{
            width: '100%',
            height: rowHeight,
            borderBottom: `1px solid ${colorsV2.gray20}`,
            marginBottom: index === 0 ? 0 : rowSpacing,
          }}
        />
      ))}
    </div>
  );
}

// ── ExerciseOptionLayout — option card (matching / arrangement row) ──────────

export type OptionStatus = 'default' | 'correct' | 'incorrect' | 'missed';

/**
 * Option card — doltech ui/ExerciseOption/ExerciseOptionLayout: padding
 * `12px 16px 12px 12px`, radius 16, viền ::after 1px gray20; selected blue100
 * (+fill blue10), correct/incorrect green/red, locked = đã trả lời disable.
 */
export function OptionCard({
  status = 'default',
  selected,
  fill,
  locked,
  disabled,
  onClick,
  children,
  testId,
  className,
  style,
}: {
  status?: OptionStatus;
  selected?: boolean;
  fill?: boolean;
  /** Đã có đáp án → disable như doltech currentAnswer branch. */
  locked?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
  testId?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const interactive = !locked && !disabled && status === 'default';
  const classes = [
    'wke-opt-card',
    'wke-inner',
    'b-all',
    status,
    selected ? 'selected' : '',
    fill ? 'fill' : '',
    locked ? 'locked' : '',
    disabled ? 'disabled' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      data-testid={testId}
      role={onClick ? 'button' : undefined}
      aria-disabled={interactive ? undefined : true}
      className={classes}
      onClick={interactive ? onClick : undefined}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '12px 16px 12px 12px',
        backgroundColor: disabled
          ? colorsV2.black5
          : selected && fill
            ? colorsV2.blue10
            : status === 'correct' && fill
              ? colorsV2.green10
              : status === 'incorrect' && fill
                ? colorsV2.red10
                : colorsV2.white100,
        borderRadius: 16,
        userSelect: 'none',
        cursor: interactive ? 'pointer' : locked || disabled ? (disabled ? 'not-allowed' : 'default') : 'default',
        transition: 'all 150ms ease-out',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Số thứ tự 28×28 radius 8 — doltech ExerciseOptionContentTextNumber QuestionItem. */
export function NumberChip({ label }: { label: number | string }) {
  return (
    <span
      className="wke-num-chip wke-inner b-all"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        width: 28,
        height: 28,
        backgroundColor: colorsV2.white100,
        color: colorsV2.neutral140,
        borderRadius: 8,
        flexShrink: 0,
        fontSize: 12,
        lineHeight: '20px',
        fontWeight: 600,
        textTransform: 'uppercase',
      }}
    >
      {label}
    </span>
  );
}

/** Content option card: chip số + text semi-bold/18-24 center. */
export function OptionCardText({
  no,
  text,
  audio,
  testId,
}: {
  no: number | string;
  text: string;
  /** vocab-matching-audio: nút phát audio thay text (doltech ExerciseOptionContentAudio). */
  audio?: boolean;
  testId?: string;
}) {
  return (
    <span
      data-testid={testId}
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr)',
        alignItems: 'center',
        columnGap: 12,
      }}
    >
      <NumberChip label={no} />
      <span
        className="wke-opt-text"
        style={{ ...textSemiBold18, textAlign: 'center', display: 'inline-flex', alignItems: 'center', gap: 8 }}
      >
        {text}
        {audio ? <AudioPlayGlyph /> : null}
      </span>
    </span>
  );
}

// ── Audio play (vocab-matching-audio / dictation audio) ──────────────────────

/** Glyph loa — thay IconSystemV2 (không kéo icon-lib vào fe-shared). */
export function AudioPlayGlyph({ playing }: { playing?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ display: 'inline-flex', alignItems: 'center', color: colorsV2.blue100, fontSize: 14 }}
    >
      {playing ? '❚❚' : '▶'}
    </span>
  );
}

/**
 * Nút phát audio — jsdom không có playback thật: guard try/catch, state chỉ
 * đổi UI. (Speech/audio infra thật là việc của media layer — TODO note.)
 */
export function AudioPlayButton({
  url,
  label,
  size = 'match',
  disabled,
}: {
  url?: string;
  label?: string;
  size?: 'match' | 'heading';
  disabled?: boolean;
}) {
  useExerciseStyles();
  return (
    <button
      type="button"
      aria-label={label ?? 'Phát audio'}
      data-testid="wke-audio-play"
      disabled={disabled}
      onClick={() => {
        if (!url) return;
        try {
          const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
          const audio = Ctor ? new Ctor(url) : null;
          audio?.play()?.catch?.(() => undefined);
        } catch {
          /* jsdom / môi trường không audio — bỏ qua */
        }
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        width: size === 'heading' ? 40 : 28,
        height: size === 'heading' ? 40 : 28,
        borderRadius: 999,
        border: `1px solid ${colorsV2.blue20}`,
        backgroundColor: colorsV2.blue10,
        color: colorsV2.blue100,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <AudioPlayGlyph />
    </button>
  );
}

// ── Mic placeholder (Repeating / SpeakingMiniMockSimple) ─────────────────────

/**
 * Nút ghi âm — port geometry doltech ui/ButtonRecordButton (large: cao 72,
 * padding 16px 20px, radius 16, viền neutral20, chữ mic blue100) nhưng
 * DISABLED: speech infra (useScriptedPCMSimple / useVoiceRecorder +
 * WS streaming + upload) CHƯA có ở wakii — placeholder "Chưa thể ghi âm"
 * đúng branch recordDisabled của doltech. TODO(HOI-9): cắm recorder thật.
 *
 * batch 2 mở rộng: `size="medium"` (ButtonRecordButton medium 48px —
 * ConversationSpeechRecorder) và `variant="do-speaking"`
 * (ui/ButtonDoSpeakingLarge/ButtonDoSpeakingLargeRecorder — radius 12,
 * viền borderColorNeutralPrimary). Mặc định giữ nguyên hình batch 1.
 */
export function RecordButtonPlaceholder({
  label = 'Chưa thể ghi âm',
  note = 'Tính năng ghi âm sẽ sớm có mặt',
  size = 'large',
  variant = 'record',
  testId,
}: {
  label?: string;
  note?: string;
  /** medium = ButtonRecordButton medium (48px); large (mặc định) = 72px. */
  size?: 'medium' | 'large';
  /** do-speaking = ButtonDoSpeakingLargeRecorder (radius 12). */
  variant?: 'record' | 'do-speaking';
  testId?: string;
}) {
  useExerciseStyles();
  return (
    <div style={{ display: 'grid', gap: 16, justifyItems: 'center' }} data-testid={testId}>
      <div
        className="wke-record-btn disabled"
        aria-disabled="true"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          alignItems: 'center',
          height: size === 'medium' ? 48 : 72,
          padding: size === 'medium' ? '12px 16px' : '16px 20px',
          backgroundColor: colorsV2.neutral10,
          borderRadius: variant === 'do-speaking' ? 12 : 16,
          userSelect: 'none',
          width: '100%',
          maxWidth: 480,
        }}
      >
        <span
          className="record-button"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            color: colorsV2.neutral80,
            cursor: 'not-allowed',
          }}
        >
          <MicGlyph />
          <span style={{ fontSize: 18, lineHeight: '24px', fontWeight: 700 }}>{label}</span>
        </span>
      </div>
      <span style={{ fontSize: 14, lineHeight: '20px', color: colorsV2.neutral120 }}>{note}</span>
    </div>
  );
}

/** Glyph mic đơn giản — thay IconSystemV2CourseTestMic (currentColor 24px). */
export function MicGlyph({ size = 24 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
      <path
        d="M5 11a7 7 0 0 0 14 0"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <rect x="11" y="18" width="2" height="4" rx="1" fill="currentColor" />
    </svg>
  );
}

/** Icon kéo (drag handle) — doltech IconSystemV2CourseDragDragableDragAndDrop 24px. */
export function DragGlyph({ size = 24 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ fontSize: size, lineHeight: 1, color: colorsV2.neutral100, flexShrink: 0, userSelect: 'none' }}
    >
      ⠿
    </span>
  );
}

/** Ảnh asset — object-fit contain, radius 16 (doltech Answer/Image). */
export function ExerciseImage({
  src,
  alt,
  maxWidth = '100%',
}: {
  src: string;
  alt?: string;
  maxWidth?: number | string;
}) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth }}>
      <img
        src={src}
        alt={alt ?? ''}
        style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 16 }}
      />
    </span>
  );
}

// ═══ batch 2 primitives (audio-family) — port 1:1 do-exercise/ui + shared/ui ═══
//
// Anchor doltech từng primitive ghi ở comment; interaction audio/ghi âm là
// MOCK (jsdom không playback thật, speech infra pending — AudioPlayButton /
// RecordButtonPlaceholder cùng quy ước batch 1).

// ── Typography variants (ResponsiveTypography v3: medium 500 / semi-bold 600
//    / bold 700 / bolder 800) ──────────────────────────────────────────────────

export const textMedium18: CSSProperties = {
  fontSize: 18,
  lineHeight: '24px',
  fontWeight: 500,
  color: colorsV2.neutral180,
};
export const textBold18: CSSProperties = {
  fontSize: 18,
  lineHeight: '24px',
  fontWeight: 700,
  color: colorsV2.neutral180,
};
export const textBold16: CSSProperties = {
  fontSize: 16,
  lineHeight: '20px',
  fontWeight: 700,
  color: colorsV2.neutral180,
};
export const textRegular16: CSSProperties = {
  fontSize: 16,
  lineHeight: '20px',
  fontWeight: 400,
  color: colorsV2.neutral180,
};
export const textBolder16: CSSProperties = {
  fontSize: 16,
  lineHeight: '24px',
  fontWeight: 800,
  color: colorsV2.neutral180,
};
export const textBolder14: CSSProperties = {
  fontSize: 14,
  lineHeight: '20px',
  fontWeight: 800,
  color: colorsV2.neutral180,
};
export const textMedium14: CSSProperties = {
  fontSize: 14,
  lineHeight: '20px',
  fontWeight: 500,
  color: colorsV2.neutral180,
};
export const textRegular14: CSSProperties = {
  fontSize: 14,
  lineHeight: '20px',
  fontWeight: 400,
  color: colorsV2.neutral180,
};
/** ExerciseH2 — 800/24-32 (doltech shared/typography/ExerciseH2). */
export const exerciseH2: CSSProperties = {
  fontSize: 24,
  lineHeight: '32px',
  fontWeight: 800,
  color: colorsV2.neutral180,
};

/**
 * Độ rộng ước lượng chữ Nunito 500/18px — thay calculateTextLength (canvas)
 * của doltech (jsdom không measureText); ≈9px/ký tự + 2. Dùng cho EmptyBox
 * MainIdeaAnswerSheet (width = textWidth + 2×HORIZONTAL_PADDING 20).
 */
export function approxTextWidth18(text?: string): number {
  return Math.max(0, (text?.length ?? 0) * 9 + 2);
}

// ── SpeakIcon — shared/ui/ItemExerciseSpeakIconPlaybackIcon ──────────────────

/**
 * Icon loa playback — doltech ItemExerciseSpeakIconPlaybackIcon: size vuông,
 * màu blue100 (disabled black20), hover brightness 1.2 (rule stylesheet).
 * Glyph ▶/❚❚ thay OptionAudioAnimate (lottie — không kéo vào fe-shared).
 */
export function SpeakIcon({
  size = 24,
  playing,
  disabled,
  onClick,
  label,
  testId,
}: {
  size?: number;
  playing?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  label?: string;
  testId?: string;
}) {
  useExerciseStyles();
  return (
    <button
      type="button"
      aria-label={label ?? 'Phát audio'}
      data-testid={testId}
      disabled={disabled}
      className={['wke-speak-icon', disabled ? 'disabled' : ''].filter(Boolean).join(' ')}
      onClick={() => {
        if (!disabled) onClick?.();
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        minWidth: size,
        padding: 0,
        fontSize: Math.round(size * 0.6),
        lineHeight: 0,
        color: disabled ? colorsV2.black20 : colorsV2.blue100,
        backgroundColor: 'transparent',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        userSelect: 'none',
      }}
    >
      <AudioPlayGlyph playing={playing} />
    </button>
  );
}

// ── AudioButtonBlue — libs/ui Media/AudioButtonBlueStyleAnimate ──────────────

/**
 * Nút audio tròn-tròn nền blue lớn — doltech AudioButtonBlueStyleAnimate
 * (size 56/72/92: vuông + radius 12/20/28, padding 16, bg blue100, chữ trắng,
 * shadow `0 4px 0 <đậm>` + translateY(-4px); :active nhấn xuống qua rule).
 * doltech shadow dùng raw hex #154f80 (không thuộc colorsV2) → wakii dùng
 * token gần nhất blue140 (cùng giá trị AudioButtonMedium shadow).
 */
export function AudioButtonBlue({
  size = '92px',
  url,
  label,
  testId,
}: {
  size?: '56px' | '72px' | '92px';
  url?: string;
  label?: string;
  testId?: string;
}) {
  useExerciseStyles();
  const dimension = Number.parseInt(size, 10);
  const radius = { '56px': 12, '72px': 20, '92px': 28 } as const;
  return (
    <button
      type="button"
      aria-label={label ?? 'Phát audio'}
      data-testid={testId ?? 'wke-audio-button-blue'}
      className="wke-audio-btn-blue"
      onClick={() => {
        if (!url) return;
        try {
          const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
          const audio = Ctor ? new Ctor(url) : null;
          audio?.play()?.catch?.(() => undefined);
        } catch {
          /* jsdom / môi trường không audio — bỏ qua */
        }
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        width: dimension,
        height: dimension,
        minWidth: dimension,
        minHeight: dimension,
        fontSize: Math.round(dimension * 0.56),
        lineHeight: 0,
        backgroundColor: colorsV2.blue100,
        color: colorsV2.white100,
        borderRadius: radius[size],
        border: 'none',
        cursor: 'pointer',
        userSelect: 'none',
        boxShadow: `0 4px 0 ${colorsV2.blue140}`,
        transform: 'translateY(-4px) translateZ(0)',
      }}
    >
      <AudioPlayGlyph />
    </button>
  );
}

// ── AudioButtonMedium — shared/ui/AudioButtonMedium ──────────────────────────

/**
 * Nút audio pill có chữ — doltech AudioButtonMedium: padding 8px 16px 8px
 * 14px, radius 16, gap 8, icon 28 + text bold/18-24 nền blue100 chữ trắng,
 * shadow `0 4px 0 0 blue140`, translateY(-4px); playing → innerBorder 2px
 * blue140 (rule .playing::after). type 'replay' đổi icon (doltech
 * IconSystemV2MediaResetVolumn → glyph ↺).
 */
export function AudioButtonMedium({
  text,
  type = 'default',
  playing,
  onClick,
  testId,
}: {
  text: string;
  type?: 'default' | 'replay';
  playing?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  useExerciseStyles();
  return (
    <button
      type="button"
      data-testid={testId}
      className={['wke-audio-btn-medium', 'wke-inner', playing ? 'playing' : '']
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        lineHeight: 0,
        padding: '8px 16px 8px 14px',
        borderRadius: 16,
        backgroundColor: colorsV2.blue100,
        color: colorsV2.white100,
        border: 'none',
        cursor: 'pointer',
        userSelect: 'none',
        boxShadow: `0 4px 0 0 ${colorsV2.blue140}`,
        transform: 'translateY(-4px) translateZ(0)',
      }}
    >
      <span aria-hidden="true" style={{ fontSize: 28, display: 'inline-flex' }}>
        {type === 'replay' ? '↺' : <AudioPlayGlyph playing={playing} />}
      </span>
      <span style={{ ...textBold18, color: colorsV2.white100 }}>{text}</span>
    </button>
  );
}

// ── MultiQuestionAudio — shared/ui/ExerciseMultiQuestionAudio ────────────────

/**
 * Danh sách audio theo câu — doltech ExerciseMultiQuestionAudio: container
 * trắng radius 16 viền neutral40 shadow `0 2px 0 0 neutral20`; mỗi block:
 * padding 16px 32px gap 20, label bolder/14-20 uppercase neutral120,
 * divider giữa các block 1px neutral20; player: 2 nút 40×40 (thường + chậm
 * 0.75x) màu blue100 hover blue80 (rule). Playback mock — không phát thật.
 */
export function MultiQuestionAudio({
  audios,
  testId,
}: {
  audios: Array<{ label: string; url: string }>;
  testId?: string;
}) {
  useExerciseStyles();
  return (
    <div
      className="exercise-multi-question-audio"
      data-testid={testId}
      style={{
        backgroundColor: colorsV2.white100,
        border: `1px solid ${colorsV2.neutral40}`,
        borderRadius: 16,
        boxShadow: `0 2px 0 0 ${colorsV2.neutral20}`,
        overflow: 'hidden',
      }}
    >
      {audios.map((audio, index) => (
        <div
          key={`${audio.label}-${index}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 20,
            padding: '16px 32px',
            borderBottom:
              index < audios.length - 1 ? `1px solid ${colorsV2.neutral20}` : undefined,
          }}
        >
          <span
            style={{
              ...textBolder14,
              color: colorsV2.neutral120,
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
            }}
          >
            {audio.label}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <MultiAudioSpeedButton url={audio.url} speedLabel="1x" label={`Phát audio ${audio.label}`} />
            <MultiAudioSpeedButton url={audio.url} speedLabel="0.75x" label={`Phát chậm ${audio.label}`} />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Nút 40×40 thường/chậm — doltech AudioButton (Normal/SlowAudioAnimate). */
function MultiAudioSpeedButton({
  url,
  speedLabel,
  label,
}: {
  url: string;
  speedLabel: string;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={speedLabel === '1x' ? 'wke-audio-normal' : 'wke-audio-slow'}
      onClick={() => {
        try {
          const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
          const audio = Ctor ? new Ctor(url) : null;
          audio?.play()?.catch?.(() => undefined);
        } catch {
          /* jsdom / môi trường không audio — bỏ qua */
        }
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 40,
        height: 40,
        minWidth: 40,
        minHeight: 40,
        fontSize: 24,
        color: colorsV2.blue100,
        backgroundColor: 'transparent',
        border: 'none',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      <AudioPlayGlyph />
      <span style={{ fontSize: 10, fontWeight: 700 }}>{speedLabel}</span>
    </button>
  );
}

// ── OrderChip — ui/ExerciseOption/ExerciseOptionContent/ExerciseOptionNumber ─

/**
 * Chip số mục 32×32 — doltech ExerciseOptionNumber (QuestionItem): nền
 * neutral10, chữ neutral140 semi-bold/16-24 uppercase, radius 8.
 * (Khác NumberChip 28×28 nền trắng của ExerciseOptionContentTextNumber.)
 */
export function OrderChip({ label }: { label: number | string }) {
  return (
    <span
      className="option-number wke-inner b-all"
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        width: 32,
        height: 32,
        backgroundColor: colorsV2.neutral10,
        color: colorsV2.neutral140,
        borderRadius: 8,
        flexShrink: 0,
        fontSize: 16,
        lineHeight: '24px',
        fontWeight: 600,
        textTransform: 'uppercase',
      }}
    >
      {label}
    </span>
  );
}

// ── SpeakerMiniButton — ui/ButtonSpeakerMiniWithLimit ────────────────────────

/**
 * Nút loa mini giới hạn lượt nghe — doltech ButtonSpeakerMiniWithLimit:
 * padding 6, radius 10, gap 4, nền blue100 chữ trắng, icon + "/" + số lượt
 * còn lại (bold/16-20); hết lượt → disabled (nền gray10 chữ gray80, không
 * bấm được). Playback mock — click trừ lượt, không phát thật.
 */
export function SpeakerMiniButton({
  url,
  limit = 2,
  disabled,
  testId,
}: {
  url?: string;
  limit?: number;
  disabled?: boolean;
  testId?: string;
}) {
  const [remaining, setRemaining] = useState(limit);
  const exhausted = remaining <= 0;
  const inactive = disabled || exhausted;
  return (
    <button
      type="button"
      aria-label={`Phát audio (còn ${Math.max(0, remaining)} lượt)`}
      title={
        exhausted ? 'Đã hết lượt nghe' : `Còn ${remaining} lần nghe`
      }
      data-testid={testId ?? 'wke-speaker-mini'}
      disabled={inactive}
      onClick={() => {
        if (inactive || !url) return;
        setRemaining((n) => n - 1);
        try {
          const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
          const audio = Ctor ? new Ctor(url) : null;
          audio?.play()?.catch?.(() => undefined);
        } catch {
          /* jsdom / môi trường không audio — bỏ qua */
        }
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: 6,
        borderRadius: 10,
        backgroundColor: inactive ? colorsV2.gray10 : colorsV2.blue100,
        color: inactive ? colorsV2.gray80 : colorsV2.white100,
        border: 'none',
        cursor: inactive ? 'not-allowed' : 'pointer',
        userSelect: 'none',
        transition: 'all 0.15s ease-in-out',
      }}
    >
      <AudioPlayGlyph />
      <span style={{ ...textBold16, color: 'inherit', lineHeight: '20px' }}>/</span>
      <span style={{ ...textBold16, color: 'inherit', lineHeight: '20px' }}>
        {Math.max(0, remaining)}
      </span>
    </button>
  );
}

// ── WordButton — ui/ExerciseWordButton ───────────────────────────────────────

/**
 * Tile từ — doltech ui/ExerciseWordButton: padding 8px 12px, radius 16,
 * innerBorder 1px neutral20, shadow `0 2px 0 neutral20`, nhô translateY(-2px);
 * selected nền blue10 chữ blue100, empty nền neutral20, correct/incorrect/
 * missed green/red/yellow. Text medium/18-24. (Khác WordTile batch 1 = ui/
 * ExerciseButton radius 8 viền 2px gray20.)
 */
export function WordButton({
  text,
  status = 'default',
  selected,
  empty,
  disabled,
  onClick,
  testId,
}: {
  text?: string;
  status?: 'default' | 'correct' | 'incorrect' | 'missed';
  selected?: boolean;
  empty?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  const readonly = status !== 'default';
  const clickable = !readonly && !empty && !disabled;
  return (
    <button
      type="button"
      data-testid={testId}
      className={[
        'wke-word-chip',
        'wke-inner',
        status,
        readonly ? 'readonly' : '',
        selected ? 'selected' : '',
        empty ? 'empty' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={clickable ? onClick : undefined}
      style={{
        padding: 0,
        backgroundColor: empty
          ? colorsV2.neutral20
          : selected
            ? colorsV2.blue10
            : status === 'correct'
              ? colorsV2.green10
              : status === 'incorrect'
                ? colorsV2.red10
                : status === 'missed'
                  ? colorsV2.yellow10
                  : colorsV2.white100,
        color: empty
          ? 'transparent'
          : selected
            ? colorsV2.blue100
            : status === 'correct'
              ? colorsV2.green100
              : status === 'incorrect'
                ? colorsV2.red100
                : status === 'missed'
                  ? colorsV2.yellow100
                  : colorsV2.neutral180,
        border: 'none',
        borderRadius: 16,
        cursor: clickable ? 'pointer' : 'default',
        userSelect: 'none',
        boxShadow:
          empty || readonly || selected ? 'none' : `0 2px 0 ${colorsV2.neutral20}`,
        transform: empty || readonly || selected ? 'none' : 'translateY(-2px) translateZ(0)',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px 8px' }}>
        <span style={{ ...textMedium18, color: 'inherit' }}>{text}</span>
      </span>
    </button>
  );
}

// ── EmptyWordBox — DictationSentenceMainIdea MainIdeaAnswerSheet EmptyBox ────

/**
 * Ô trống chữ chưa điền — doltech MainIdeaAnswerSheet EmptyBox: width =
 * textWidth + 2×20 (HORIZONTAL_PADDING), height 48, viền 1px neutral40,
 * radius 16 (submitted correct/incorrect là branch engine — chưa port).
 */
export function EmptyWordBox({ width, testId }: { width: number; testId?: string }) {
  return (
    <span
      data-testid={testId}
      style={{
        display: 'inline-block',
        width: width + 40,
        height: 48,
        border: `1px solid ${colorsV2.neutral40}`,
        borderRadius: 16,
        boxSizing: 'border-box',
      }}
    />
  );
}

// ── LetterButtonBlank — ui/ExerciseLetterButtonBlank ─────────────────────────

/**
 * Ô chữ có underline — doltech ui/ExerciseLetterButtonBlank: default padding
 * 4px 14px, chữ 24/32 weight 800 uppercase, min 18×40; small: padding 0,
 * min-height 32, chữ 20/24; underline bottom QUA ::after (innerBorder bottom
 * 1px neutral40; hover 2px blue40; active 2px blue100; correct/incorrect
 * green/red; disabled none — rule .wke-letter-blank-btn). Text hiển thị qua
 * <p> margin 0.
 */
export function LetterButtonBlank({
  text,
  size = 'default',
  status = 'default',
  active,
  disabled,
  onClick,
  testId,
}: {
  text?: string;
  size?: 'default' | 'small';
  status?: 'default' | 'correct' | 'incorrect' | 'error-alert';
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  const readonly = status !== 'default';
  const clickable = !readonly && !disabled;
  return (
    <span
      data-testid={testId}
      className={[
        'wke-letter-blank-btn',
        'wke-inner',
        size,
        status,
        active ? 'active' : '',
        disabled ? 'disabled' : '',
        readonly ? 'readonly' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={clickable ? onClick : undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: size === 'small' ? 0 : '4px 14px',
        cursor: clickable ? 'pointer' : 'default',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      <span
        className="letter-button-text"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 18,
          minHeight: size === 'small' ? 32 : 40,
          fontSize: size === 'small' ? 20 : 24,
          lineHeight: size === 'small' ? '24px' : '32px',
          fontWeight: 800,
          textTransform: 'uppercase',
          color: colorsV2.neutral180,
        }}
      >
        {text}
      </span>
    </span>
  );
}

// ── TextInputBox — VocabAnswerTextArea / BlockItem…TextAreaAnswer ────────────

/**
 * Ô nhập 320×52 — doltech VocabAnswerTextArea + BlockItemVocabIllustrated
 * ListeningTextAreaAnswer TextInput: width 320, min-height 52, nền trắng,
 * innerBorder 1px neutral20, radius 16; textarea centered 600/18-24
 * (rule .wke-text-input textarea + placeholder token); correct/incorrect
 * variant qua class (rule stylesheet).
 */
export function TextInputBox({
  value,
  placeholder,
  status = 'default',
  disabled,
  onChange,
  testId,
}: {
  value?: string;
  placeholder?: string;
  status?: 'default' | 'correct' | 'incorrect';
  disabled?: boolean;
  onChange?: (next: string) => void;
  testId?: string;
}) {
  useExerciseStyles();
  return (
    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px' }}>
      <span
        data-testid={testId}
        className={['wke-text-input', 'wke-inner', status].filter(Boolean).join(' ')}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 320,
          maxWidth: '100%',
          minHeight: 52,
          backgroundColor: colorsV2.white100,
          borderRadius: 16,
          boxSizing: 'border-box',
        }}
      >
        <textarea
          rows={1}
          value={value ?? ''}
          placeholder={placeholder}
          readOnly={disabled || status !== 'default'}
          onChange={(e) => onChange?.(e.target.value)}
          style={{ display: 'flex', alignItems: 'center' }}
        />
      </span>
    </span>
  );
}

// ── ConversationBubble — ui/ItemConversationBubbleLayout ─────────────────────

/**
 * Bubble hội thoại — doltech ItemConversationBubbleLayout: padding 16px 20px,
 * nền white100, viền 1px neutral40, radius 20, minWidth 300, maxWidth theo
 * position (70% cho speaker line). (Arrow/aiLoading decorative — chưa port.)
 */
export function ConversationBubble({
  children,
  maxWidth,
  testId,
}: {
  children: ReactNode;
  maxWidth?: number | string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className="item-conversation-bubble-layout"
      style={{
        position: 'relative',
        padding: '16px 20px',
        backgroundColor: colorsV2.white100,
        border: `1px solid ${colorsV2.neutral40}`,
        borderRadius: 20,
        minWidth: 300,
        maxWidth,
        boxSizing: 'border-box',
      }}
    >
      {children}
    </div>
  );
}

// ── BubbleAvatar — ui/ItemConversationImageBubbleAvatar (size small) ─────────

/**
 * Avatar tròn small — port rút gọn doltech ItemConversationImageBubbleAvatar
 * (small: avatar-block 75×40, khung ChatBubble + rotate decorative): giữ
 * avatar 48×48 object-fit cover radius 999 + nền trắng — tương tác chính
 * (nhận diện người nói trái/phải) không đổi. Note: khung bubble-speech là
 * decoration — TODO port ChatBubble svg khi cần pixel-perfect.
 */
export function BubbleAvatar({
  src,
  alt,
  side = 'right',
}: {
  src?: string;
  alt?: string;
  side?: 'left' | 'right';
}) {
  return (
    <span
      className={`item-conversation-image-bubble-avatar ${side}`}
      data-side={side}
      style={{
        display: 'inline-flex',
        width: 48,
        height: 48,
        padding: side === 'right' ? '0 0 8px 12px' : '0 12px 8px 0',
        boxSizing: 'content-box',
      }}
    >
      {src ? (
        <img
          src={src}
          alt={alt ?? 'avatar'}
          style={{
            width: 48,
            height: 48,
            maxWidth: '100%',
            objectFit: 'cover',
            borderRadius: 999,
            backgroundColor: colorsV2.neutral10,
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: 48,
            height: 48,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 999,
            backgroundColor: colorsV2.neutral10,
            color: colorsV2.neutral140,
            fontSize: 14,
            lineHeight: '20px',
            fontWeight: 600,
          }}
        >
          {side === 'right' ? 'DOL' : 'ME'}
        </span>
      )}
    </span>
  );
}

// ── ConversationLine — ui/ItemConversationLine ───────────────────────────────

/**
 * Line hội thoại — doltech ItemConversationLine: icon loa 28 (bấm phát đọc
 * — mock) + các word inline: line-height 28, cách nhau 6px (margin-left trừ
 * word đầu + punctuation); word có meaning → gạch chân dashed 2px gray20
 * (ExerciseTextWord.underline, hover đậm hơn qua rule); activeWords → chữ
 * blue100 (state spoken — result view); hidden → ẩn chữ (visibility).
 */
export function ConversationLine({
  words,
  activeWords,
  hidden,
  onPlayText,
  playing,
  disabled,
  testId,
}: {
  words: ExerciseWord[];
  /** Các từ đã nói đúng — tô blue100 (result/correction view). */
  activeWords?: string[];
  /** Ẩn toàn bộ word (repeating-simple "Ẩn nội dung"). */
  hidden?: boolean;
  onPlayText?: () => void;
  playing?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  useExerciseStyles();
  const activeSet = new Set((activeWords ?? []).map((w) => w.toLowerCase()));
  let childOrdinal = 0; // đếm MỌI child (kể cả punct) — doltech :not(:first-child)
  return (
    <span data-testid={testId} style={{ display: 'inline-block', lineHeight: '28px' }}>
      <span style={{ display: 'inline-flex', gap: 6, verticalAlign: 'middle' }}>
        <SpeakIcon size={28} onClick={onPlayText} playing={playing} disabled={disabled} label="Phát đọc câu" />
      </span>
      {words.map((word) => {
        const isFirst = childOrdinal++ === 0;
        if (word.type === 'PUNCTUATION') {
          // .punctuation không nhận margin-left (dính sát từ trước)
          return (
            <span
              key={word.key}
              className="line-word punctuation"
              style={{ display: 'inline-block', verticalAlign: 'middle', marginBottom: 6, fontSize: 18, lineHeight: '24px', fontWeight: 500, color: colorsV2.black100 }}
            >
              {word.value}
            </span>
          );
        }
        const active = activeSet.has(word.value.toLowerCase());
        const underline = Boolean(word.meaning?.trim());
        return (
          <span
            key={word.key}
            className={[
              'line-word',
              'wke-conversation-word',
              active ? 'active' : '',
              underline ? 'underline' : '',
              hidden ? 'hidden' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{
              display: 'inline-block',
              verticalAlign: 'middle',
              marginBottom: 6,
              marginLeft: isFirst ? 0 : 6,
              color: active ? colorsV2.blue100 : colorsV2.black100,
            }}
          >
            <span className="wke-conversation-word-text" style={{ fontSize: 18, lineHeight: '28px', fontWeight: 500 }}>
              {word.value}
            </span>
          </span>
        );
      })}
    </span>
  );
}

// ── HideShowButton — ui/HideShowContent + SubActionTextButton ────────────────

/** Nút ẩn/hiện nội dung — doltech HideShowContent ("Ẩn nội dung"/"Hiện nội dung"). */
export function HideShowButton({
  type,
  onClick,
  testId,
}: {
  type: 'show' | 'hide';
  onClick?: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'flex-start',
        padding: 0,
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        ...textMedium14,
        color: colorsV2.blue100,
        textDecoration: 'underline',
      }}
    >
      {type === 'show' ? 'Hiện nội dung' : 'Ẩn nội dung'}
    </button>
  );
}

// ── CueCard — shared/ui/CueCard/CuecardContainer ─────────────────────────────

/**
 * Cuecard — doltech CuecardContainer (Card): min-width 320 max-width 680,
 * rotate -1.2deg, padding 8, radius 24, viền 1px borderColorNeutralDeep
 * (neutral40), nền neutral0, shadow neutralShadowToBot3; content padding
 * `16px 20px 20px` radius 16 viền DASHED 1px borderColorNeutralPrimary
 * (neutral20), gap 12; title bold/16-20 + text regular/16-20.
 * (Minimized + expand hover — branch engine, chưa port.)
 */
export function CueCard({
  title,
  text,
  testId,
}: {
  title?: string;
  text?: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className="cuecard-container"
      style={{
        position: 'relative',
        minWidth: 320,
        maxWidth: 680,
        transform: 'rotate(-1.2deg)',
        padding: 8,
        borderRadius: 24,
        border: `1px solid ${colorsV2.neutral40}`,
        backgroundColor: colorsV2.neutral0,
        boxShadow: shadows.neutralShadowToBot3,
        boxSizing: 'border-box',
      }}
    >
      <div
        className="card-content"
        style={{
          display: 'grid',
          gap: 12,
          padding: '16px 20px 20px',
          borderRadius: 16,
          border: `1px dashed ${colorsV2.neutral20}`,
        }}
      >
        {title ? <span style={textBold16}>{title}</span> : null}
        {text ? <span style={textRegular16}>{text}</span> : null}
      </div>
    </div>
  );
}

// ── HintSuggestion — ui/FreeSpeechTestHintForFreeSpeech ──────────────────────

/**
 * Gợi ý đáp án nói tự do — doltech FreeSpeechTestHintForFreeSpeech: padding
 * 20px 0, gap 16; tiêu đề "Hãy thử nói (Gợi ý cho bạn):" bolder/16-24
 * uppercase textColorInfoPrimary (blue100) + nội dung medium/18-24.
 */
export function HintSuggestion({ text, testId }: { text?: string; testId?: string }) {
  if (!text) return null;
  return (
    <div
      data-testid={testId}
      className="free-speech-test-hint"
      style={{ display: 'grid', gap: 16, padding: '20px 0' }}
    >
      <span
        style={{
          ...textBolder16,
          color: colorsV2.blue100,
          textTransform: 'uppercase',
        }}
      >
        Hãy thử nói (Gợi ý cho bạn):
      </span>
      <span style={textMedium18}>{text}</span>
    </div>
  );
}

// ── ImageLargeWithAudio — shared/ui/ImageLargeWithAudio ──────────────────────

/**
 * Ảnh lớn kèm nút audio — doltech ImageLargeWithAudio: container min-width
 * 140 max-width 520 margin auto gap 12; nút AudioButtonMedium (text theo
 * trạng thái: "Nghe audio" / "Đang phát" — autoPlay countdown 2s là audio
 * infra, wakii mock chỉ bấm phát UI); img max-height 390 radius 16.
 */
export function ImageLargeWithAudio({
  image,
  audio,
  audioEnabled = false,
  audioLabel = 'Nghe audio',
  testId,
}: {
  image?: ExerciseImageAsset;
  audio?: ExerciseAudioAsset;
  audioEnabled?: boolean;
  audioLabel?: string;
  testId?: string;
}) {
  const [playing, setPlaying] = useState(false);
  return (
    <div
      data-testid={testId}
      className="image-large-with-audio"
      style={{
        display: 'grid',
        gap: 12,
        justifyItems: 'center',
        minWidth: 140,
        maxWidth: 520,
        margin: '0 auto',
      }}
    >
      {audioEnabled ? (
        <AudioButtonMedium
          testId="image-audio-button"
          text={playing ? 'Đang phát' : audioLabel}
          playing={playing}
          onClick={() => {
            setPlaying((p) => !p);
            if (audio?.url) {
              try {
                const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
                const el = Ctor ? new Ctor(audio.url) : null;
                el?.play()?.catch?.(() => undefined);
              } catch {
                /* jsdom / môi trường không audio — bỏ qua */
              }
            }
          }}
        />
      ) : null}
      {image ? (
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' }}>
          <img
            src={image.path}
            alt={image.name ?? ''}
            style={{ maxWidth: '100%', maxHeight: 390, objectFit: 'contain', borderRadius: 16 }}
          />
        </span>
      ) : null}
    </div>
  );
}

// ═══ batch 3 primitives (dictation-MC / listening / matching / note-completion)
// — port 1:1 do-exercise/ui + shared/ui (anchor doltech ghi ở từng primitive;
// playback/audio vẫn MOCK như batch 1+2 — jsdom không phát thật).

/**
 * Composite key của 1 ô chọn cho page multi-question multi-select
 * (listening-test / mini-mental-modal) — contract pairs-map
 * `${questionId}:${optionKey}` → optionKey.
 */
export function listeningSelectionKey(questionId: string, optionKey: string): string {
  return `${questionId}:${optionKey}`;
}

// ═══ batch 4 primitives (completion family / predicting / vocab) — anchor
// doltech ghi ở từng primitive; audio playback vẫn MOCK như batch 1+2+3.

/**
 * Chip số tròn 28×28 — doltech PredictFlowFullQuestionMatchingItem
 * QuestionItem + BlockItemListeningTest style: radius 32, nền neutral20 chữ
 * black70 (semi-bold/12-20 uppercase); filled → blue100/trắng, correct/
 * incorrect green/red.
 */
export function RoundNumberChip({
  label,
  status = 'default',
  filled,
  testId,
}: {
  label: number | string;
  status?: 'default' | 'correct' | 'incorrect';
  filled?: boolean;
  testId?: string;
}) {
  const bg =
    status === 'correct'
      ? colorsV2.green100
      : status === 'incorrect'
        ? colorsV2.red100
        : filled
          ? colorsV2.blue100
          : colorsV2.neutral20;
  const fg = filled || status !== 'default' ? colorsV2.white100 : colorsV2.black70;
  return (
    <span
      data-testid={testId}
      className={`wke-num-round-chip ${status}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        width: 28,
        height: 28,
        backgroundColor: bg,
        color: fg,
        borderRadius: 32,
        flexShrink: 0,
        fontSize: 12,
        lineHeight: '20px',
        fontWeight: 600,
        textTransform: 'uppercase',
      }}
    >
      {label}
    </span>
  );
}

/**
 * Word flow KHÔNG loa — doltech ItemPassageLine (gap 6) / ItemGapFillMultiple
 * ChoiceLine (gap 8): inline line-height 28, child margin-left gap (trừ đầu +
 * .punctuation); BLANK render qua renderBlank; TEXT có meaning → underline
 * dashed (ExerciseTextHint). ConversationLine là biến thể CÓ loa (batch 2).
 */
export function WordFlowLine({
  words,
  gap = 6,
  renderBlank,
  testId,
}: {
  words: ExerciseWord[];
  /** doltech: ItemPassageLine 6px, ItemGapFillMultipleChoiceLine 8px. */
  gap?: 6 | 8;
  renderBlank?: (word: ExerciseWord) => ReactNode;
  testId?: string;
}) {
  useExerciseStyles();
  let childOrdinal = 0; // đếm MỌI child — doltech :not(:first-child):not(.punctuation)
  return (
    <span data-testid={testId} style={{ display: 'inline-block', lineHeight: '28px', marginBottom: -8 }}>
      <span style={{ display: 'inline-flex', flexWrap: 'wrap', verticalAlign: 'middle' }}>
        {words.map((word) => {
          const isFirst = childOrdinal++ === 0;
          const base = {
            display: 'inline-block' as const,
            verticalAlign: 'middle' as const,
            marginBottom: 8,
            marginLeft: isFirst ? 0 : gap,
          };
          if (word.type === 'PUNCTUATION') {
            return (
              <span key={word.key} className="line-word punctuation" style={base}>
                <span style={textMedium18}>{word.value}</span>
              </span>
            );
          }
          if (word.type === 'BLANK' && renderBlank) {
            return (
              <span key={word.key} className="line-word blank" style={base}>
                {renderBlank(word)}
              </span>
            );
          }
          return (
            <span
              key={word.key}
              className={[
                'line-word',
                'wke-conversation-word',
                word.meaning?.trim() ? 'underline' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={base}
            >
              <span
                className="wke-conversation-word-text"
                style={{ fontSize: 18, lineHeight: '28px', fontWeight: 500, color: colorsV2.black100 }}
              >
                {word.value}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

/**
 * Gợi ý đáp án cuối trang — doltech BlockItemCompletionWithoutHintAnswerHint:
 * label "💡 Gợi ý" semi-bold/16-24 black40 mb 16 + pills (padding 12px 16px
 * nền black5 radius 8, text medium/16-24 black100) wrap gap 8/16.
 */
export function AnswerHint({ hint, testId }: { hint?: AnswerHintContent; testId?: string }) {
  if (!hint?.enabled || hint.content.length === 0) return null;
  return (
    <div data-testid={testId} className="block-item-completion-answer-hint" style={{ display: 'grid', gap: 16 }}>
      <span style={{ ...textSemiBold18, color: colorsV2.black40 }}>
        <span role="img" aria-label="hint">💡</span> Gợi ý
      </span>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
        {hint.content.map((content, index) => (
          <span
            key={`${content}-${index}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '12px 16px',
              backgroundColor: colorsV2.black5,
              borderRadius: 8,
              ...textMedium18,
            }}
          >
            {content}
          </span>
        ))}
      </span>
    </div>
  );
}

/**
 * Question đính kèm trên đầu completion form — doltech
 * BlockItemAttachedQuestion (AudioPlayer/Image/Passage theo nội dung có mặt).
 * Audio playback mock (AudioPlayerFull như note-completion batch 3).
 */
export function AttachedQuestionBlock({
  attached,
  testId,
}: {
  attached?: AttachedQuestionContent;
  testId?: string;
}) {
  useExerciseStyles();
  if (!attached) return null;
  const hasAudio = Boolean(attached.audio?.url);
  const hasImage = Boolean(attached.image?.path);
  const hasWords = (attached.words ?? []).length > 0;
  if (!hasAudio && !hasImage && !hasWords) return null;
  return (
    <div data-testid={testId} className="block-item-attached-question" style={{ display: 'grid', gap: 16 }}>
      {hasAudio ? <AudioPlayerFull url={attached.audio?.url} testId={testId ? `${testId}-audio` : undefined} /> : null}
      {hasImage ? (
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img
            src={attached.image?.path}
            alt={attached.image?.name ?? ''}
            style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 16 }}
          />
        </span>
      ) : null}
      {hasWords ? <WordFlowLine words={attached.words ?? []} gap={6} testId={testId ? `${testId}-passage` : undefined} /> : null}
    </div>
  );
}

/**
 * Option audio (wave) — doltech ExerciseOptionContentAudioNumber: chip số
 * 28×28 (selected blue20/blue100, correct/incorrect green/red) + vùng
 * "waveform" padding 2px 20px 2px 12px (wakii mock glyph ▶ — wavesurfer
 * visualizer là audio infra, TODO cắm thật).
 */
export function OptionAudioChip({
  no,
  playing,
  selected,
  status = 'default',
  disabled,
  onClick,
  testId,
}: {
  no: number | string;
  playing?: boolean;
  selected?: boolean;
  status?: OptionStatus;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  const chipBg =
    status === 'correct'
      ? colorsV2.green20
      : status === 'incorrect'
        ? colorsV2.red20
        : status === 'missed'
          ? colorsV2.yellow20
          : selected
            ? colorsV2.blue20
            : colorsV2.white100;
  const chipFg =
    status === 'correct'
      ? colorsV2.green100
      : status === 'incorrect'
        ? colorsV2.red100
        : status === 'missed'
          ? colorsV2.yellow120
          : selected
            ? colorsV2.blue100
            : colorsV2.neutral140;
  return (
    <span
      data-testid={testId}
      className="exercise-option-content-audio-number"
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr)',
        alignItems: 'center',
        columnGap: 12,
        width: '100%',
      }}
    >
      <span
        className="wke-num-chip option-number"
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          width: 28,
          height: 28,
          backgroundColor: chipBg,
          color: chipFg,
          borderRadius: 8,
          flexShrink: 0,
          fontSize: 12,
          lineHeight: '20px',
          fontWeight: 600,
          textTransform: 'uppercase',
        }}
      >
        {no}
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 20px 2px 12px', color: colorsV2.blue100 }}>
        <button
          type="button"
          aria-label="Phát audio đáp án"
          data-testid={testId ? `${testId}-play` : undefined}
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            onClick?.();
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            padding: 0,
            backgroundColor: 'transparent',
            border: 'none',
            cursor: disabled ? 'not-allowed' : 'pointer',
            color: 'inherit',
          }}
        >
          <AudioPlayGlyph playing={playing} />
          <span aria-hidden="true" style={{ fontSize: 10, letterSpacing: 2 }}>
            ||||
          </span>
        </button>
      </span>
    </span>
  );
}

// ── AudioBubbleAvatar — ui/ExerciseAudioBubbleAvatar + ExerciseSpeechBubble
//    AvatarLayout ──────────────────────────────────────────────────────────────

/**
 * Bubble avatar kèm 2 nút audio — doltech ExerciseAudioBubbleAvatar:
 * ExerciseSpeechBubbleAvatarLayout (avatar bubble trái + content card trắng
 * radius 16 viền neutral40, container align flex-end padding-bottom 32) +
 * BubbleAudio padding 16px 24px với 2 nút 40×40 blue100 (thường + chậm
 * 0.75x), divider 1px neutral20 space 16 (horizontalSpaceLineDivider).
 * Playback mock — bấm chỉ đổi trạng thái UI, không phát thật.
 */
export function AudioBubbleAvatar({
  audio,
  avatar,
  avatarAlt = 'avatar',
  disabled,
  testId,
}: {
  audio?: ExerciseAudioAsset;
  avatar?: ExerciseImageAsset;
  avatarAlt?: string;
  disabled?: boolean;
  testId?: string;
}) {
  const [playingKey, setPlayingKey] = useState<'normal' | 'slow' | null>(null);
  const play = (key: 'normal' | 'slow') => {
    if (disabled || !audio?.url) return;
    setPlayingKey(key);
    try {
      const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
      const el = Ctor ? new Ctor(audio.url) : null;
      el?.play()?.catch?.(() => undefined);
    } catch {
      /* jsdom / môi trường không audio — bỏ qua */
    }
  };
  return (
    <div
      data-testid={testId}
      className="exercise-audio-bubble-avatar"
      style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 32 }}
    >
      <BubbleAvatar src={avatar?.path} alt={avatarAlt} side="left" />
      <div
        style={{
          backgroundColor: colorsV2.white100,
          border: `1px solid ${colorsV2.neutral40}`,
          borderRadius: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 24px' }}>
          <AudioBubbleButton
            testId={testId ? `${testId}-normal` : undefined}
            label="Phát audio"
            playing={playingKey === 'normal'}
            disabled={disabled}
            onClick={() => play('normal')}
          />
          <span style={{ width: 1, alignSelf: 'stretch', backgroundColor: colorsV2.neutral20 }} />
          <AudioBubbleButton
            testId={testId ? `${testId}-slow` : undefined}
            label="Phát chậm"
            playing={playingKey === 'slow'}
            disabled={disabled}
            slow
            onClick={() => play('slow')}
          />
        </div>
      </div>
    </div>
  );
}

/** Nút 40×40 — doltech ExerciseAudioBubbleAvatar AudioButton (+ LottieAnimate glyph ▶/0.75x). */
function AudioBubbleButton({
  label,
  playing,
  slow,
  disabled,
  onClick,
  testId,
}: {
  label: string;
  playing?: boolean;
  slow?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      className={['wke-speak-icon', disabled ? 'disabled' : ''].filter(Boolean).join(' ')}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        width: 40,
        height: 40,
        minWidth: 40,
        minHeight: 40,
        fontSize: 24,
        color: disabled ? colorsV2.black20 : colorsV2.blue100,
        backgroundColor: 'transparent',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        userSelect: 'none',
      }}
    >
      <AudioPlayGlyph playing={playing} />
      {slow ? <span style={{ fontSize: 10, fontWeight: 700 }}>0.75x</span> : null}
    </button>
  );
}

// ── BlankAnswerText — ui/ExerciseTextBlankText ───────────────────────────────

/**
 * Blank hiển thị đáp án (readonly trong bubble) — doltech ExerciseTextBlankText:
 * answered → padding-bottom 4 + ::after bottom 2px neutral40 (filled blue100;
 * correct/incorrect green/red), text medium/18-24; empty → EmptyBox 61×24
 * (`active` = chỗ trống đang chờ điền — chữ blue100 như doltech active).
 */
export function BlankAnswerText({
  text,
  status = 'default',
  active,
  testId,
}: {
  text?: string;
  status?: 'default' | 'correct' | 'incorrect';
  /** Chỗ trống đang chờ chọn/điền — doltech &.active (chữ blue100). */
  active?: boolean;
  testId?: string;
}) {
  useExerciseStyles();
  if (text) {
    return (
      <span
        data-testid={testId}
        className={['wke-blank-answer', 'wke-inner', 'b-2-bottom', 'filled', status]
          .filter(Boolean)
          .join(' ')}
        style={{
          display: 'inline-block',
          paddingBottom: 4,
          // doltech AnsweredBlock .filled → blue100 (correct/incorrect green/red);
          // inline cho jsdom computed-style (rule stylesheet vẫn giữ cho hover-less branch)
          color:
            status === 'correct'
              ? colorsV2.green100
              : status === 'incorrect'
                ? colorsV2.red100
                : colorsV2.blue100,
        }}
      >
        <span style={{ ...textMedium18, color: 'inherit' }}>{text}</span>
      </span>
    );
  }
  return (
    <span
      data-testid={testId}
      className={['wke-blank-answer', 'wke-inner', 'b-2-bottom', active ? 'active' : '', status]
        .filter(Boolean)
        .join(' ')}
      style={{
        display: 'inline-block',
        paddingBottom: 4,
        color: active ? colorsV2.blue100 : undefined,
      }}
    >
      {/* EmptyBox 61×24 (doltech styled EmptyBox) */}
      <span style={{ display: 'inline-block', width: 61, height: 24 }} />
    </span>
  );
}

// ── BlankSelectBox — ui/ExerciseTextBlankSelection ───────────────────────────

/**
 * Blank chọn được trong word line — doltech ExerciseTextBlankSelection:
 * container padding 0 10px; answered → ExerciseWordButton (click gỡ; trạng
 * thái correct/incorrect giữ viền bottom neutral40); empty → EmptyBox 89×48
 * (::after bottom 2px neutral40, active blue100 — rule .wke-blank-select);
 * click ô trống → chọn blank (onSelectBlank).
 */
export function BlankSelectBox({
  text,
  status = 'default',
  active,
  disabled,
  onRemove,
  onSelect,
  testId,
}: {
  text?: string;
  status?: 'default' | 'correct' | 'incorrect';
  active?: boolean;
  disabled?: boolean;
  /** Bấm chữ đã điền → gỡ (doltech onWordClick). */
  onRemove?: () => void;
  /** Bấm ô trống → chọn blank (doltech onEmptyBoxClick). */
  onSelect?: () => void;
  testId?: string;
}) {
  useExerciseStyles();
  return (
    <span
      data-testid={testId}
      className={['wke-blank-select', 'wke-inner', 'b-2-bottom', status, active ? 'active' : '']
        .filter(Boolean)
        .join(' ')}
      onClick={() => {
        if (disabled || text) return;
        onSelect?.();
      }}
      style={{ display: 'inline-block', padding: '0 10px', cursor: text ? undefined : 'pointer' }}
    >
      <span style={{ display: 'inline-block', paddingBottom: 6 }}>
        {text ? (
          <WordButton text={text} status={status} disabled={disabled} onClick={onRemove} />
        ) : (
          // EmptyBox 89×48 (doltech styled EmptyBox)
          <span style={{ display: 'inline-block', width: 89, height: 48 }} />
        )}
      </span>
    </span>
  );
}

// ── AudioWordLine — ui/ItemAudioGapFillLine (+ ItemAudioGapFillMultipleChoice
//    Line) ─────────────────────────────────────────────────────────────────────

/**
 * Word flow có loa + blank inline — doltech ItemAudioGapFillLine: line-height
 * 28, các child margin-left 8 (:not(:first-child):not(.punctuation)); loa
 * ItemExerciseSpeakIconPlaybackIcon size 24; BLANK render qua renderBlank
 * (ExerciseTextBlankText readonly / ExerciseTextBlankSelection click-fill —
 * 2 page dùng chung layout); TEXT có meaning → underline dashed (ExerciseText
 * Hint — tooltip ngữ nghĩa là engine, wakii giữ gạch chân).
 */
export function AudioWordLine({
  words,
  renderBlank,
  onPlayAudio,
  audioPlaying,
  disabled,
  testId,
}: {
  words: ExerciseWord[];
  /** Render ô blank inline (đã trả lời hay chưa) cho word type BLANK. */
  renderBlank: (word: ExerciseWord) => ReactNode;
  onPlayAudio?: () => void;
  audioPlaying?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  useExerciseStyles();
  let childOrdinal = 0; // đếm MỌI child — doltech :not(:first-child):not(.punctuation)
  return (
    <span
      data-testid={testId}
      style={{ display: 'inline-block', lineHeight: '28px', marginBottom: -8 }}
    >
      <span style={{ display: 'inline-flex', gap: 8, verticalAlign: 'middle', marginRight: 8 }}>
        <SpeakIcon size={24} onClick={onPlayAudio} playing={audioPlaying} disabled={disabled} label="Phát audio câu" />
      </span>
      {words.map((word) => {
        const isFirst = childOrdinal++ === 0;
        const base = {
          display: 'inline-block' as const,
          verticalAlign: 'middle' as const,
          marginBottom: 8,
        };
        if (word.type === 'PUNCTUATION') {
          return (
            <span key={word.key} className="line-word punctuation" style={base}>
              <span style={textMedium18}>{word.value}</span>
            </span>
          );
        }
        if (word.type === 'BLANK') {
          return (
            <span
              key={word.key}
              className="line-word blank"
              style={{ ...base, marginLeft: isFirst ? 0 : 8 }}
            >
              {renderBlank(word)}
            </span>
          );
        }
        return (
          <span
            key={word.key}
            className={[
              'line-word',
              'wke-conversation-word',
              word.meaning?.trim() ? 'underline' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ ...base, marginLeft: isFirst ? 0 : 8 }}
          >
            <span
              className="wke-conversation-word-text"
              style={{ fontSize: 18, lineHeight: '28px', fontWeight: 500, color: colorsV2.black100 }}
            >
              {word.value}
            </span>
          </span>
        );
      })}
    </span>
  );
}

// ── WritingTextArea — DictationWithTextAreaPage WritingTextContent +
//    libs/ui TextAreaContentSimple ─────────────────────────────────────────────

/**
 * Ô nhập câu viết lại — doltech WritingTextContent: container min-height 164,
 * padding 20px 24px, radius 12, innerBorder 1px gray40 (correct/incorrect
 * green/red qua class — branch submitted); textarea TextAreaContentSimple
 * (padding 0 — override .text-area-content-simple) 500/16-24, rows 5.
 */
export function WritingTextArea({
  value,
  placeholder,
  status = 'default',
  disabled,
  onChange,
  testId,
}: {
  value?: string;
  placeholder?: string;
  status?: 'default' | 'correct' | 'incorrect';
  disabled?: boolean;
  onChange?: (next: string) => void;
  testId?: string;
}) {
  useExerciseStyles();
  return (
    <div
      data-testid={testId}
      className={['wke-writing-text', 'wke-inner', 'b-all', status].filter(Boolean).join(' ')}
      style={{
        minHeight: 164,
        padding: '20px 24px',
        borderRadius: 12,
        boxSizing: 'border-box',
        backgroundColor:
          status === 'correct'
            ? colorsV2.green10
            : status === 'incorrect'
              ? colorsV2.red10
              : 'transparent',
        color:
          status === 'correct'
            ? colorsV2.green100
            : status === 'incorrect'
              ? colorsV2.red100
              : colorsV2.black100,
      }}
    >
      <textarea
        rows={5}
        value={value ?? ''}
        placeholder={placeholder ?? 'Nhập câu viết lại bằng tiếng Anh'}
        readOnly={disabled || status !== 'default'}
        onChange={(e) => onChange?.(e.target.value)}
        style={{ display: 'flex', alignItems: 'flex-start' }}
      />
    </div>
  );
}

// ── AudioPlayerFull — shared/ui/ExerciseAudioFull (+ ExerciseAudioListening
//    Exercise viewMode LONG) ───────────────────────────────────────────────────

/**
 * Player audio đầy đủ — doltech ExerciseAudioFull: container grid `auto 1fr
 * auto` column-gap 12 padding 8px 12px nền gray10 viền 1px gray20 radius 8;
 * control (±15s ButtonIconSecondary gray2 + MediaButton play/pause 40×40);
 * progress PlayerBar + time medium/12-20 gray100; nút tốc độ 1x/0.75x.
 * PLAYBACK MOCK — không phát thật: play/pause chỉ đổi glyph, seek không chạy
 * (audio infra là việc của media layer — TODO cắm <audio> thật).
 */
export function AudioPlayerFull({
  url,
  disabled,
  testId,
}: {
  url?: string;
  disabled?: boolean;
  testId?: string;
}) {
  useExerciseStyles();
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const tryPlay = () => {
    if (!url) return;
    try {
      const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
      const el = Ctor ? new Ctor(url) : null;
      el?.play()?.catch?.(() => undefined);
    } catch {
      /* jsdom / môi trường không audio — bỏ qua */
    }
  };
  return (
    <div
      data-testid={testId}
      className="exercise-audio-full"
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr) auto',
        alignItems: 'center',
        columnGap: 12,
        padding: '8px 12px',
        backgroundColor: colorsV2.gray10,
        border: `1px solid ${colorsV2.gray20}`,
        borderRadius: 8,
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <PlayerControlButton label="Lùi 15 giây" testId={testId ? `${testId}-back` : undefined} disabled={disabled}>
          «15
        </PlayerControlButton>
        <PlayerControlButton
          label={playing ? 'Tạm dừng' : 'Phát audio'}
          testId={testId ? `${testId}-play` : undefined}
          primary
          disabled={disabled}
          onClick={() => {
            setPlaying((p) => !p);
            if (!playing) tryPlay();
          }}
        >
          <AudioPlayGlyph playing={playing} />
        </PlayerControlButton>
        <PlayerControlButton label="Tới 15 giây" testId={testId ? `${testId}-forward` : undefined} disabled={disabled}>
          15»
        </PlayerControlButton>
      </span>
      {/* PlayerBar — track 4px radius 999 nền gray20 + thumb 12×12 blue100 */}
      <span
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 76px',
          alignItems: 'center',
          columnGap: 12,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: 'flex',
            alignItems: 'center',
            height: 4,
            borderRadius: 999,
            backgroundColor: colorsV2.gray20,
          }}
        >
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: 999,
              backgroundColor: colorsV2.blue100,
              marginLeft: playing ? '60%' : 0,
              transition: 'margin-left 150ms ease-out',
            }}
          />
        </span>
        <span style={{ ...textMedium14, color: colorsV2.gray100, whiteSpace: 'nowrap' }}>
          00:00/00:00
        </span>
      </span>
      <PlayerControlButton
        label={slow ? 'Chuyển tốc độ thường' : 'Chuyển tốc độ chậm'}
        testId={testId ? `${testId}-speed` : undefined}
        disabled={disabled}
        onClick={() => setSlow((s) => !s)}
      >
        <span style={{ fontSize: 14, fontWeight: 700 }}>{slow ? '0.75x' : '1x'}</span>
      </PlayerControlButton>
    </div>
  );
}

/** Nút player 40×40 — doltech ButtonIconSecondary gray2 / MediaButton. */
function PlayerControlButton({
  children,
  label,
  primary,
  disabled,
  onClick,
  testId,
}: {
  children: ReactNode;
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: primary ? 40 : 32,
        height: 40,
        borderRadius: 8,
        color: primary ? colorsV2.blue100 : colorsV2.neutral120,
        backgroundColor: primary ? colorsV2.white100 : 'transparent',
        border: `1px solid ${primary ? colorsV2.gray20 : 'transparent'}`,
        cursor: disabled ? 'not-allowed' : 'pointer',
        userSelect: 'none',
      }}
    >
      {children}
    </button>
  );
}

// ── FieldDropdown — ui/ExerciseFieldDropdown/ExerciseFieldDropdownText ───────

/**
 * Dropdown chọn đáp án — doltech ExerciseFieldDropdownText (SelectDropdown
 * Layout + DropdownAction): trigger grid `1fr auto` column-gap 12 padding
 * 12px 12px 12px 16px nền trắng innerBorder 1px gray20 radius 8, text
 * medium/16-24 center, chevron ⌄ 24; placeholder "Chọn đáp án" black40.
 * wakii mock: dùng <select> native thật cho interaction (custom popup
 * SelectDropdownListContent của doltech là overlay — jsdom/native giữ đúng
 * behavior chọn option; geometry trigger giữ nguyên).
 */
export function FieldDropdown({
  options,
  value,
  placeholder = 'Chọn đáp án',
  status = 'default',
  disabled,
  onChange,
  testId,
}: {
  options: ExerciseOption[];
  value?: string;
  placeholder?: string;
  status?: 'default' | 'correct' | 'incorrect';
  disabled?: boolean;
  onChange?: (optionKey: string) => void;
  testId?: string;
}) {
  useExerciseStyles();
  const selected = options.find((option) => option.key === value);
  return (
    <span
      data-testid={testId}
      className={['wke-dropdown', 'wke-inner', 'b-all', status, selected?.value ? 'filled' : '']
        .filter(Boolean)
        .join(' ')}
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        columnGap: 12,
        alignItems: 'center',
        padding: '12px 12px 12px 16px',
        backgroundColor: colorsV2.white100,
        borderRadius: 8,
      }}
    >
      <select
        aria-label={placeholder}
        data-testid={testId ? `${testId}-select` : undefined}
        value={value ?? ''}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.value)}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.value}
          </option>
        ))}
      </select>
      <span aria-hidden="true" style={{ fontSize: 16, color: colorsV2.black100, userSelect: 'none' }}>
        ⌄
      </span>
    </span>
  );
}

// ── LineConnector — shared/ui/LineConnector ──────────────────────────────────

/**
 * Đường nối 2 chấm dashed — doltech LineConnector: svg width size (92) height
 * 12 — 2 đầu circle trắng viền currentColor + chấm currentColor, line dashed
 * 4 2; màu qua CSS (option-connector gray40, filled/active blue100).
 */
export function LineConnector({ size = 92, color }: { size?: number; color: string }) {
  return (
    <svg
      aria-hidden="true"
      className="wke-line-connector"
      width={size}
      height="12"
      viewBox={`0 0 ${size} 12`}
      fill="none"
      style={{ color, flexShrink: 0 }}
    >
      <circle cx="6" cy="6" r="5.25" fill={colorsV2.white100} stroke="currentColor" strokeWidth="1.5" />
      <circle cx="6" cy="6" r="3" fill="currentColor" />
      <line
        x1="12"
        y1="6"
        x2={size - 12}
        y2="6"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="4 2"
      />
      <circle cx={size - 6} cy="6" r="5.25" fill={colorsV2.white100} stroke="currentColor" strokeWidth="1.5" />
      <circle cx={size - 6} cy="6" r="3" fill="currentColor" />
    </svg>
  );
}

// ── ProcessTag — MiniMentalModalPage/ui/ProcessTag ───────────────────────────

/**
 * Tag tiến độ chọn đáp án — doltech ProcessTag: padding 8px 16px radius 12
 * nền neutral10 chữ neutral120 (bold/18-24); in-progress blue10/blue100,
 * completed green10/green100, over yellow10/yellow120.
 */
export function ProcessTag({
  status = 'empty',
  count = 0,
  total = 0,
  testId,
}: {
  status?: 'empty' | 'in-progress' | 'completed' | 'over';
  count?: number;
  total?: number;
  testId?: string;
}) {
  const bg =
    status === 'in-progress'
      ? colorsV2.blue10
      : status === 'completed'
        ? colorsV2.green10
        : status === 'over'
          ? colorsV2.yellow10
          : colorsV2.neutral10;
  const fg =
    status === 'in-progress'
      ? colorsV2.blue100
      : status === 'completed'
        ? colorsV2.green100
        : status === 'over'
          ? colorsV2.yellow120
          : colorsV2.neutral120;
  return (
    <span
      data-testid={testId}
      className={`process-tag ${status}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '8px 16px',
        backgroundColor: bg,
        color: fg,
        borderRadius: 12,
        fontSize: 18,
        lineHeight: '24px',
        fontWeight: 700,
      }}
    >
      {count} / {total}
    </span>
  );
}

// ── OptionTextImageContent — ui/ExerciseOption/ExerciseOptionContent/
//    ExerciseOptionContentTextImage ────────────────────────────────────────────

/**
 * Content option ảnh — doltech ExerciseOptionContentTextImage: grid rows
 * `minmax(0,1fr) max-content` gap bottom 8; img aspect 4/3 radius 4 object-fit
 * cover; số tròn 28×28 radius 32 nền gray20 chữ black70 → selected blue100/
 * trắng (correct/incorrect/missed green/red/yellow).
 */
export function OptionTextImageContent({
  image,
  no,
  text,
  selected,
  status = 'default',
  testId,
}: {
  image?: ExerciseImageAsset;
  no: number | string;
  text: string;
  selected?: boolean;
  status?: OptionStatus;
  testId?: string;
}) {
  const chipBg =
    status === 'correct'
      ? colorsV2.green100
      : status === 'incorrect'
        ? colorsV2.red100
        : status === 'missed'
          ? colorsV2.yellow100
          : selected
            ? colorsV2.blue100
            : colorsV2.gray20;
  const chipFg =
    selected || status !== 'default' ? colorsV2.white100 : colorsV2.black70;
  return (
    <span
      data-testid={testId}
      style={{
        display: 'grid',
        gridTemplateRows: 'minmax(0, 1fr) max-content',
        gap: 8,
        height: '100%',
      }}
    >
      {image ? (
        <img
          src={image.path}
          alt={image.name ?? ''}
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 4, aspectRatio: '4 / 3' }}
        />
      ) : null}
      <span
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto minmax(0, 1fr)',
          alignItems: 'center',
          columnGap: 12,
        }}
      >
        <span
          className="wke-num-round"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            width: 28,
            height: 28,
            backgroundColor: chipBg,
            color: chipFg,
            borderRadius: 32,
            flexShrink: 0,
            fontSize: 16,
            lineHeight: '24px',
            fontWeight: 600,
          }}
        >
          {no}
        </span>
        <span
          className="wke-opt-text"
          style={{
            fontSize: 16,
            lineHeight: '24px',
            fontWeight: 500,
            color:
              status === 'correct'
                ? colorsV2.green100
                : status === 'incorrect'
                  ? colorsV2.red100
                  : status === 'missed'
                    ? colorsV2.yellow100
                    : colorsV2.black100,
          }}
        >
          {text}
        </span>
      </span>
    </span>
  );
}
