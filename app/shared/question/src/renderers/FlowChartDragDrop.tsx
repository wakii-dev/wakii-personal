// FLOW_CHART_DRAG_DROP_V2 — variant S6 (select-into-blank) 1:1 doltech
// libs/modules/src/lib/student-do-test-questions/TestQuestionV2/
// FlowChartDragDropAnswerV2.tsx: layout flowchart (heading + STEP cards +
// arrows — xem flow-steps.tsx) nhưng blank là DropBlankDash pill
// (libs/ui BlankEditor/DoTest/DropBlankDash.tsx): QuestionV2 số + dashed
// radius 10 padding 2px 6px neutral60 (empty "Drop or Select" neutralSecondary;
// drag-over blue10/blue100; đã trả lời blue40 + text + RemoveItem ×) + popover
// N OPTIONS. Bank phải = OptionWrapper sticky "Kéo option vào câu hỏi" +
// chip grid (option đã dùng ẨN). Drag @dnd-kit + DragOverlay DraggingItem.
// Value: SelectIntoBlankValue [{blankId, optionKey}].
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

import type { QuestionRendererProps } from '../registry';
import type { SelectIntoBlankQuestion } from '../schema/semantics';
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
import { renderEditorValue } from './slate-view';
import {
  FlowArrowDown,
  FlowArrowMerge,
  FlowArrowRow,
  FlowArrowSplit,
  FlowStepCard,
  groupFlowSteps,
  parseFlowDoc,
} from './flow-steps';

