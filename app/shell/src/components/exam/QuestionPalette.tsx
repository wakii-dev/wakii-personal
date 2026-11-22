// QuestionPalette — chip đánh số câu (WEAVER port 1:1 doltech).
// Nguồn: QuestionBar.tsx (bar chip size large 40×40, gap 8, center) +
// AllSectionQuestionBar.tsx (grid mở rộng minmax(38px,1fr), label
// "Passage N"/"Section N", chip size medium 38×28) + QuestionNumberButton isV2
// (typeStylesV2: default white/neutral40 border, answered blue10/blue100,
// selected outline neutral80|blue100; bookmark markForReview góc phải-trên).
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { CSSProperties } from 'react';
import { paletteChipState } from './examModel';

export interface PaletteQuestion {
  no: number;
  uuid: string;
  answered: boolean;
  /** doltech question.markedForReview — chip đội bookmark nhỏ. */
  flagged?: boolean;
  current?: boolean;
}

export interface PaletteSectionData {
  key: string;
  /** "Passage 1" / "Section 2" — doltech AllSectionQuestionBar label. */
  label: string;
  questions: PaletteQuestion[];
}

type ChipSize = 'large' | 'medium';

/** Bookmark 12×13 — doltech IconSystemV2ColoredBookmarkMark (primary100). */
function BookmarkMark() {
  return (
    <svg
      viewBox="0 0 12 13"
      width={12}
      height={13}
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path
        d="M1 1.2C1 .6 1.5.2 2 .2h8c.6 0 1 .4 1 1v11.3c0 .4-.5.7-.9.4L6 9.8l-4.1 3.1c-.4.3-.9 0-.9-.4V1.2z"
        fill={colorsV2.primary100}
      />
    </svg>
  );
}

/** Chip 1 câu — QuestionNumberButton isV2 port. `answered` quyết định nền
 * (type default/answered), `current` ADD outline (doltech `.selected` là
 * outline cộng vào type, không thay nền). */
export function QuestionChip({
  no,
  answered,
  current,
  flagged,
  size = 'large',
  onClick,
}: {
  no: number;
  answered: boolean;
  current?: boolean;
  flagged?: boolean;
  size?: ChipSize;
  onClick?: () => void;
}) {
  const state = paletteChipState(answered, current === true);
  const style: CSSProperties = {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    cursor: onClick ? 'pointer' : 'default',
    userSelect: 'none',
    // typeStylesV2: border neutral40 + white + black80; answered → blue10/blue100
    border: `1px solid ${answered ? colorsV2.white100 : colorsV2.neutral40}`,
    backgroundColor: answered ? colorsV2.blue10 : colorsV2.white100,
    color: answered ? colorsV2.blue100 : colorsV2.black80,
    fontWeight: 700,
    ...(size === 'large'
      ? { minWidth: 40, width: 40, height: 40, fontSize: 16, lineHeight: '24px' }
      : { width: 38, height: 28, fontSize: 14, lineHeight: '20px' }),
    ...(state === 'current'
      ? {
          // outline 1px neutral80 (answered → blue100) — không ăn layout
          outline: `1px solid ${answered ? colorsV2.blue100 : colorsV2.neutral80}`,
          outlineOffset: 0,
        }
      : {}),
  };
  return (
    <button
      type="button"
      className="wkq-exam-chip"
      style={style}
      aria-label={`Câu ${no}${answered ? ' (đã trả lời)' : ''}`}
      aria-current={state === 'current' ? 'true' : undefined}
      onClick={onClick}
    >
      {flagged && (
        <span
          style={{
            position: 'absolute',
            top: -4,
            right: -4,
            lineHeight: 0,
            zIndex: 1,
          }}
        >
          <BookmarkMark />
        </span>
      )}
      <span style={{ fontWeight: 700 }}>{no}</span>
    </button>
  );
}

/**
 * Palette tất cả section — AllSectionQuestionBar port: mỗi section 1 label +
 * grid auto-fit minmax(38px, 1fr) gap 8. Dùng trong panel mở rộng của BottomNav
 * ("Bảng câu hỏi" — ReadingBottomInfo popover/BottomSheet).
 */
export function AllSectionQuestionPalette({
  sections,
  onSelect,
}: {
  sections: PaletteSectionData[];
  onSelect: (sectionIndex: number, questionIndex: number) => void;
}) {
  return (
    <div className="wkq-exam-palette-grid" style={{ display: 'grid', gap: 24 }}>
      {sections.map((section, sectionIndex) => (
        <div key={section.key} role="group" aria-label={section.label}>
          <p
            style={{
              margin: '0 0 16px',
              fontSize: 14,
              lineHeight: '20px',
              fontWeight: 500,
              color: colorsV2.neutralPrimary,
            }}
          >
            {section.label}
          </p>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(38px, 1fr))',
              gap: 8,
              alignItems: 'center',
            }}
          >
            {section.questions.map((q, questionIndex) => (
              <QuestionChip
                key={q.uuid}
                no={q.no}
                size="medium"
                flagged={q.flagged}
                answered={q.answered}
                current={q.current}
                onClick={() => onSelect(sectionIndex, questionIndex)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Bar chip section hiện tại — QuestionBar port (size large, flex gap 8, center).
 */
export function SectionQuestionBar({
  questions,
  onSelect,
}: {
  questions: PaletteQuestion[];
  onSelect: (questionIndex: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Bảng câu hỏi"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {questions.map((q, questionIndex) => (
        <QuestionChip
          key={q.uuid}
          no={q.no}
          flagged={q.flagged}
          answered={q.answered}
          current={q.current}
          onClick={() => onSelect(questionIndex)}
        />
      ))}
    </div>
  );
}

/** Slot palette — host chọn bar (thanh dưới) hay all-section (panel mở rộng). */
export function QuestionPalette({
  sections,
  currentSectionIndex,
  onSelect,
  variant = 'grid',
}: {
  sections: PaletteSectionData[];
  currentSectionIndex: number;
  onSelect: (sectionIndex: number, questionIndex: number) => void;
  variant?: 'grid' | 'bar';
}) {
  if (variant === 'bar') {
    const current = sections[currentSectionIndex];
    if (!current) return null;
    return (
      <SectionQuestionBar
        questions={current.questions}
        onSelect={(questionIndex) => onSelect(currentSectionIndex, questionIndex)}
      />
    );
  }
  return <AllSectionQuestionPalette sections={sections} onSelect={onSelect} />;
}
