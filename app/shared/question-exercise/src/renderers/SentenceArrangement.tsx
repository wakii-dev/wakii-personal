// 7/12. sentence-arrangement — port doltech SentenceArrangementPage
// (question-pages/SentenceArrangementPage/components/BlockItemSentence
// ArrangementAnswer/AnswerArrangement): @dnd-kit sortable TOÀN row
// (PointerSensor + KeyboardSensor sortableKeyboardCoordinates, closestCenter,
// verticalListSortingStrategy — KHÔNG nút mũi tên), row = ExerciseOptionLayout
// (padding `12px 16px 12px 12px`, radius 16) + drag icon phải + chip số
// (numbering.content nếu có, số thứ tự nếu không). Chưa trả lời → fallback
// thứ tự options gốc (doltech currentUserAnswers).
//
// Value contract (HOI-9): ordered-ids — mảng option key theo thứ tự.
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

import type { SentenceArrangementQuestion } from '../types';
import { asOrderedIds } from '../types';
import type { ExerciseRendererProps } from '../registry';
import {
  DragGlyph,
  ExerciseCard,
  ExerciseHeading,
  NumberChip,
  useExerciseStyles,
} from './shared';
import { colorsV2, shadows } from '../../../dol-theme';

function SortableRow({
  id,
  no,
  text,
  disabled,
}: {
  id: string;
  no: string | number;
  text: string;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-testid={`arrange-row-${id}`}
      aria-roledescription="sortable"
      style={{
        display: 'flex',
        alignItems: 'center',
        columnGap: 16,
        padding: '12px 16px 12px 12px',
        backgroundColor: colorsV2.white100,
        border: `1px solid ${colorsV2.gray20}`,
        borderRadius: 16,
        cursor: disabled ? 'default' : 'grab',
        userSelect: 'none',
        touchAction: 'none',
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 3 : undefined,
        boxShadow: isDragging ? shadows.zIndex2 : undefined,
        position: 'relative',
      }}
    >
      <NumberChip label={no} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 16, lineHeight: '24px', fontWeight: 500, color: colorsV2.neutral180 }}>
        {text}
      </span>
      <DragGlyph />
    </div>
  );
}

export function SentenceArrangement({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as SentenceArrangementQuestion;
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  const withNumbering = Boolean(q.numbering && q.numbering.length > 0);
  // doltech currentUserAnswers: fallback = thứ tự options gốc
  const sequence = asOrderedIds(value);
  const current = sequence.length === q.options.length
    ? sequence
    : q.options.map((o) => o.key);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = current.indexOf(String(active.id));
    const to = current.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    onChange(arrayMove(current, from, to));
  };

  return (
    <ExerciseCard testId="sentence-arrangement-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={current} strategy={verticalListSortingStrategy}>
          <div style={{ display: 'grid', gap: 12 }} className="block-item-sentence-arrangement-answer">
            {current.map((key, index) => (
              <SortableRow
                key={key}
                id={key}
                no={withNumbering ? (q.numbering?.[index] ?? index + 1) : index + 1}
                text={valueOf.get(key) ?? ''}
                disabled={disabled}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </ExerciseCard>
  );
}
