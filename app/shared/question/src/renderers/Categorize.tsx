// S10 categorize — doltech VocabCategorizePage (libs/modules/src/lib/
// entrance-test-junior/shared/exercises-question/VocabCategorizePage/):
// option cards (ExerciseDragAndDropOptionCardLayout radius 12 padding
// `8px 16px 8px 4px`, selected → tint + viền accent) + category cards
// (ExerciseCategoryCardLayout radius 24, tiêu đề bold/20-28 căn giữa,
// drag-over → viền accent). Interaction 1:1 3 state: drag / click-option →
// click-category / click-category = huỷ chọn; gán lại MOVE item
// (vocab-categorize-progress-model.setUserAnswers lọc answerKey cũ rồi thêm);
// option đã dùng ẨN khỏi bank + empty state dashed khi hết.
// KHÔNG có remove-by-click trong doltech V2 — 1:1 (unassign = không có).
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

import type { CategorizeQuestion } from '../schema/semantics';
import type { QuestionRendererProps } from '../registry';
import { DragGlyph, OptionContent, Q, ensureStyles, text14, text14Bold } from './shared';

type CategorizeValue = CategorizeQuestion['userAssignments'];

function ItemCard({
  itemId,
  content,
  hidden,
  disabled,
  selected,
  onSelect,
}: {
  itemId: string;
  content: unknown;
  hidden: boolean;
  disabled?: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: itemId,
    disabled: disabled || hidden,
  });
  // dnd-kit attributes đã gắn role="button" + aria-roledescription="draggable"
  // trên span ngoài — KHÔNG thêm role nữa (trùng accessible element).
  return (
    <span
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={disabled ? undefined : onSelect}
      aria-pressed={selected}
      className={`wkq-opt-card${selected ? ' selected' : ''}`}
      style={{
        display: hidden ? 'none' : 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '8px 16px 8px 4px',
        borderRadius: 12,
        borderWidth: 1, borderStyle: 'solid', borderColor: selected ? Q.accent : Q.line,
        background: selected ? Q.tint : Q.surface,
        cursor: disabled ? 'default' : 'grab',
        opacity: isDragging ? 0.9 : 1,
        boxShadow: isDragging ? Q.shadowLift : undefined,
        touchAction: 'none',
        userSelect: 'none',
      }}
    >
      <DragGlyph />
      <span style={text14}>
        <OptionContent content={content} />
      </span>
    </span>
  );
}

function CategoryCard({
  id,
  name,
  assigned,
  selected,
  disabled,
  onCardClick,
}: {
  id: string;
  name: string;
  assigned: Array<{ itemId: string; content: unknown }>;
  selected: boolean;
  disabled?: boolean;
  onCardClick: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      role="button"
      aria-label={name}
      aria-disabled={disabled || undefined}
      className={`wkq-cat${isOver || selected ? ' selected' : ''}`}
      onClick={disabled ? undefined : onCardClick}
      style={{
        display: 'grid',
        gridTemplateRows: 'auto minmax(0, 1fr)',
        gap: 8,
        padding: 12,
        borderRadius: 24,
        borderWidth: 1, borderStyle: 'solid', borderColor: isOver || selected ? Q.accent : Q.line,
        background: Q.surface,
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      <span
        style={{
          ...text14Bold,
          fontSize: 20,
          lineHeight: '28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '6px 0 2px',
        }}
      >
        {name}
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignContent: 'flex-start', gap: 6, minHeight: 60 }}>
        {assigned.map(({ itemId, content }) => (
          <span
            key={itemId}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 8px',
              borderRadius: 12,
              borderWidth: 1, borderStyle: 'solid', borderColor: Q.line,
              background: Q.surfaceAlt,
              fontSize: 12,
              lineHeight: '20px',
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
  ensureStyles();
  const q = question as CategorizeQuestion;
  const assignments = (Array.isArray(value) ? value : []).filter(
    (a) => a && typeof a === 'object',
  ) as CategorizeValue;
  const contentOf = new Map(q.items.map((i) => [i.id, i.content]));
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3, tolerance: 15, delay: 200 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
  );

  const assignedBy = new Map(assignments.map((a) => [a.itemId, a.categoryId]));
  const pool = q.items.filter((i) => !assignedBy.has(i.id));

  // doltech setUserAnswers(categoryId, answerKey): lọc entry cũ CỦA ITEM rồi
  // thêm vào bucket mới (re-assign = MOVE).
  function assign(itemId: string, categoryId: string) {
    const rest = assignments.filter((a) => a.itemId !== itemId);
    onChange([...rest, { itemId, categoryId }]);
  }

  function onDragEnd(event: DragEndEvent) {
    const itemId = event.active.id;
    const categoryId = event.over?.id;
    if (typeof itemId === 'string' && typeof categoryId === 'string') {
      assign(itemId, categoryId);
      setPicked(undefined);
    }
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div style={{ display: 'grid', gap: 20, paddingTop: 12 }}>
        {/* Option panel — doltech BlockItemVocabCategorizeOptionPanelInline */}
        <div style={{ display: 'grid', gap: 20, justifyContent: 'start' }}>
          <span
            className="wkq-panel-label"
            style={{ ...text14Bold, fontSize: 16, lineHeight: '24px', textTransform: 'uppercase', color: Q.ink2 }}
          >
            Đáp án ({q.items.length})
          </span>
          {pool.length === 0 ? (
            <div
              style={{
                padding: 24,
                borderWidth: 1, borderStyle: 'dashed', borderColor: Q.line,
                borderRadius: 20,
                color: Q.ink2,
                ...text14,
              }}
            >
              Đã sắp xếp xong hết đáp án.
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {pool.map((item) => (
                <ItemCard
                  key={item.id}
                  itemId={item.id}
                  content={item.content}
                  hidden={false}
                  disabled={disabled}
                  selected={picked === item.id}
                  onSelect={() => setPicked(picked === item.id ? undefined : item.id)}
                />
              ))}
            </div>
          )}
        </div>
        {/* Category grid — doltech BlockItemVocabCategorizeCategoryPanel
           (≥960: 2 cột; dưới: cuộn ngang 344px — CSS class wkq-cat-grid) */}
        <div className="wkq-cat-grid">
          {q.categories.map((category) => {
            const assigned = assignments
              .filter((a) => a.categoryId === category.id)
              .map((a) => ({ itemId: a.itemId, content: contentOf.get(a.itemId) }));
            return (
              <CategoryCard
                key={category.id}
                id={category.id}
                name={category.name}
                assigned={assigned}
                selected={picked !== undefined}
                disabled={disabled}
                onCardClick={() => {
                  // doltech state machine: có option picked → gán; không → chọn/huỷ bucket
                  if (picked) {
                    assign(picked, category.id);
                    setPicked(undefined);
                  }
                }}
              />
            );
          })}
        </div>
      </div>
    </DndContext>
  );
}
