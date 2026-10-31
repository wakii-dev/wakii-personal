// MATCHING_DRAG_DROP(_V2) — variant S4 (select-per-statement) 1:1 doltech
// libs/modules/src/lib/student-do-test-questions/TestQuestionV2/
// MatchingDragDropAnswerV2.tsx + components/MatchingContentDropable.tsx:
// mỗi statement 1 hàng — QuestionV2 số + text, connector IconSystemV2Connect-
// LineConnectItem (dashed L-curve, blue40 khi đã trả lời), AnswerWrapper dashed
// radius 16 (empty "Drop or Select your answer"; drag-over blue10/blue100;
// answered text + RemoveItem ×) + DolPopover dropdown (N OPTIONS +
// OptionSelectItem). Bank phải = OptionContentDraggable GRID (không inline,
// khác SelectIntoBlank) "Kéo option vào câu hỏi" + "N OPTIONS" — option đã dùng
// ẨN (isShowOptionSelected). Drag @dnd-kit (Mouse 3px/200ms + Touch 250ms +
// Keyboard) + DragOverlay DraggingItem.
//
// Khác Matching (rows DropOrSelect pill nhỏ + bank inline): đây là UI riêng
// legacy MATCHING_DRAG_DROP_V2 — groupName legacy "Matching Paragraph" gây
// hiểu nhầm (legacy-map note) nhưng UI = statement × option-bank, value S4.
// Màu lấy từ @wakii/fe-shared/dol-theme colorsV2 (port 1:1 colors-v2 doltech).
import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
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
import { colorsV2 } from '../../../dol-theme';

