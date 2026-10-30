// S6 select-into-blank — doltech CompletionWithHintAnswerV2 (libs/domains/
// ielts-test/src/ui/questionsV2/): pill "Select answer" + chevron
// (QuestionTypeItemDragIn default) → popover OptionSelectItem; answered →
// AnswerNode chữ cái + text + chevron (filled-x-hover) + nút × gỡ (RemoveItem).
// Bank dưới đề = OptionContentDraggable withItemInline — chip dashed KÉO được
// (@dnd-kit) thả vào blank (BlankEditorDoTest useDropBlankDash).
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

import type { SelectIntoBlankQuestion } from '../schema/semantics';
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
  text14,
  text14Bold,
  usePopover,
} from './shared';
import { renderEditorValue } from './slate-view';

/** Pill blank — doltech QuestionTypeItemDragIn: empty = "Select answer" +
 * chevron (padding 6px 8px, radius 20); filled = AnswerNode + text + chevron. */
function BlankPill({
  blankId,
  no,
  answeredIndex,
  answeredText,
  options,
  disabled,
  onPick,
  onRemove,
}: {
  blankId: string;
  no: number;
  answeredIndex: number;
  answeredText?: string;
  options: SelectIntoBlankQuestion['options'];
  disabled?: boolean;
  onPick: (optionKey: string) => void;
  onRemove: () => void;
}) {
  const { open, setOpen, ref } = usePopover();
  const { setNodeRef, isOver } = useDroppable({ id: `blank:${blankId}` });
  const answered = answeredText !== undefined;
  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <span ref={setNodeRef} style={{ display: 'inline-flex', margin: '0 8px' }}>
        <button
          type="button"
          className={`question-type-item-drag-in wkq-pill${answered ? ' filled filled-x-hover answered' : ''}${open ? ' open' : ''}${isOver ? ' over' : ''}`}
          aria-label={`Chọn đáp án cho ô trống ${no}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen(!open)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: answered ? '4px 8px 4px 4px' : '6px 8px',
            borderRadius: 20,
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: isOver ? Q.accent : answered ? Q.accentHi : 'transparent',
            background: isOver ? Q.tint : Q.surface,
            cursor: disabled ? 'default' : 'pointer',
            font: 'inherit',
            boxShadow: open ? Q.shadowLift : undefined,
          }}
        >
          <QuestionNo no={no} />
          {answered ? (
            <>
              <span
                className="question-item-answer-node selected fill-color"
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
                {numberToABC(answeredIndex + 1)}
              </span>
              <span style={{ ...text14, color: Q.accent }}>{answeredText}</span>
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
                  placeItems: 'center',
                  borderRadius: Q.r2,
                  background: Q.dangerTint,
                  color: Q.danger,
                  fontSize: 11,
                  lineHeight: 1,
                }}
              >
                ✕
              </span>
            </>
          ) : (
            <span style={{ ...text14, color: Q.ink3 }}>Select answer</span>
          )}
          <span aria-hidden="true" style={{ color: answered ? Q.accent : Q.ink4, fontSize: 12 }}>▾</span>
        </button>
      </span>
      {open && (
        <div role="listbox" aria-label={`Danh sách đáp án ô trống ${no}`} style={{ ...OptionPanelStyle, top: 'calc(100% + 4px)', left: 0 }}>
          <span className="wkq-panel-label" style={{ ...text14, color: Q.ink3 }}>
            {options.length} OPTIONS
          </span>
          {options.map((opt, oi) => (
            <OptionSelectItem
              key={opt.key}
              index={oi}
              text={opt.content}
              selected={answeredIndex === oi}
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

/** Bank chip kéo được — doltech OptionContentDraggable Item. */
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
    <span ref={setNodeRef} {...attributes} {...listeners} style={{ display: hidden ? 'none' : undefined }}>
      <span
        className="wkq-bank-chip"
        style={{
          ...BankChipStyle(false),
          opacity: isDragging ? 0 : 1,
          cursor: disabled ? 'default' : 'grab',
          touchAction: 'none',
        }}
      >
        <DragGlyph />
        <span style={text14}>
          <OptionContent content={content} />
        </span>
      </span>
    </span>
  );
}

export function SelectIntoBlank({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as SelectIntoBlankQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3, tolerance: 15, delay: 200 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
  );
  const answers = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as SelectIntoBlankQuestion['userAnswers'];
  const byBlank = new Map(answers.map((a) => [a.blankId, a.optionKey]));
  const noOf = new Map(q.blanks.map((b) => [b.id, b.no]));
  const contentOf = new Map(q.options.map((o) => [o.key, o.content]));

  function emit(blankId: string, optionKey: string | undefined) {
    const rest = answers.filter((a) => a.blankId !== blankId);
    onChange(optionKey ? [...rest, { blankId, optionKey }] : rest);
  }

  function onDragEnd(event: DragEndEvent) {
    const optionKey = String(event.active.id);
    const overId = event.over?.id;
    if (typeof overId === 'string' && overId.startsWith('blank:')) {
      emit(overId.slice(6), optionKey);
    }
  }

  const renderPill = ({ blankId }: { blankId: string }) => {
    const current = byBlank.get(blankId);
    const currentIndex = current ? q.options.findIndex((o) => o.key === current) : -1;
    return (
      <BlankPill
        blankId={blankId}
        no={noOf.get(blankId) ?? 0}
        answeredIndex={currentIndex}
        answeredText={current !== undefined ? textOf(contentOf.get(current)) : undefined}
        options={q.options}
        disabled={disabled}
        onPick={(optionKey) => emit(blankId, optionKey)}
        onRemove={() => emit(blankId, undefined)}
      />
    );
  };

  const editorValue: unknown = (q as { editorValue?: unknown }).editorValue ?? null;
  // AST có thể thiếu node blank (schema v1 không chính thức hoá editorValue) —
  // blank chưa render inline rơi vào danh sách dưới đề (như TextBlank).
  const renderedBlankIds = new Set<string>();
  const body = renderEditorValue(editorValue, (slot) => {
    renderedBlankIds.add(slot.blankId);
    return renderPill(slot);
  });
  const missingBlanks = [...q.blanks].filter((b) => !renderedBlankIds.has(b.id)).sort((a, b) => a.no - b.no);

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <QuestionCard mobile={mobile} testId="select-into-blank-card">
        {body}
        {missingBlanks.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {missingBlanks.map((b) => (
              <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {renderPill({ blankId: b.id })}
              </div>
            ))}
          </div>
        )}
        {/* Bank — doltech OptionContentDraggable withItemInline */}
        <div style={{ display: 'grid', gap: 8, marginTop: 32 }}>
          <span className="wkq-panel-label" style={{ ...text14Bold, textTransform: 'uppercase', color: Q.ink }}>
            List of options
          </span>
          <div style={{ display: 'flex', flexFlow: 'row wrap', gap: 8 }}>
            {q.options.map((opt) => (
              <BankChip
                key={opt.key}
                optionKey={opt.key}
                content={opt.content}
                hidden={answers.some((a) => a.optionKey === opt.key)}
                disabled={disabled}
              />
            ))}
          </div>
        </div>
      </QuestionCard>
    </DndContext>
  );
}

function textOf(content: unknown): string | undefined {
  if (typeof content === 'string') return content;
  if (content === undefined || content === null) return undefined;
  return String(content);
}
