// 12/12. vocab-labeling — port doltech VocabLabelingPage
// (question-pages/VocabLabelingPage/components/BlockItemVocabLabeling
// ImageQuestionPanel + LabelingOptionDrag): ảnh + label blank ĐỊNH VỊ
// ABSOLUTE trên ảnh — toạ độ % = 100*x/containerWidth, 100*y/containerHeight
// (doltech tính yPercentage/xPercentage từ questionConfig). Ô label =
// ui/ItemLabelBlank: pill radius 999, viền 2px DASHED primaryAlpha60,
// content padding 8px 12px nền white60 inset white90; filled = dashed
// blueAlpha80 + remove ✕ (-8,-8); drag-over = blueAlpha70. Bank = option
// card kéo được (ExerciseDragAndDropOptionCard) — @dnd-kit draggable +
// droppable; CLICK option → spot để a11y (không thay thế drag, bổ trợ).
//
// Value contract (HOI-9): pairs-map — Record<positionKey, optionKey>.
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

import type { VocabLabelingQuestion } from '../types';
import { asPairsMap } from '../types';
import type { ExerciseRendererProps } from '../registry';
import { ExerciseCard, ExerciseHeading, useExerciseStyles } from './shared';
import { colorsV2 } from '../../../dol-theme';

const DRAG_ID_PREFIX = 'label-option:';

