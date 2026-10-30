// S8 ordered-list — doltech AnswerArrangement (libs/domains/exercise-v2/src/
// lib/do-exercise/question-pages/SentenceArrangementPage/.../AnswerArrangement
// .tsx) + SortableItem + ExerciseOptionLayout: TOÀN row kéo được (@dnd-kit
// sortable, PointerSensor + KeyboardSensor sortableKeyboardCoordinates,
// closestCenter, verticalListSortingStrategy) — KHÔNG nút ▲▼ (doltech không
// có; keyboard đi qua KeyboardSensor). Row: radius 16, padding `12px 16px
// 12px 12px`, viền 1px, hover nền xám; số tròn 28px nền xám; icon kéo trái
// ≥744px / phải dưới 744px (CSS media query — khớp ExerciseOptionContentText-
// Sort fromScreen(744)).
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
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
import { DragGlyph, OptionContent, Q, ensureStyles, text14 } from './shared';

type OrderedListValue = OrderedListQuestion['userSequence'];

function SortableRow({
  itemKey,
  index,
  content,
  disabled,
}: {
  itemKey: string;
  index: number;
  content: unknown;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: itemKey,
    disabled,
  });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`wkq-sort-row${isDragging ? ' dragging' : ''}`}
      style={{
        display: 'grid',
        padding: '12px 16px 12px 12px',
        borderRadius: 16,
        borderWidth: 1, borderStyle: 'solid', borderColor: Q.line,
        background: Q.surface,
        cursor: disabled ? 'default' : 'grab',
        touchAction: 'none',
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 3 : undefined,
        boxShadow: isDragging ? Q.shadowLift : undefined,
        listStyle: 'none',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, order: 1 }} className="wkq-sort-number">
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            borderRadius: Q.rPill,
            background: Q.surfaceAlt,
            color: Q.ink2,
            fontSize: 12,
            fontWeight: 600,
            flexShrink: 0,
          }}
        >
          {index + 1}
        </span>
      </span>
      <span className="wkq-sort-text" style={{ ...text14, fontSize: 16, lineHeight: '24px' }}>
        <OptionContent content={content} />
      </span>
      <span className="wkq-drag-icon" style={{ order: 2, display: 'inline-flex' }}>
        <DragGlyph />
      </span>
    </li>
  );
}

export function OrderedList({ question, value, onChange, disabled }: QuestionRendererProps) {
  ensureStyles();
  const q = question as OrderedListQuestion;
  const contentOf = new Map(q.items.map((i) => [i.key, i.content]));
  // Chưa trả lời → hiển thị thứ tự mặc định của items (doltech currentUserAnswers)
  const sequence: OrderedListValue =
    Array.isArray(value) && value.length > 0
      ? value.filter((k): k is string => typeof k === 'string')
      : q.items.map((i) => i.key);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = sequence.indexOf(String(active.id));
    const to = sequence.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    onChange(arrayMove(sequence, from, to));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={sequence} strategy={verticalListSortingStrategy}>
        <ul style={{ display: 'grid', gap: 12, margin: 0, padding: 0, maxWidth: 640 }}>
          {sequence.map((key, index) => (
            <SortableRow
              key={key}
              itemKey={key}
              index={index}
              content={contentOf.get(key)}
              disabled={disabled}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
