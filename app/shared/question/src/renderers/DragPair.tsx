// S7 drag-pair — doltech DragInAnswerV2 (libs/domains/ielts-test/src/ui/
// questionsV2/DragInAnswerV2.tsx) + DragInV2 (libs/ui QuestionWithSpotsV2):
// ảnh (radius 8) với spot pill blur (số câu + dashed pill "Drop or Select" /
// text đáp án accent + × gỡ trên hover), bank panel OptionContentDraggable
// (chip dashed, option đã dùng ẨN), DragOverlay chip DraggingItem (radius 12,
// viền solid, shadow, drag icon). Sensors 1:1: Mouse 3px/200ms + Touch 250ms
// + Keyboard.
//
// Mobile (DoTestDragInAnswerMobileV2): KHÔNG drag — ảnh chỉ có spot marker số
// (SpotItem), dưới là list "ANSWERS" per spot: QuestionV2 + QuestionItemSelect-
// Bordered pill "Select answer"/text đáp án → popover chọn. Vẫn khác interaction
// desktop (drag→tap-select popover) → mobileVariant registration giữ nguyên.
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

import type { DragPairQuestion } from '../schema/semantics';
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
  text14,
  text14Bold,
  usePopover,
} from './shared';

type DragPairValue = DragPairQuestion['userAnswers'];
type PairOption = DragPairQuestion['options'][number];

function assign(values: DragPairValue, spotId: string, optionKey: string): DragPairValue {
  // 1 option chỉ nằm 1 spot; 1 spot chỉ 1 option — thay cả hai phía
  const rest = values.filter((a) => a.spotId !== spotId && a.optionKey !== optionKey);
  return [...rest, { spotId, optionKey }];
}

function placedOf(q: DragPairQuestion, values: DragPairValue, spotId: string): PairOption | undefined {
  const hit = values.find((a) => a.spotId === spotId);
  return hit ? q.options.find((o) => o.key === hit.optionKey) : undefined;
}

// ── Desktop ──────────────────────────────────────────────────────────────────

/** Spot pill trên ảnh — doltech DroppableSpot (DragInV2): DropItem blur pill
 * (radius 12, nền trắng 80%) + DropStyled dashed inner (radius 10). */
function Spot({
  id,
  no,
  x,
  y,
  placedText,
  disabled,
  onRemove,
  onPick,
  options,
}: {
  id: string;
  no: number;
  x: number;
  y: number;
  placedText?: string;
  disabled?: boolean;
  onRemove: () => void;
  onPick: (optionKey: string) => void;
  options: PairOption[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const answered = placedText !== undefined;
  return (
    <div
      ref={ref}
      style={{
        position: 'absolute',
        left: `${x}%`,
        top: `${y}%`,
        transform: 'translate(-50%, -50%)',
        zIndex: 1,
      }}
    >
      <div
        className="wkq-spot"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '4px 4px 4px 6px',
          borderRadius: 12,
          background: 'rgba(255, 255, 255, 0.8)',
          backdropFilter: 'blur(10px)',
        }}
      >
        <QuestionNo no={no} />
        <span ref={setNodeRef} style={{ display: 'inline-flex', position: 'relative' }}>
          <button
            type="button"
            className={`wkq-spot-inner${answered ? ' answered' : ''}${isOver ? ' over' : ''}`}
            aria-label={`Vị trí ${no}${answered ? ' — đã đặt' : ' — Drop or Select'}`}
            aria-haspopup="listbox"
            aria-expanded={open}
            disabled={disabled}
            onClick={() => setOpen(!open)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '0 6px',
              borderRadius: 10,
              borderWidth: 1, borderStyle: 'dashed', borderColor: isOver ? Q.accent : Q.ink4,
              background: isOver ? Q.tint : 'transparent',
              cursor: disabled ? 'default' : 'pointer',
              font: 'inherit',
              minWidth: answered ? undefined : 70,
            }}
          >
            {answered ? (
              <>
                <span style={{ ...text14, color: Q.accent }}>{placedText}</span>
                <span
                  className="wkq-remove remove-box"
                  role="button"
                  aria-label={`Gỡ đáp án vị trí ${no}`}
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
              <span style={{ ...text14, color: isOver ? Q.accent : Q.ink3 }}>Drop or Select</span>
            )}
          </button>
          {open && (
            <div
              role="listbox"
              aria-label={`Danh sách đáp án vị trí ${no}`}
              style={{ ...OptionPanelStyle, top: 'calc(100% + 4px)', left: 0 }}
            >
              <span className="wkq-panel-label" style={{ ...text14, color: Q.ink3 }}>
                {options.length} OPTIONS
              </span>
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
      </div>
    </div>
  );
}

/** Chip trong bank — doltech OptionContentDraggable Item (dashed radius 12). */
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

/** Chip nổi khi kéo — doltech DraggingItem (radius 12, viền solid, shadow). */
function DragOverlayChip({ content }: { content: unknown }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px 4px 4px',
        borderRadius: 12,
        borderWidth: 1, borderStyle: 'solid', borderColor: Q.ink4,
        background: Q.surface,
        boxShadow: Q.shadowLift,
      }}
    >
      <DragGlyph />
      <span style={text14}>
        <OptionContent content={content} />
      </span>
    </span>
  );
}

