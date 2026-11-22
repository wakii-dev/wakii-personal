// ResultPalette — jump-to-question palette (port doltech QuestionPalletes.tsx
// + QuestionNumberButton isV2 typeStylesV2/sizeStyles).
//
// Chip spec doltech (typeStylesV2, size medium 38x28, radius 10, 700 14/20):
//   wrong   → bg primary20, chữ primary100          (markedStatus WRONG)
//   correct → bg green20, chữ green100              (markedStatus CORRECT)
//   missed  → bg black5, chữ black100               (markedStatus MISSING)
//   default → bg white100, viền neutral40, chữ black80
// selected/hover → outline 1px màu semantic (green100/primary100/black80).
import type { CSSProperties } from 'react';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { PaletteStatus } from './model';

/** Chip state → màu doltech typeStylesV2 (key = class type-<state>). */
export const PALETTE_COLORS: Record<PaletteStatus, { bg: string; color: string; outline: string }> = {
  correct: { bg: colorsV2.green20, color: colorsV2.green100, outline: colorsV2.green100 },
  wrong: { bg: colorsV2.primary20, color: colorsV2.primary100, outline: colorsV2.primary100 },
  skipped: { bg: colorsV2.black5, color: colorsV2.black100, outline: colorsV2.black80 },
  pending: { bg: colorsV2.gray20, color: colorsV2.black40, outline: colorsV2.black40 },
};

export interface PaletteItem {
  /** Số câu hiển thị (đánh số liên tục qua section — như `no` doltech). */
  no: number;
  status: PaletteStatus;
}

export interface PaletteGroup {
  /** Header nhóm — doltech QuestionPalletes: "Passage 1"/"Section 2". */
  title?: string;
  items: PaletteItem[];
}

export interface ResultPaletteProps {
  groups: PaletteGroup[];
  /** Số câu đang chọn — chip hiện outline (selected doltech). */
  currentNo?: number;
  onSelect?: (no: number) => void;
  /** Bố cục sidebar (grid 5-7 cột ≥1280) hay footer bar (flex ngang). */
  variant?: 'sidebar' | 'bar';
}

/** 1 chip số câu — QuestionNumberButton isV2 size medium. */
export function QuestionNumberChip({
  no,
  status,
  selected,
  onSelect,
}: {
  no: number;
  status: PaletteStatus;
  selected: boolean;
  onSelect?: () => void;
}) {
  const c = PALETTE_COLORS[status];
  const style: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
    height: 28,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colorsV2.white100,
    backgroundColor: c.bg,
    color: c.color,
    fontWeight: 700,
    fontSize: 14,
    lineHeight: '20px',
    padding: 4,
    cursor: onSelect ? 'pointer' : 'default',
    userSelect: 'none',
    outline: selected ? `1px solid ${c.outline}` : undefined,
    outlineOffset: 0,
  };
  return (
    <button
      type="button"
      className={`question-no-${no}`}
      data-testid={`palette-chip-${no}`}
      data-status={status}
      aria-pressed={selected}
      aria-label={`Câu ${no} — ${status}`}
      style={style}
      onClick={onSelect}
    >
      {no}
    </button>
  );
}

/** Palette nhóm theo section — cấu trúc QuestionPalletes (fullTest: header + grid). */
export function ResultPalette({ groups, currentNo, onSelect, variant = 'bar' }: ResultPaletteProps) {
  return (
    <div
      className={variant === 'sidebar' ? 'question-palletes fullTest' : 'question-palletes'}
      style={
        variant === 'sidebar'
          ? { display: 'grid', gap: 12 }
          : { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap', overflowX: 'auto', padding: '2px 0' }
      }
    >
      {groups.map((group, gi) => (
        <section key={group.title ?? gi} className="question-test-section" style={{ flex: 1 }}>
          {group.title ? (
            <h6
              className="question-test-section-header"
              style={{
                margin: '0 0 8px',
                fontWeight: 600,
                fontSize: 10,
                lineHeight: '12px',
                textTransform: 'uppercase',
                color: colorsV2.neutralPrimary,
              }}
            >
              {group.title}
            </h6>
          ) : null}
          <div
            className="question-section"
            style={
              variant === 'sidebar'
                ? { display: 'flex', flexWrap: 'wrap', gap: 8 }
                : { display: 'flex', flexWrap: 'nowrap', gap: 8 }
            }
          >
            {group.items.map((item) => (
              <QuestionNumberChip
                key={item.no}
                no={item.no}
                status={item.status}
                selected={currentNo === item.no}
                onSelect={onSelect ? () => onSelect(item.no) : undefined}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