import type { SelectPerStatementQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { MOBILE_QUERY } from './QuestionRenderer';
import {
  DragGlyph,
  OptionContent,
  OptionPanelStyle,
  OptionSelectItem,
  QuestionCard,
  QuestionNo,
  ensureStyles,
  text14,
  text14Bold,
  usePopover,
} from './shared';

/** Connector — IconSystemV2ConnectLineConnectItem 20px: L-curve dashed. */
function ConnectGlyph({ color }: { color: string }) {
  return (
    <svg
      aria-hidden="true"
      width={20}
      height={20}
      viewBox="0 0 14 24"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <path
        d="M1 1V15C1 19.4183 4.58172 23 9 23H13"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="square"
        strokeDasharray="4 4"
      />
    </svg>
  );
}

/** AnswerWrapper — MatchingContentDropable: dashed radius 16, is-over
 * blue10/blue100, actived-text blue40, RemoveItem trên hover (wkq-remove). */
function AnswerBox({
  statementId,
  statementNo,
  answeredText,
  options,
  disabled,
  onPick,
  onRemove,
}: {
  statementId: string;
  statementNo: number | string;
  answeredText?: React.ReactNode;
  options: Array<{ key: string; content: unknown; disabled?: boolean }>;
  disabled?: boolean;
  onPick: (optionKey: string) => void;
  onRemove: () => void;
}) {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const { setNodeRef, isOver } = useDroppable({ id: `mdrop:${statementId}`, disabled });
  const answered = answeredText !== undefined;
  return (
    <div ref={ref} style={{ display: 'grid', gap: 4, justifyItems: 'stretch' }}>
      <div
        style={{
          display: 'grid',
          gridAutoFlow: 'column',
          gridAutoColumns: 'auto 1fr auto',
          alignItems: 'center',
          justifyItems: 'start',
        }}
      >
        <ConnectGlyph color={answered ? colorsV2.blue40 : colorsV2.neutral40} />
        <div ref={setNodeRef} style={{ display: 'inline-flex', position: 'relative' }}>
          <button
            type="button"
            className={`wkq-mdrop-box${answered ? ' actived-text' : ''}${isOver ? ' is-over' : ''}`}
            aria-label={`Chọn đáp án cho phát biểu ${statementNo}`}
            aria-haspopup="listbox"
            aria-expanded={open}
            disabled={disabled}
            onClick={() => setOpen(!open)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: answered ? 8 : 12,
              padding: '8px 12px 8px 8px',
              borderRadius: 16,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: isOver ? colorsV2.blue100 : answered ? colorsV2.blue40 : colorsV2.neutral80,
              background: isOver ? colorsV2.blue10 : colorsV2.white100,
              cursor: disabled ? 'default' : 'pointer',
              font: 'inherit',
              minHeight: 40,
            }}
          >
            {answered ? (
              <>
                <span style={text14}>{answeredText}</span>
                <span
                  className="wkq-remove remove-box"
                  role="button"
                  aria-label={`Gỡ đáp án phát biểu ${statementNo}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove();
                  }}
                  style={{
                    width: 24,
                    height: 24,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 8,
                    background: colorsV2.neutral10,
                    color: colorsV2.neutralPrimary,
                    fontSize: 12,
                    lineHeight: 1,
                  }}
                >
                  ✕
                </span>
              </>
            ) : (
              <span style={{ ...text14, color: isOver ? colorsV2.blue100 : colorsV2.neutralSecondary }}>
                Drop or Select your answer
              </span>
            )}
          </button>
          {open && (
            <div
              role="listbox"
              aria-label={`Danh sách đáp án phát biểu ${statementNo}`}
              style={{ ...OptionPanelStyle, top: 'calc(100% + 4px)', left: 0 }}
            >
              <span style={{ ...text14, color: colorsV2.neutralDim }}>
                {options.length} OPTIONS
              </span>
              {options.map((opt, oi) => (
                <OptionSelectItem
                  key={opt.key}
                  index={oi}
                  text={opt.content}
                  disabled={opt.disabled}
                  selected={false}
                  onSelect={() => {
                    onPick(opt.key);
                    setOpen(false);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Bank chip — OptionContentDraggable: Option nền neutral10 radius 12 chứa
 * Item dashed neutral40; grid (không inline); đã dùng → ẩn. */
function BankChip({
  optionKey,
  content,
  hidden,
  disabled,
}: {
  optionKey: string;
  content: unknown;
  hidden: boolean;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: optionKey,
    disabled: disabled || hidden,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className="wkq-mdrop-option"
      style={{ display: hidden ? 'none' : 'block', touchAction: 'none' }}
    >
      <div
        style={{
          minHeight: 32,
          minWidth: 100,
          borderRadius: 12,
          background: colorsV2.neutral10,
          position: 'relative',
        }}
      >
        <div
          className={isDragging ? 'dragging' : undefined}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 10px 4px 4px',
            borderRadius: 12,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: colorsV2.neutral40,
            background: colorsV2.white100,
            cursor: disabled ? 'default' : 'grab',
            opacity: isDragging ? 0 : 1,
          }}
        >
          <DragGlyph />
          <span style={text14}>
            <OptionContent content={content} />
          </span>
        </div>
      </div>
    </div>
  );
}

/** Chip nổi khi kéo — DraggingItem (radius 12, viền solid, shadow). */
function DragOverlayChip({ content }: { content: unknown }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px 4px 4px',
        borderRadius: 12,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: colorsV2.neutral40,
        background: colorsV2.white100,
        boxShadow: '0 16px 24px rgba(0, 0, 0, 0.06), 0 2px 6px rgba(0, 0, 0, 0.04), 0 0 1px rgba(0, 0, 0, 0.04)',
      }}
    >
      <DragGlyph />
      <span style={text14}>
        <OptionContent content={content} />
      </span>
    </span>
  );
}

export function MatchingDragDrop({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as SelectPerStatementQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as SelectPerStatementQuestion['userAnswers'];
  const byStatement = new Map(answers.map((a) => [a.statementId, a.optionKey]));
  const usedKeys = new Set(answers.map((a) => a.optionKey));
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3, tolerance: 15, delay: 200 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
  );

  function emit(statementId: string, optionKey: string | undefined) {
    const rest = answers.filter((a) => a.statementId !== statementId);
    onChange(optionKey ? [...rest, { statementId, optionKey }] : rest);
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveKey(null);
    const overId = event.over?.id;
    if (typeof overId === 'string' && overId.startsWith('mdrop:')) {
      emit(overId.slice(6), String(event.active.id));
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActiveKey(String(e.active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveKey(null)}
      autoScroll={false}
    >
      <QuestionCard mobile={mobile} pad={false} testId="matching-drag-drop-card">
        {/* Main — grid 788/320 (doltech: padding 16px 20px 16px 12px → ≥769
         * 20px 16px), mobile stack */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: mobile ? 'minmax(0, 1fr)' : 'minmax(0, 788px) minmax(0, 320px)',
            gap: 16,
            padding: mobile ? '16px 20px 16px 12px' : '20px 16px',
          }}
        >
          {/* ContentWrapper — mỗi featureName 1 MatchingContentDropable */}
          <div style={{ display: 'grid', gap: 12 }}>
            {q.statements.map((st, i) => {
              const current = byStatement.get(st.id);
              const currentIdx = current ? q.options.findIndex((o) => o.key === current) : -1;
              return (
                <div key={st.id} style={{ display: 'grid', gap: 4 }}>
                  {/* QuestionContent — QuestionV2 no + value (medium 14/20) */}
                  <span style={{ ...text14, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <QuestionNo no={i + 1} />
                    <OptionContent content={st.text} />
                  </span>
                  <AnswerBox
                    statementId={st.id}
                    statementNo={i + 1}
                    answeredText={
                      currentIdx >= 0 ? <OptionContent content={q.options[currentIdx]?.content} /> : undefined
                    }
                    options={q.options.map((opt) => ({
                      key: opt.key,
                      content: opt.content,
                      disabled: !q.allowReuse && usedKeys.has(opt.key) && current !== opt.key,
                    }))}
                    disabled={disabled}
                    onPick={(optionKey) => emit(st.id, optionKey)}
                    onRemove={() => emit(st.id, undefined)}
                  />
                </div>
              );
            })}
          </div>
          {/* OptionWrapper — sticky panel bank */}
          <div
            style={{
              position: 'sticky',
              top: 15,
              height: 'fit-content',
              padding: 16,
              borderRadius: 16,
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: colorsV2.neutral20,
              background: colorsV2.white100,
              boxShadow: '0 12px 28px -8px rgba(0, 0, 0, 0.08), 0 4px 8px -4px rgba(0, 0, 0, 0.04)',
              display: 'grid',
              gap: 12,
              alignContent: 'start',
            }}
          >
            <span style={{ ...text14Bold, textTransform: 'uppercase', color: colorsV2.neutralPrimary }}>
              Kéo option vào câu hỏi
            </span>
            <span
              style={{
                fontSize: 12,
                lineHeight: '16px',
                fontWeight: 600,
                textTransform: 'uppercase',
                color: colorsV2.neutralDim,
              }}
            >
              {q.options.length} OPTIONS
            </span>
            <div style={{ display: 'grid', gap: 8 }}>
              {q.options.map((opt) => (
                <BankChip
                  key={opt.key}
                  optionKey={opt.key}
                  content={opt.content}
                  hidden={usedKeys.has(opt.key)}
                  disabled={disabled}
                />
              ))}
            </div>
          </div>
        </div>
      </QuestionCard>
      <DragOverlay>
        {activeKey && (
          <DragOverlayChip content={q.options.find((o) => o.key === activeKey)?.content ?? ''} />
        )}
      </DragOverlay>
    </DndContext>
  );
}