function DraggableOption({
  optionKey,
  value,
  used,
  disabled,
}: {
  optionKey: string;
  value: string;
  used: boolean;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${DRAG_ID_PREFIX}${optionKey}`,
    disabled: disabled || used,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-testid={`label-option-${optionKey}`}
      aria-disabled={used || disabled || undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '8px 12px',
        backgroundColor: colorsV2.white100,
        color: colorsV2.neutral180,
        borderRadius: 999,
        border: `1px solid ${used ? colorsV2.neutral20 : colorsV2.blue60}`,
        opacity: isDragging ? 0.4 : used ? 0.35 : 1,
        cursor: disabled || used ? 'default' : 'grab',
        userSelect: 'none',
        touchAction: 'none',
        fontSize: 14,
        lineHeight: '20px',
        fontWeight: 600,
      }}
    >
      {value}
    </div>
  );
}

function LabelSpot({
  spotKey,
  top,
  left,
  text,
  filled,
  isOver,
  disabled,
  onRemove,
  onSelect,
}: {
  spotKey: string;
  top: string;
  left: string;
  text?: string;
  filled: boolean;
  isOver: boolean;
  disabled?: boolean;
  onRemove?: () => void;
  /** Click ô trống khi đang chọn option (a11y — thay cho drag). */
  onSelect?: () => void;
}) {
  const { setNodeRef } = useDroppable({ id: spotKey });
  return (
    <div
      ref={setNodeRef}
      data-testid={`label-spot-${spotKey}`}
      onClick={() => {
        if (filled) return;
        onSelect?.();
      }}
      className={[
        'wke-label-blank',
        filled ? 'filled' : '',
        isOver ? 'drag-over' : '',
        disabled ? 'readonly' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        position: 'absolute',
        top,
        left,
        padding: 4,
        borderRadius: 999,
        // jsdom getComputedStyle không resolve stylesheet → border mặc định
        // (dashed primaryAlpha60) phải inline; inline cũng phải theo state để
        // không che rule .filled/.drag-over (dashed blueAlpha80) của stylesheet.
        border: `2px dashed ${filled || isOver ? colorsV2.blueAlpha80 : colorsV2.primaryAlpha60}`,
        boxShadow: `0 4px 6px 0 ${colorsV2.neutralDarkAlpha5}, 16px 28px 0px 0px ${colorsV2.neutralDarkAlpha5}, 8px 16px 0px 0px ${colorsV2.neutralDarkAlpha5}, 2px 4px 0px 0px ${colorsV2.neutralDarkAlpha5}`,
      }}
    >
      <span className="wke-label-content" style={{ display: 'inline-flex', padding: '8px 12px', borderRadius: 999, backgroundColor: colorsV2.white60, boxShadow: `0 0 10px 0 ${colorsV2.white90} inset` }}>
        <span
          className="wke-label-text"
          style={{
            minWidth: filled ? undefined : 106,
            minHeight: 32,
            padding: '4px 8px',
            color: colorsV2.neutral180,
            fontSize: 14,
            lineHeight: '20px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          {text ?? ''}
        </span>
      </span>
      {filled && !disabled ? (
        <span
          role="button"
          aria-label="Gỡ nhãn"
          data-testid={`label-remove-${spotKey}`}
          className="wke-label-remove"
          onClick={(e) => {
            e.stopPropagation();
            onRemove?.();
          }}
          style={{
            position: 'absolute',
            top: -8,
            right: -8,
            width: 24,
            height: 24,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 999,
            backgroundColor: colorsV2.white100,
            border: `1px solid ${colorsV2.neutral40}`,
            cursor: 'pointer',
            fontSize: 12,
            color: colorsV2.neutral140,
          }}
        >
          ✕
        </span>
      ) : null}
    </div>
  );
}

export function VocabLabeling({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabLabelingQuestion;
  const answers = asPairsMap(value);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  const usedOptions = new Set(Object.values(answers));
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [overSpot, setOverSpot] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor));

  const place = (spotKey: string, optionKey?: string) => {
    const key = optionKey ?? pickedOption;
    if (disabled || !key || usedOptions.has(key)) return;
    onChange({ ...answers, [spotKey]: key });
    setPickedOption(null);
  };
  const remove = (spotKey: string) => {
    if (disabled) return;
    const next = { ...answers };
    delete next[spotKey];
    onChange(next);
  };

  const onDragEnd = (event: DragEndEvent) => {
    setOverSpot(null);
    const { active, over } = event;
    if (!over) return;
    const optionKey = String(active.id).startsWith(DRAG_ID_PREFIX)
      ? String(active.id).slice(DRAG_ID_PREFIX.length)
      : undefined;
    if (optionKey) place(String(over.id), optionKey);
  };

  return (
    <ExerciseCard testId="vocab-labeling-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      <DndContext
        sensors={sensors}
        onDragEnd={onDragEnd}
        onDragOver={(event) => setOverSpot(event.over ? String(event.over.id) : null)}
      >
        {/* Ảnh + spots định vị tuyệt đối — doltech MainContent/Image */}
        <div
          className="vocab-labeling-image"
          data-testid="vocab-labeling-canvas"
          style={{ position: 'relative', display: 'inline-block', maxWidth: '100%' }}
        >
          <img
            src={q.image.path}
            alt={q.image.name ?? ''}
            style={{ maxWidth: '100%', maxHeight: 500, borderRadius: 16, display: 'block' }}
          />
          {q.spots.map((spot) => {
            const optionKey = answers[spot.key];
            return (
              <LabelSpot
                key={spot.key}
                spotKey={spot.key}
                top={`${(100 * spot.y) / q.containerHeight}%`}
                left={`${(100 * spot.x) / q.containerWidth}%`}
                text={optionKey ? valueOf.get(optionKey) : undefined}
                filled={Boolean(optionKey)}
                isOver={overSpot === spot.key}
                disabled={disabled}
                onRemove={() => remove(spot.key)}
                onSelect={() => place(spot.key)}
              />
            );
          })}
        </div>
        {/* Bank option kéo được (+ click-to-place a11y) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 16 }}>
          {q.options.map((option) => (
            <span
              key={option.key}
              onClick={() => {
                if (disabled || usedOptions.has(option.key)) return;
                setPickedOption((prev) => (prev === option.key ? null : option.key));
              }}
              style={{
                outline:
                  pickedOption === option.key ? `2px solid ${colorsV2.blue100}` : undefined,
                outlineOffset: 2,
                borderRadius: 999,
                cursor: disabled || usedOptions.has(option.key) ? 'default' : 'pointer',
              }}
            >
              <DraggableOption
                optionKey={option.key}
                value={option.value}
                used={usedOptions.has(option.key)}
                disabled={disabled}
              />
            </span>
          ))}
        </div>
      </DndContext>
    </ExerciseCard>
  );
}