/** DropBlankDash — dashed pill radius 10: số câu + "Drop or Select"/text + ×. */
function DropDashPill({
  blankId,
  no,
  answeredText,
  options,
  disabled,
  onPick,
  onRemove,
}: {
  blankId: string;
  no: number;
  answeredText?: string;
  options: SelectIntoBlankQuestion['options'];
  disabled?: boolean;
  onPick: (optionKey: string) => void;
  onRemove: () => void;
}) {
  const { open, setOpen, ref } = usePopover<HTMLSpanElement>();
  const { setNodeRef, isOver } = useDroppable({ id: `fcdrop:${blankId}`, disabled });
  const answered = answeredText !== undefined;
  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <span ref={setNodeRef} style={{ display: 'inline-flex', margin: '0 8px' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 8px' }}>
          <QuestionNo no={no} />
          <button
            type="button"
            className={`wkq-fcdd-pill${answered ? ' actived-text' : ''}${isOver ? ' is-over' : ''}`}
            aria-label={`Chọn đáp án cho ô trống ${no}`}
            aria-haspopup="listbox"
            aria-expanded={open}
            disabled={disabled}
            onClick={() => setOpen(!open)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 6px',
              borderRadius: 10,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: isOver ? colorsV2.blue100 : answered ? colorsV2.blue40 : colorsV2.neutral60,
              background: isOver ? colorsV2.blue10 : 'transparent',
              cursor: disabled ? 'default' : 'pointer',
              font: 'inherit',
              minHeight: 36,
            }}
          >
            {answered ? (
              <>
                <span style={text14}>{answeredText}</span>
                <span
                  className="wkq-remove remove-box"
                  role="button"
                  aria-label={`Gỡ đáp án ô trống ${no}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove();
                  }}
                  style={{
                    width: 20,
                    height: 20,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 6,
                    background: colorsV2.neutral10,
                    color: colorsV2.neutralPrimary,
                    fontSize: 11,
                    lineHeight: 1,
                  }}
                >
                  ✕
                </span>
              </>
            ) : (
              <span style={{ ...text14, color: isOver ? colorsV2.blue100 : colorsV2.neutralSecondary }}>
                Drop or Select
              </span>
            )}
          </button>
        </span>
      </span>
      {open && (
        <div
          role="listbox"
          aria-label={`Danh sách đáp án ô trống ${no}`}
          style={{ ...OptionPanelStyle, top: 'calc(100% + 4px)', left: 0 }}
        >
          <span style={{ ...text14, color: colorsV2.neutralDim }}>{options.length} OPTIONS</span>
          {options.map((opt, oi) => (
            <OptionSelectItem
              key={opt.key}
              index={oi}
              text={opt.content}
              selected={false}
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

/** Bank chip — OptionContentDraggable grid; đã dùng → ẩn. */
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
      className="wkq-fcdd-option"
      style={{ display: hidden ? 'none' : 'block', touchAction: 'none' }}
    >
      <div style={{ minHeight: 32, minWidth: 100, borderRadius: 12, background: colorsV2.neutral10 }}>
        <div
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

export function FlowChartDragDrop({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as SelectIntoBlankQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as SelectIntoBlankQuestion['userAnswers'];
  const byBlank = new Map(answers.map((a) => [a.blankId, a.optionKey]));
  const noOf = new Map(q.blanks.map((b) => [b.id, b.no]));
  const contentOf = new Map(q.options.map((o) => [o.key, o.content]));
  const usedKeys = new Set(answers.map((a) => a.optionKey));
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3, tolerance: 15, delay: 200 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
  );

  function emit(blankId: string, optionKey: string | undefined) {
    const rest = answers.filter((a) => a.blankId !== blankId);
    onChange(optionKey ? [...rest, { blankId, optionKey }] : rest);
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveKey(null);
    const overId = event.over?.id;
    if (typeof overId === 'string' && overId.startsWith('fcdrop:')) {
      emit(overId.slice(7), String(event.active.id));
    }
  }

  const editorValue: unknown = (q as { editorValue?: unknown }).editorValue ?? null;
  const doc = parseFlowDoc(editorValue);
  const groups = groupFlowSteps(doc.steps);
  const renderBlank = ({ blankId }: { blankId: string }) => {
    const current = byBlank.get(blankId);
    const text = current !== undefined ? textOf(contentOf.get(current)) : undefined;
    return (
      <DropDashPill
        blankId={blankId}
        no={noOf.get(blankId) ?? 0}
        answeredText={text}
        options={q.options}
        disabled={disabled}
        onPick={(optionKey) => emit(blankId, optionKey)}
        onRemove={() => emit(blankId, undefined)}
      />
    );
  };

  // blank không nằm trong step nào → 1 STEP card cuối ("STEP n") — pre-pass
  // đánh dấu blank đã có chỗ trong AST (renderBlank chạy khi stepsContent mount).
  const renderedBlankIds = new Set<string>();
  for (const group of groups) {
    for (const step of group) {
      renderEditorValue(step.children, ({ blankId }) => {
        renderedBlankIds.add(blankId);
        return null;
      });
    }
  }
  const missingBlanks = [...q.blanks].filter((b) => !renderedBlankIds.has(b.id)).sort((a, b) => a.no - b.no);

  const stepsContent = (
    <>
      {groups.map((group, gi) => {
        const prev = groups[gi - 1];
        const isDouble = group.length === 2 && group[0].doubleBranchIndex !== undefined;
        const stepTitle = (s: { title?: string }) => s.title || `STEP ${gi + 1}`;
        if (isDouble) {
          return (
            <div key={group[0].id}>
              {gi > 0 && prev?.length === 1 && (
                <FlowArrowRow>
                  <FlowArrowSplit />
                </FlowArrowRow>
              )}
              {gi > 0 && prev?.length === 2 && (
                <div style={{ display: 'grid', gridTemplateColumns: mobile ? '1fr 1fr' : '435px 140px', justifyItems: 'center' }}>
                  <FlowArrowRow>
                    <FlowArrowDown />
                  </FlowArrowRow>
                  <FlowArrowRow>
                    <FlowArrowDown />
                  </FlowArrowRow>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '293px 293px', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                {group.map((step) => (
                  <FlowStepCard key={step.id} title={stepTitle(step)} maxWidth={293}>
                    {renderEditorValue(step.children, renderBlank)}
                  </FlowStepCard>
                ))}
              </div>
            </div>
          );
        }
        return group.map((step) => (
          <div key={step.id}>
            {gi > 0 && prev?.length === 2 && (
              <FlowArrowRow>
                <FlowArrowMerge />
              </FlowArrowRow>
            )}
            {gi > 0 && prev?.length === 1 && (
              <FlowArrowRow>
                <FlowArrowDown />
              </FlowArrowRow>
            )}
            <FlowStepCard title={stepTitle(step)} maxWidth={460}>
              {renderEditorValue(step.children, renderBlank)}
            </FlowStepCard>
          </div>
        ));
      })}
      {missingBlanks.length > 0 && (
        <FlowStepCard title={`STEP ${groups.length + 1}`} maxWidth={460}>
          <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
            {missingBlanks.map((b) => renderBlank({ blankId: b.id }))}
          </div>
        </FlowStepCard>
      )}
    </>
  );

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActiveKey(String(e.active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveKey(null)}
      autoScroll={false}
    >
      <QuestionCard mobile={mobile} pad={false} testId="flow-chart-drag-drop-card">
        {/* Main — grid 788/320, padding 4 / 20px 16px ≥769 (doltech) */}
        <div
          className="dol-question flowchart-drag-drop-answer"
          style={{
            display: 'grid',
            gridTemplateColumns: mobile ? 'minmax(0, 1fr)' : 'minmax(0, 788px) minmax(0, 320px)',
            gap: 16,
            padding: mobile ? 4 : '20px 16px',
            borderRadius: mobile ? undefined : 16,
            borderWidth: mobile ? 0 : 1,
            borderStyle: 'solid',
            borderColor: colorsV2.neutral20,
            background: colorsV2.white100,
          }}
        >
          <div style={{ padding: 20, borderRadius: 12, background: colorsV2.neutral10, display: 'grid', gap: 16 }}>
            {doc.heading && (
              <span
                className="heading"
                style={{
                  textAlign: 'center',
                  fontSize: 20,
                  lineHeight: '28px',
                  fontWeight: 600,
                  color: colorsV2.neutralPrimary,
                  marginBottom: 16,
                }}
              >
                {doc.heading}
              </span>
            )}
            <div className="sentence-container">{stepsContent}</div>
          </div>
          {/* OptionWrapper — sticky bank */}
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
              <OptionContent content={q.options.find((o) => o.key === activeKey)?.content ?? ''} />
            </span>
          </span>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function textOf(content: unknown): string | undefined {
  if (typeof content === 'string') return content;
  if (content === undefined || content === null) return undefined;
  return String(content);
}
