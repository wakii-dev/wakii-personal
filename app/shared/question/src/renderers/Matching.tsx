// S4 select-per-statement — matching family doltech V2 (libs/domains/ielts-test/
// src/ui/questionsV2/): heading/ending = MatchingAnswerV2 (statement rows +
// DropOrSelect dashed pill + popover) ; paragraph/feature-name =
// MatchingTableSelection (ma trận tick: hàng statement × cột option A/B/C).
// Option bank chung = OptionContentDraggable (chip dashed radius 12 + drag icon,
// option đã dùng ẨN khỏi bank) — drag @dnd-kit (MouseSensor 3px/200ms +
// TouchSensor 250ms + KeyboardSensor — đúng sensor matrix doltech).
import { useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useMediaQuery } from '@wakii/ui-kit';

import type { SelectPerStatementQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { MOBILE_QUERY } from './QuestionRenderer';
import {
  BankChipStyle,
  DragGlyph,
  OptionContent,
  OptionPanelStyle,
  OptionSelectItem,
  Q,
  QuestionCard,
  QuestionNo,
  ensureStyles,
  numberToABC,
  numberToRoman,
  text14,
  text14Bold,
  usePopover,
} from './shared';

export type MatchingVariant = 'heading' | 'paragraph' | 'ending' | 'feature-name';

interface MatchingVariantConfig {
  /** optionTitle cho bank — doltech truyền từng variant (HeadingDraggable…). */
  optionTitle: string;
  numbering: 'abc' | 'roman';
  /** UI: rows (DropOrSelect) hay matrix (MatchingTableSelection). */
  ui: 'rows' | 'matrix';
}

const MATCHING_VARIANTS: Record<MatchingVariant, MatchingVariantConfig> = {
  // doltech: MatchingHeadingAnswerV2 → HeadingDraggable optionTitle="List of heading", roman
  heading: { optionTitle: 'List of heading', numbering: 'roman', ui: 'rows' },
  // doltech: MatchingParagraphAnswerV2 → MatchingTableSelection, dropOption "Paragraph A" abc
  paragraph: { optionTitle: 'Paragraphs', numbering: 'abc', ui: 'matrix' },
  // doltech: MatchingEndingAnswerV2 → MatchingAnswerV2 optionTitle="List of options", dragOption "Endings", abc
  ending: { optionTitle: 'List of options', numbering: 'abc', ui: 'rows' },
  // doltech: MatchingFeatureNameAnswerV2 → MatchingTableSelection "Feature Name", abc, withTableOption
  'feature-name': { optionTitle: 'List of options', numbering: 'abc', ui: 'matrix' },
};

/** Đoán variant từ legacy `type` (giữ trên QuestionBase để trace legacy-map). */
export function matchingVariantOf(type: string): MatchingVariant {
  const t = type.toUpperCase();
  if (t.includes('PARAGRAPH')) return 'paragraph';
  if (t.includes('ENDING')) return 'ending';
  if (t.includes('FEATURE')) return 'feature-name';
  return 'heading';
}

export function optionBadgeLabel(index: number, numbering: 'abc' | 'roman'): string {
  return numbering === 'roman' ? numberToRoman(index + 1) : numberToABC(index + 1);
}

/** Chip option trong bank — doltech OptionContentDraggable Item (dashed 12). */
function DraggableChip({
  optionKey,
  label,
  hidden,
  disabled,
}: {
  optionKey: string;
  label: string;
  hidden: boolean;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: optionKey,
    disabled: disabled || hidden,
  });
  // doltech: option đã dùng ẨN khỏi bank (isShowOptionSelected=false);
  // đang kéo → opacity 0 (Item.dragging).
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} style={{ display: hidden ? 'none' : undefined }}>
      <div
        className={`wkq-bank-chip${isDragging ? ' dragging' : ''}`}
        style={{
          ...BankChipStyle(false),
          opacity: isDragging ? 0 : 1,
          cursor: disabled ? 'default' : 'grab',
          touchAction: 'none',
        }}
      >
        <DragGlyph />
        <span style={text14}>{label}</span>
      </div>
    </div>
  );
}

/** Pill "Drop or Select" — doltech DropOrSelect Main: dashed radius 10 padding
 * 2px 6px; empty → text "Drop or Select" (secondary/accent khi drag-over);
 * answered → text đáp án + nút × đỏ góc (RemoveItem, hiện trên hover). */
