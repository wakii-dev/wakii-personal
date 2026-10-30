// S8 ordered-list — dnd-sortable (§21.1). Legacy 6 enum (§21.4 #3):
// ARRANGEMENT_ORGANISE_THE_PHRASES + K12 REORDER/SENTENCE_ORDERING + exercise
// SENTENCE_ARRANGEMENT/SENTENCE_BUILDING(arrange mode). Không có dedicated
// mobile variant trong legacy (questionMobileV2 không có arrangement) →
// responsive-first MỘT component: drag (@dnd-kit sortable, PointerSensor ăn
// cả touch) + nút ▲▼ (a11y/keyboard, luôn hiển thị) — KHÔNG mobileVariant.
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import type { OrderedListQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { OptionContent, stackStyle } from './shared';

type OrderedListValue = OrderedListQuestion['userSequence'];

function SortableRow({
  itemKey,
  index,
  total,
  content,
  disabled,
  onMove,
}: {
  itemKey: string;
  index: number;
  total: number;
  content: unknown;
  disabled?: boolean;
  onMove: (from: number, to: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: itemKey,
    disabled,
  });
  return (
    <li
      ref={setNodeRef}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 10px',
        borderRadius: 8,
        border: '1px solid var(--wk-color-line, #e4e4e7)',
        background: isDragging ? 'var(--wk-color-primary-light, #dbeafe)' : 'var(--wk-color-s1, #fff)',
        transform: CSS.Transform.toString(transform),
        transition,
        listStyle: 'none',
      }}
    >
      <span
        {...attributes}
        {...listeners}
        aria-label={`Kéo để đổi thứ tự mục ${index + 1}`}
        style={{
          cursor: disabled ? 'default' : 'grab',
          padding: '0 4px',
          color: 'var(--wk-color-ink3, #71717a)',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        ⠿
      </span>
      <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', minWidth: 20 }}>
        {index + 1}.
      </span>
      <span style={{ flex: 1, color: 'var(--wk-color-ink2, #3f3f46)' }}>
        <OptionContent content={content} />
      </span>
      <span style={{ display: 'flex', gap: 4 }}>
        <button
          type="button"
          disabled={disabled || index === 0}
          aria-label={`Mục ${index + 1} lên trên`}
          onClick={() => onMove(index, index - 1)}
          style={arrowButtonStyle}
        >
          ▲
        </button>
        <button
          type="button"
          disabled={disabled || index === total - 1}
          aria-label={`Mục ${index + 1} xuống dưới`}
          onClick={() => onMove(index, index + 1)}
          style={arrowButtonStyle}
        >
          ▼
        </button>
      </span>
    </li>
  );
}

const arrowButtonStyle = {
  width: 24,
  height: 24,
  borderRadius: 6,
  border: '1px solid var(--wk-color-line, #e4e4e7)',
  background: 'var(--wk-color-s1, #fff)',
  cursor: 'pointer',
  fontSize: 10,
  lineHeight: 1,
} as const;

export function OrderedList({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as OrderedListQuestion;
  const contentOf = new Map(q.items.map((i) => [i.key, i.content]));
  // Chưa trả lời → hiển thị thứ tự mặc định của items (legacy arrangement start)
  const sequence: OrderedListValue =
    Array.isArray(value) && value.length > 0
      ? value.filter((k): k is string => typeof k === 'string')
      : q.items.map((i) => i.key);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function emit(next: OrderedListValue) {
    onChange(next);
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = sequence.indexOf(String(active.id));
    const to = sequence.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    emit(arrayMove(sequence, from, to));
  }

  function onMove(from: number, to: number) {
    if (to < 0 || to >= sequence.length) return;
    emit(arrayMove(sequence, from, to));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={sequence} strategy={verticalListSortingStrategy}>
        <ul style={{ ...stackStyle, gap: 6, margin: 0, padding: 0, maxWidth: 480 }}>
          {sequence.map((key, index) => (
            <SortableRow
              key={key}
              itemKey={key}
              index={index}
              total={sequence.length}
              content={contentOf.get(key)}
              disabled={disabled}
              onMove={onMove}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
