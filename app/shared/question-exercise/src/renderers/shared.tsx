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
import { useEffect } from 'react';

import { colorsV2 } from '../../../dol-theme';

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
 */
export function RecordButtonPlaceholder({
  label = 'Chưa thể ghi âm',
  note = 'Tính năng ghi âm sẽ sớm có mặt',
  testId,
}: {
  label?: string;
  note?: string;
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
          height: 72,
          padding: '16px 20px',
          backgroundColor: colorsV2.neutral10,
          borderRadius: 16,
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
