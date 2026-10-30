// S7 drag-pair — kéo option vào spot trên ảnh (§21.1 "@dnd-kit (desktop)").
// Legacy: DRAG_IN/DRAG_OUT/DRAG_IN_GAP_FILL (V2 gap-fill variant) — spots(x,y)
// × options, x/y PHẦN TRĂM 0–100 so khung ảnh.
//
// Mobile policy (Step 3): legacy questionMobileV2 (DoTestDragInAnswerMobileV2 /
// DoTestDragOutAnswerMobileV2) KHÔNG drag — dùng QuestionItemSelectBordered
// tap-select (đọc legacy 2026-10-31) → ĐÚNG điều kiện đăng ký mobileVariant
// "khác interaction (drag→tap-select)". Desktop drag với @dnd-kit; mobile =
// tap option → tap spot.
import { useState } from 'react';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';

import type { DragPairQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { OptionContent, stackStyle } from './shared';

type DragPairValue = DragPairQuestion['userAnswers'];
type PairOption = DragPairQuestion['options'][number];
/** Option đã đặt lên spot — kèm content để render chip. */
interface PlacedOption {
  spotId: string;
  optionKey: string;
  content: unknown;
}

function assign(values: DragPairValue, spotId: string, optionKey: string): DragPairValue {
  // 1 option chỉ nằm 1 spot; 1 spot chỉ 1 option — thay cả hai phía
  const rest = values.filter((a) => a.spotId !== spotId && a.optionKey !== optionKey);
  return [...rest, { spotId, optionKey }];
}

function bankOf(q: DragPairQuestion, values: DragPairValue) {
  const placed = new Set(values.map((a) => a.optionKey));
  return q.options.filter((o) => !placed.has(o.key));
}

function DragChip({
  option,
  disabled,
  selected,
  onSelect,
}: {
  option: PairOption;
  disabled?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: option.key,
    disabled,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      disabled={disabled}
      {...attributes}
      {...listeners}
      onClick={onSelect}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 12px',
        borderRadius: 999,
        border: '1px solid var(--wk-color-line, #d4d4d8)',
        background: selected
          ? 'var(--wk-color-primary-light, #dbeafe)'
          : 'var(--wk-color-s1, #fff)',
        cursor: disabled ? 'default' : 'grab',
        opacity: isDragging ? 0.5 : 1,
        fontSize: 13,
        touchAction: 'none',
      }}
    >
      <OptionContent content={option.content} />
    </button>
  );
}

function Spot({
  id,
  no,
  x,
  y,
  placed,
  disabled,
  onTapPlace,
}: {
  id: string;
  no: number;
  x: number;
  y: number;
  placed?: PlacedOption;
  disabled?: boolean;
  onTapPlace?: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <button
      ref={setNodeRef}
      type="button"
      disabled={disabled}
      onClick={onTapPlace}
      aria-label={`Vị trí ${no}${placed ? ' — đã đặt' : ' — trống'}`}
      style={{
        position: 'absolute',
        left: `${x}%`,
        top: `${y}%`,
        transform: 'translate(-50%, -50%)',
        minWidth: 32,
        height: 32,
        padding: '0 8px',
        borderRadius: 999,
        border: `2px ${placed ? 'solid' : 'dashed'} ${isOver ? 'var(--wk-color-primary, #2563eb)' : 'var(--wk-color-line, #a1a1aa)'}`,
        background: placed ? 'var(--wk-color-primary-light, #dbeafe)' : 'rgba(255,255,255,0.85)',
        fontSize: 12,
        fontWeight: 600,
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      {placed ? <OptionContent content={placed.content} /> : no}
    </button>
  );
}

/** Đáp án đang đặt trên spot (kèm content option để hiển thị chip). */
function placedOf(q: DragPairQuestion, values: DragPairValue, spotId: string): PlacedOption | undefined {
  const hit = values.find((a) => a.spotId === spotId);
  if (!hit) return undefined;
  const option = q.options.find((o) => o.key === hit.optionKey);
  return option ? { ...hit, content: option.content } : undefined;
}

/** Desktop — drag option → spot (@dnd-kit). Click chip đã đặt = gỡ về bank. */
export function DragPair({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as DragPairQuestion;
  const values = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as DragPairValue;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  function onDragEnd(event: DragEndEvent) {
    const spotId = event.over?.id;
    const optionKey = event.active.id;
    if (typeof spotId === 'string' && typeof optionKey === 'string') {
      onChange(assign(values, spotId, optionKey));
    }
  }

  function removeAt(spotId: string) {
    onChange(values.filter((a) => a.spotId !== spotId));
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div style={stackStyle}>
        <div style={{ position: 'relative' }}>
          <img
            src={q.imageRef}
            alt="Question"
            style={{ width: '100%', maxWidth: 560, borderRadius: 8, display: 'block' }}
          />
          {q.spots.map((spot, i) => {
            const placed = placedOf(q, values, spot.id);
            return (
              <Spot
                key={spot.id}
                id={spot.id}
                no={i + 1}
                x={spot.x}
                y={spot.y}
                placed={placed}
                disabled={disabled}
                onTapPlace={placed ? () => removeAt(spot.id) : undefined}
              />
            );
          })}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 0' }}>
          {bankOf(q, values).map((option) => (
            <DragChip key={option.key} option={option} disabled={disabled} />
          ))}
          {bankOf(q, values).length === 0 && (
            <span style={{ fontSize: 12, color: 'var(--wk-color-ink3, #71717a)' }}>
              Đã dùng hết đáp án — bấm vào đáp án đã đặt để gỡ.
            </span>
          )}
        </div>
      </div>
    </DndContext>
  );
}

/** Mobile — tap-select (legacy DoTest*MobileV2): tap option → tap spot. */
export function DragPairMobile({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as DragPairQuestion;
  const values = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as DragPairValue;
  const [picked, setPicked] = useState<string | undefined>(undefined);

  return (
    <div style={stackStyle}>
      <div style={{ position: 'relative' }}>
        <img
          src={q.imageRef}
          alt="Question"
          style={{ width: '100%', maxWidth: 560, borderRadius: 8, display: 'block' }}
        />
        {q.spots.map((spot, i) => {
          const placed = placedOf(q, values, spot.id);
          return (
            <Spot
              key={spot.id}
              id={spot.id}
              no={i + 1}
              x={spot.x}
              y={spot.y}
              placed={placed}
              disabled={disabled}
              onTapPlace={() => {
                if (placed) {
                  onChange(values.filter((a) => a.spotId !== spot.id));
                } else if (picked) {
                  onChange(assign(values, spot.id, picked));
                  setPicked(undefined);
                }
              }}
            />
          );
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 0' }}>
        {bankOf(q, values).map((option) => (
          <DragChip
            key={option.key}
            option={option}
            disabled={disabled}
            selected={picked === option.key}
            onSelect={() => setPicked(picked === option.key ? undefined : option.key)}
          />
        ))}
      </div>
      <span style={{ fontSize: 12, color: 'var(--wk-color-ink3, #71717a)' }}>
        {picked ? 'Chọn vị trí trên ảnh để đặt đáp án.' : 'Chạm một đáp án rồi chạm vị trí trên ảnh.'}
      </span>
    </div>
  );
}