export function DragPair({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as DragPairQuestion;
  const mobile = useMediaQuery(MOBILE_QUERY);
  const values = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as DragPairValue;
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3, tolerance: 15, delay: 200 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
  );
  const placed = new Set(values.map((a) => a.optionKey));

  function onDragEnd(event: DragEndEvent) {
    setActiveKey(null);
    const spotId = event.over?.id;
    const optionKey = event.active.id;
    if (typeof spotId === 'string' && typeof optionKey === 'string') {
      onChange(assign(values, spotId, optionKey));
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActiveKey(String(e.active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveKey(null)}
      autoScroll
    >
      <QuestionCard mobile={mobile} pad={false} testId="drag-pair-card">
        <div style={{ display: 'grid', gridTemplateColumns: mobile ? 'minmax(0, 1fr)' : 'minmax(0, 788px) minmax(0, 320px)', gap: 16, padding: mobile ? '16px 12px' : 20, alignSelf: mobile ? undefined : 'center' }}>
          <div style={{ position: 'relative', alignSelf: 'center', margin: '0 auto' }}>
            <img
              src={q.imageRef}
              alt="Question"
              style={{ width: '100%', maxWidth: 788, borderRadius: 8, display: 'block' }}
            />
            {q.spots.map((spot, i) => {
              const placedOption = placedOf(q, values, spot.id);
              return (
                <Spot
                  key={spot.id}
                  id={spot.id}
                  no={i + 1}
                  x={spot.x}
                  y={spot.y}
                  placedText={
                    placedOption
                      ? typeof placedOption.content === 'string'
                        ? placedOption.content
                        : `Lựa chọn ${placedOption.key.toUpperCase()}`
                      : undefined
                  }
                  disabled={disabled}
                  onRemove={() => onChange(values.filter((a) => a.spotId !== spot.id))}
                  onPick={(optionKey) => onChange(assign(values, spot.id, optionKey))}
                  options={q.options}
                />
              );
            })}
          </div>
          {/* Bank panel — doltech OptionWrapper sticky (radius 16, border, shadow) */}
          <div
            style={{
              padding: 16,
              borderRadius: 16,
              borderWidth: 1, borderStyle: 'solid', borderColor: Q.line,
              background: Q.surface,
              boxShadow: Q.shadowLift,
              display: 'grid',
              gap: 8,
              alignContent: 'start',
              height: 'fit-content',
            }}
          >
            <span className="wkq-panel-label" style={{ ...text14Bold, textTransform: 'uppercase', color: Q.ink }}>
              Kéo option vào câu hỏi
            </span>
            <div style={{ display: 'flex', flexFlow: 'row wrap', gap: 8 }}>
              {q.options.map((opt) => (
                <BankChip key={opt.key} optionKey={opt.key} content={opt.content} hidden={placed.has(opt.key)} disabled={disabled} />
              ))}
            </div>
          </div>
        </div>
      </QuestionCard>
      <DragOverlay>
        {activeKey && (
          <DragOverlayChip
            content={q.options.find((o) => o.key === activeKey)?.content ?? ''}
          />
        )}
      </DragOverlay>
    </DndContext>
  );
}

// ── Mobile — doltech DoTestDragInAnswerMobileV2 ──────────────────────────────

/** Marker số trên ảnh — doltech MobileSpot → SpotItem (QuestionV2 no). */
function MobileSpotMarker({ no, x, y, answered }: { no: number; x: number; y: number; answered: boolean }) {
  return (
    <span
      className={`spot-item${answered ? ' answered' : ''}`}
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: `${x}%`,
        top: `${y}%`,
        transform: 'translate(-50%, -50%)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 24,
        height: 24,
        padding: '0 6px',
        borderRadius: Q.rPill,
        background: answered ? Q.accent : 'rgba(0, 0, 0, 0.8)',
        color: '#fff',
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {no}
    </span>
  );
}

/** Mobile — doltech DoTestDragInAnswerMobileV2: marker số trên ảnh + list
 * "ANSWERS" per spot (QuestionV2 + QuestionItemSelectBordered → popover). */
export function DragPairMobile({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as DragPairQuestion;
  const values = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as DragPairValue;

  return (
    <div style={{ display: 'grid', gap: 8, padding: 16, background: Q.surface }}>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <div style={{ position: 'relative' }}>
          <img
            src={q.imageRef}
            alt="Question"
            style={{ maxWidth: '100%', height: 'auto', borderRadius: 8, display: 'block' }}
          />
          {q.spots.map((spot, i) => (
            <MobileSpotMarker
              key={spot.id}
              no={i + 1}
              x={spot.x}
              y={spot.y}
              answered={values.some((a) => a.spotId === spot.id)}
            />
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        <span className="wkq-panel-label" style={text14Bold}>
          ANSWERS
        </span>
        {q.spots.map((spot, i) => (
          <MobileSpotSelect
            key={spot.id}
            no={i + 1}
            placed={placedOf(q, values, spot.id)}
            options={q.options}
            disabled={disabled}
            onPick={(optionKey) => onChange(assign(values, spot.id, optionKey))}
            onRemove={() => onChange(values.filter((a) => a.spotId !== spot.id))}
          />
        ))}
      </div>
    </div>
  );
}

/** QuestionItemSelectBordered — pill radius 16 dashed, "Select answer"/text
 * accent + chevron → popover OptionSelectItem. */
function MobileSpotSelect({
  no,
  placed,
  options,
  disabled,
  onPick,
  onRemove,
}: {
  no: number;
  placed?: PairOption;
  options: PairOption[];
  disabled?: boolean;
  onPick: (optionKey: string) => void;
  onRemove: () => void;
}) {
  const { open, setOpen, ref } = usePopover();
  return (
    <span ref={ref} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', alignItems: 'center', rowGap: 8 }}>
      <QuestionNo no={no} />
      <span style={{ position: 'relative', display: 'inline-flex', margin: '0 8px' }}>
        <button
          type="button"
          className={`question-item-select-bordered wkq-pill${placed ? ' answered actived-text' : ''}${open ? ' open' : ''}`}
          aria-label={`Chọn đáp án cho vị trí ${no}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen(!open)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 4,
            width: '100%',
            padding: '8px 12px',
            borderRadius: 16,
            borderWidth: 1, borderStyle: 'dashed', borderColor: placed ? Q.accentHi : Q.ink4,
            background: placed ? Q.tint : Q.surface,
            cursor: disabled ? 'default' : 'pointer',
            font: 'inherit',
          }}
        >
          {placed ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ ...text14, color: Q.accent }}>
                <OptionContent content={placed.content} />
              </span>
              <span
                className="wkq-remove remove-box"
                role="button"
                aria-label={`Gỡ đáp án vị trí ${no}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove();
                }}
                style={{
                  width: 20,
                  height: 20,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: Q.r2,
                  background: Q.dangerTint,
                  color: Q.danger,
                  fontSize: 11,
                  lineHeight: 1,
                }}
              >
                ✕
              </span>
            </span>
          ) : (
            <span style={{ ...text14, color: Q.ink3 }}>Select answer</span>
          )}
          <span aria-hidden="true" style={{ color: Q.ink4, fontSize: 12 }}>▾</span>
        </button>
        {open && (
          <div
            role="listbox"
            aria-label={`Danh sách đáp án vị trí ${no}`}
            style={{ ...OptionPanelStyle, top: 'calc(100% + 4px)', left: 0, right: 0 }}
          >
            <span className="wkq-panel-label" style={{ ...text14, color: Q.ink3 }}>
              {options.length} OPTIONS
            </span>
            {options.map((opt, oi) => (
              <OptionSelectItem
                key={opt.key}
                index={oi}
                text={opt.content}
                selected={placed?.key === opt.key}
                onSelect={() => {
                  onPick(opt.key);
                  setOpen(false);
                }}
              />
            ))}
          </div>
        )}
      </span>
    </span>
  );
}