function DropOrSelectPill({
  statementId,
  answeredLabel,
  answeredText,
  options,
  disabled,
  onPick,
  onRemove,
}: {
  statementId: string;
  answeredLabel?: string;
  answeredText?: React.ReactNode;
  /** Option + trạng thái khoá (allowReuse=false → option đã dùng bị khoá). */
  options: Array<{ key: string; content: unknown; disabled?: boolean }>;
  disabled?: boolean;
  onPick: (optionKey: string) => void;
  onRemove: () => void;
}) {
  const { open, setOpen, ref } = usePopover();
  const answered = answeredText !== undefined;
  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <button
        type="button"
        className={`wkq-pill question-dropable${answered ? ' answered actived-text' : ''}${open ? ' open' : ''}`}
        aria-label={`Chọn đáp án cho phát biểu ${statementId}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '2px 6px',
          borderRadius: 10,
          borderWidth: 1, borderStyle: 'dashed', borderColor: answered ? Q.accentHi : Q.ink4,
          background: answered ? Q.tint : 'transparent',
          cursor: disabled ? 'default' : 'pointer',
          font: 'inherit',
        }}
      >
        {answered ? (
          <>
            <span className="wkq-remove remove-box" role="button" aria-label="Gỡ đáp án"
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              style={{
                width: 20,
                height: 20,
                display: undefined,
                placeItems: 'center',
                borderRadius: Q.r2,
                background: Q.dangerTint,
                color: Q.danger,
                fontSize: 12,
                lineHeight: 1,
              }}
            >
              ✕
            </span>
            {answeredLabel && (
              <span className="wkq-pill-answer-node" style={{ marginRight: -2 }}>
                <AnswerNodeInline label={answeredLabel} />
              </span>
            )}
            <span style={text14}>{answeredText}</span>
            <Chevron />
          </>
        ) : (
          <>
            <span style={{ ...text14, color: Q.ink3 }}>Drop or Select</span>
            <Chevron muted />
          </>
        )}
      </button>
      {open && (
        <div role="listbox" aria-label="Danh sách đáp án" style={{ ...OptionPanelStyle, top: 'calc(100% + 4px)', left: 0 }}>
          <span className="wkq-panel-label" style={{ ...text14, color: Q.ink3 }}>
            {options.length} OPTIONS
          </span>
          {options.map((opt, oi) => (
            <OptionSelectItem
              key={opt.key}
              index={oi}
              text={opt.content}
              disabled={opt.disabled}
              selected={answeredLabel === optionBadgeLabel(oi, 'abc') || answeredLabel === optionBadgeLabel(oi, 'roman')}
              onSelect={() => {
                onPick(opt.key);
                setOpen(false);
              }}
            />
          ))}
        </div>
      )}
    </span>
  );
}

function AnswerNodeInline({ label }: { label: string }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 24,
        height: 24,
        borderRadius: Q.rPill,
        background: Q.accent,
        color: '#fff',
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {label}
    </span>
  );
}

function Chevron({ muted }: { muted?: boolean }) {
  return (
    <span aria-hidden="true" style={{ color: muted ? Q.ink4 : Q.accent, fontSize: 12, lineHeight: 1 }}>
      ▾
    </span>
  );
}

// ── UI "rows" — doltech MatchingAnswerV2 + QuestionDropableAndSelect ─────────

function MatchingRows({
  q,
  disabled,
  variant,
  answers,
  emit,
}: {
  q: SelectPerStatementQuestion;
  disabled?: boolean;
  variant: MatchingVariantConfig;
  answers: Array<{ statementId: string; optionKey: string }>;
  emit: (statementId: string, optionKey: string | undefined) => void;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3, tolerance: 15, delay: 200 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
    // jsdom/test không có Sensor pointer fallback — PointerSensor cho user-event
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
  );
  const usedKeys = new Set(answers.map((a) => a.optionKey));

  function onDragEnd(event: DragEndEvent) {
    const optionKey = String(event.active.id);
    const overId = event.over?.id;
    // Droppable id = `row:<statementId>` — doltech onDropSuccess(dragData, dropData)
    if (typeof overId === 'string' && overId.startsWith('row:')) {
      emit(overId.slice(4), optionKey);
    }
  }

  const byStatement = new Map(answers.map((a) => [a.statementId, a.optionKey]));

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div>
        {/* Bank — doltech OptionContentDraggable: title uppercase + list chip */}
        <div style={{ display: 'grid', gap: 8 }}>
          <span
            className="wkq-panel-label"
            style={{
              ...text14Bold,
              textTransform: 'uppercase',
              color: Q.ink,
            }}
          >
            {variant.optionTitle}
          </span>
          <div style={{ display: 'flex', flexFlow: 'row wrap', gap: 8 }}>
            {q.options.map((opt, oi) => (
              <DraggableChip
                key={opt.key}
                optionKey={opt.key}
                label={`${optionBadgeLabel(oi, variant.numbering)}. ${typeof opt.content === 'string' ? opt.content : ''}`}
                hidden={usedKeys.has(opt.key)}
                disabled={disabled}
              />
            ))}
          </div>
        </div>

        {/* Statement rows — QuestionDropableAndSelect: số + text + DropOrSelect */}
        <div style={{ display: 'grid', gap: 16, marginTop: 16 }}>
          {q.statements.map((st, i) => {
            const current = byStatement.get(st.id);
            const currentIndex = current ? q.options.findIndex((o) => o.key === current) : -1;
            return (
              <RowDroppable
                key={st.id}
                statementId={st.id}
                title={
                  <span style={{ ...text14Bold, display: 'flex', gap: 8 }}>
                    <QuestionNo no={i + 1} />
                    {st.text}
                  </span>
                }
                pill={
                  <DropOrSelectPill
                    statementId={String(i + 1)}
                    answeredLabel={currentIndex >= 0 ? optionBadgeLabel(currentIndex, variant.numbering) : undefined}
                    answeredText={
                      current !== undefined ? (
                        <OptionContent content={q.options[currentIndex]?.content} />
                      ) : undefined
                    }
                    options={q.options.map((opt, oi) => ({
                      key: opt.key,
                      content: `${optionBadgeLabel(oi, variant.numbering)}. ${
                        typeof opt.content === 'string' ? opt.content : ''
                      }`,
                      // allowReuse=false → option đã dùng ở statement khác bị khoá
                      disabled:
                        !q.allowReuse && usedKeys.has(opt.key) && current !== opt.key,
                    }))}
                    disabled={disabled}
                    onPick={(optionKey) => emit(st.id, optionKey)}
                    onRemove={() => emit(st.id, undefined)}
                  />
                }
              />
            );
          })}
        </div>
      </div>
    </DndContext>
  );
}

/** Droppable per-row — doltech DropOrSelect bọc Droppable id=dropId. */
function RowDroppable({
  statementId,
  title,
  pill,
}: {
  statementId: string;
  title: React.ReactNode;
  pill: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `row:${statementId}` });
  return (
    <div
      ref={setNodeRef}
      className={`question-dropable-container${isOver ? ' is-over' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        flexWrap: 'wrap',
        background: isOver ? Q.tint : undefined,
        borderRadius: 12,
        padding: isOver ? 4 : undefined,
        transition: 'background-color 150ms ease-out',
      }}
    >
      {title}
      {pill}
    </div>
  );
}

