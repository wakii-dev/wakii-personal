// S10 categorize — item → bucket (§21.1 "drag-to-bucket"). Legacy: VOCAB_CATEGORIZE
// (1 key — vocabulary quiz). Không có dedicated mobile trong legacy → responsive
// MỘT component: desktop drag (@dnd-kit), touch/a11y = tap item → tap bucket
// (affordance luôn sẵn, không phải mobileVariant — policy Step 3).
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

import type { CategorizeQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { OptionContent, stackStyle } from './shared';

type CategorizeValue = CategorizeQuestion['userAssignments'];

function ItemChip({
  itemId,
  content,
  disabled,
  selected,
  onSelect,
}: {
  itemId: string;
  content: unknown;
  disabled?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: itemId, disabled });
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
        background: selected ? 'var(--wk-color-primary-light, #dbeafe)' : 'var(--wk-color-s1, #fff)',
        cursor: disabled ? 'default' : 'grab',
        opacity: isDragging ? 0.5 : 1,
        fontSize: 13,
        touchAction: 'none',
      }}
    >
      <OptionContent content={content} />
    </button>
  );
}

function Bucket({
  id,
  name,
  assigned,
  disabled,
  onDropTarget,
}: {
  id: string;
  name: string;
  assigned: Array<{ itemId: string; content: unknown }>;
  disabled?: boolean;
  onDropTarget: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      style={{
        flex: '1 1 180px',
        minHeight: 120,
        borderRadius: 10,
        border: `2px dashed ${isOver ? 'var(--wk-color-primary, #2563eb)' : 'var(--wk-color-line, #d4d4d8)'}`,
        background: isOver ? 'var(--wk-color-primary-light, #eff6ff)' : 'var(--wk-color-s2, #fafafa)',
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={onDropTarget}
        style={{
          fontWeight: 600,
          fontSize: 13,
          background: 'transparent',
          border: 'none',
          padding: 0,
          textAlign: 'left',
          cursor: disabled ? 'default' : 'pointer',
          color: 'var(--wk-color-ink, #18181b)',
        }}
      >
        {name}
      </button>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {assigned.map(({ itemId, content }) => (
          <span
            key={itemId}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid var(--wk-color-line, #e4e4e7)',
              background: 'var(--wk-color-s1, #fff)',
              fontSize: 12,
            }}
          >
            <OptionContent content={content} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function Categorize({ question, value, onChange, disabled }: QuestionRendererProps) {
  const q = question as CategorizeQuestion;
  const assignments = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as CategorizeValue;
  const contentOf = new Map([
    ...q.items.map((i) => [i.id, i.content] as const),
    ...q.categories.map((c) => [c.id, c.name] as const),
  ]);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const assignedBy = new Map(assignments.map((a) => [a.itemId, a.categoryId]));
  const pool = q.items.filter((i) => !assignedBy.has(i.id));

  function assign(itemId: string, categoryId: string) {
    // 1 item 1 category — gỡ entry cũ của item, thêm vào bucket mới
    const rest = assignments.filter((a) => a.itemId !== itemId);
    onChange([...rest, { itemId, categoryId }]);
  }

  function removeFrom(categoryId: string) {
    onChange(assignments.filter((a) => a.categoryId !== categoryId));
  }

  function onDragEnd(event: DragEndEvent) {
    const itemId = event.active.id;
    const categoryId = event.over?.id;
    if (typeof itemId === 'string' && typeof categoryId === 'string') assign(itemId, categoryId);
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div style={stackStyle}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minHeight: 36 }}>
          {pool.map((item) => (
            <ItemChip
              key={item.id}
              itemId={item.id}
              content={item.content}
              disabled={disabled}
              selected={picked === item.id}
              onSelect={() => setPicked(picked === item.id ? undefined : item.id)}
            />
          ))}
          {pool.length === 0 && (
            <span style={{ fontSize: 12, color: 'var(--wk-color-ink3, #71717a)' }}>
              Đã phân loại hết — bấm tên bucket để gỡ cả bucket.
            </span>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {q.categories.map((category) => (
            <Bucket
              key={category.id}
              id={category.id}
              name={category.name}
              disabled={disabled}
              assigned={assignments
                .filter((a) => a.categoryId === category.id)
                .map((a) => ({ itemId: a.itemId, content: contentOf.get(a.itemId) }))}
              onDropTarget={() => {
                if (picked) {
                  assign(picked, category.id);
                  setPicked(undefined);
                } else {
                  removeFrom(category.id);
                }
              }}
            />
          ))}
        </div>
        <span style={{ fontSize: 12, color: 'var(--wk-color-ink3, #71717a)' }}>
          {picked
            ? 'Chạm một bucket để gán mục đã chọn.'
            : 'Kéo mục vào bucket — hoặc chạm mục rồi chạm bucket.'}
        </span>
      </div>
    </DndContext>
  );
}