// ── UI "matrix" — doltech MatchingTableSelection (tick grid) ─────────────────

function MatchingMatrix({
  q,
  disabled,
  variant,
  answers,
  emit,
  withTableOption,
}: {
  q: SelectPerStatementQuestion;
  disabled?: boolean;
  variant: MatchingVariantConfig;
  answers: Array<{ statementId: string; optionKey: string }>;
  emit: (statementId: string, optionKey: string | undefined) => void;
  /** doltech: chỉ MatchingFeatureNameAnswerV2 truyền withTableOption. */
  withTableOption: boolean;
}) {
  // Crosshair hover — doltech hoverObj {dropIndex, dragIndex}: highlight cùng
  // hàng (cột < cột hover) + cùng cột (hàng < hàng hover) class item-hovered.
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const usedKeys = new Set(answers.map((a) => a.optionKey));
  const byStatement = new Map(answers.map((a) => [a.statementId, a.optionKey]));

  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 4, alignItems: 'stretch' }}>
        {/* Cột statement — doltech TableRowSelection: QuestionV2 + Title radius 12 */}
        <div style={{ display: 'grid', gap: 4 }}>
          <div style={{ height: 36 }} />
          {q.statements.map((st, i) => (
            <div
              key={st.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 22px 8px 12px',
                borderRadius: 12,
                borderWidth: 1, borderStyle: 'solid', borderColor: Q.line,
                background: Q.surface,
              }}
            >
              <QuestionNo no={i + 1} />
              <span style={text14}>
                <OptionContent content={st.text} />
              </span>
            </div>
          ))}
        </div>
        {/* Cột tick — header chip A/B/C 36px + ô tick 40px mỗi statement */}
        <div style={{ display: 'grid', gap: 4 }}>
          <div style={{ display: 'grid', gridAutoFlow: 'column', gap: 4 }}>
            {q.options.map((opt, oi) => {
              const used = usedKeys.has(opt.key);
              return (
                <span
                  key={opt.key}
                  className={`wkq-matrix-header${used ? ' with-option-selected' : ''}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: 36,
                    padding: 8,
                    borderRadius: 12,
                    border: used ? `1px solid ${Q.accentHi}` : '1px solid transparent',
                    ...text14Bold,
                  }}
                >
                  {optionBadgeLabel(oi, variant.numbering)}
                </span>
              );
            })}
          </div>
          {q.statements.map((st, ri) => {
            const current = byStatement.get(st.id);
            return (
              <div key={st.id} style={{ display: 'grid', gridAutoFlow: 'column', gap: 4 }}>
                {q.options.map((opt, ci) => {
                  const selected = current === opt.key;
                  const guided =
                    hover !== null &&
                    ((ri === hover.row && ci < hover.col) || (ri < hover.row && ci === hover.col));
                  return (
                    <div
                      key={opt.key}
                      role="checkbox"
                      aria-checked={selected}
                      aria-label={`${st.text} — ${optionBadgeLabel(ci, variant.numbering)}`}
                      className={`wkq-cell${selected ? ' selected' : ''}${guided ? ' item-hovered' : ''}`}
                      onMouseOver={() => setHover({ row: ri, col: ci })}
                      onMouseOut={() => setHover(null)}
                      onClick={() => {
                        if (disabled) return;
                        // allowReuse=false → option đã dùng bị khoá (schema wakii)
                        if (!selected && !q.allowReuse && usedKeys.has(opt.key)) return;
                        emit(st.id, selected ? undefined : opt.key);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minHeight: 40,
                        padding: 4,
                        borderRadius: 12,
                        borderWidth: 1, borderStyle: 'solid', borderColor: selected ? Q.accent : Q.line,
                        background: Q.surface,
                        cursor: disabled ? 'default' : 'pointer',
                      }}
                    >
                      <span
                        className="wkq-cell-check"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          minWidth: 40,
                          height: '100%',
                          borderRadius: Q.r2,
                          fontSize: 16,
                          color: selected ? Q.accent : Q.line,
                        }}
                      >
                        ✓
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {/* withTableOption — doltech OptionContentList withAbcNode: danh mục option */}
      {withTableOption && (
        <div style={{ display: 'grid', gap: 8, marginTop: 32, paddingLeft: 8 }}>
          <span
            className="wkq-panel-label"
            style={{ ...text14Bold, textTransform: 'uppercase', color: Q.ink, paddingLeft: 8 }}
          >
            {variant.optionTitle}
          </span>
          {q.options.map((opt, oi) => {
            const selected = usedKeys.has(opt.key);
            return (
              <span key={opt.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  className={`wkq-abc-node${selected ? ' selected' : ''}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 24,
                    height: 24,
                    padding: '2px 8px',
                    borderRadius: Q.r2,
                    background: selected ? Q.tint : Q.surfaceAlt,
                    color: selected ? Q.accent : Q.ink,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {optionBadgeLabel(oi, variant.numbering)}
                </span>
                <span style={text14}>
                  <OptionContent content={opt.content} />
                </span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Matching({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as SelectPerStatementQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const variantKey = matchingVariantOf(q.type);
  const variant = MATCHING_VARIANTS[variantKey];
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as SelectPerStatementQuestion['userAnswers'];

  function emit(statementId: string, optionKey: string | undefined) {
    const rest = answers.filter((a) => a.statementId !== statementId);
    onChange(optionKey ? [...rest, { statementId, optionKey }] : rest);
  }

  return (
    <QuestionCard mobile={mobile} testId="matching-card">
      {variant.ui === 'rows' ? (
        <MatchingRows q={q} disabled={disabled} variant={variant} answers={answers} emit={emit} />
      ) : (
        <MatchingMatrix
          q={q}
          disabled={disabled}
          variant={variant}
          answers={answers}
          emit={emit}
          withTableOption={variantKey === 'feature-name'}
        />
      )}
    </QuestionCard>
  );
}
