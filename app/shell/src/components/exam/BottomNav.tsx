// BottomNav — thanh điều hướng dưới (WEAVER port doltech BottomNavigation/
// ReadingBottomNavigation + ButtonQuestionNavigation + ReadingBottomInfo):
//  - Panel palette mở rộng (ExpandCollapse → max-height transition) nền trắng,
//    border-top neutral20, padding 12px 24px — "Bảng câu hỏi".
//  - Main grid `auto 1fr auto` padding 12px 16px, inner-top shadow (doltech
//    `inset 0 1px 0 gray10`).
//  - Trái: nút outline toggle bảng câu hỏi (icon grid + chevron xoay 180°) +
//    text "Passage N" (semi-bold/14 neutralPrimary) + "Đã làm X / Y"
//    (regular/14 neutralSecondary).
//  - Phải: prev outline (icon trái + label) · next primary filled (label +
//    icon phải) — label "Câu sau" | "Passage/Section N" | "Nộp bài".
import { Button, Icon } from '@wakii/ui-kit';
import { colorsV2, shadows } from '@wakii/fe-shared/dol-theme';
import type { ReactNode } from 'react';

export interface BottomNavProps {
  /** "Passage 1" / "Section 2" — SECTION_LABEL + index. */
  sectionLabel: string;
  /** Đã trả lời trong section hiện tại (doltech totalAnswerInGroup). */
  answeredInSection: number;
  totalInSection: number;
  /** Label nút prev — null → ẩn (không về được nữa). */
  prevLabel: string | null;
  /** Label nút next: "Câu sau" | "Passage 2"/"Section 2" | "Nộp bài". */
  nextLabel: string;
  /** Next là hành động nộp (đổi sang confirm modal thay vì next). */
  isSubmit?: boolean;
  /** Đang submit — khoá nút. */
  disabled?: boolean;
  paletteOpen: boolean;
  onTogglePalette: () => void;
  onPrev: () => void;
  onNext: () => void;
  /** Chip bar section hiện tại (SectionQuestionBar). */
  children?: ReactNode;
  /** Panel mở rộng (AllSectionQuestionPalette). */
  palettePanel?: ReactNode;
}

export function BottomNav(props: BottomNavProps) {
  const {
    sectionLabel,
    answeredInSection,
    totalInSection,
    prevLabel,
    nextLabel,
    isSubmit = false,
    disabled = false,
    paletteOpen,
    onTogglePalette,
    onPrev,
    onNext,
    children,
    palettePanel,
  } = props;

  return (
    <div
      className="wkq-exam-bottom-nav"
      style={{
        backgroundColor: colorsV2.white100,
        boxShadow: shadows.innerTop,
        zIndex: 1,
        width: '100%',
      }}
    >
      {/* Panel "Bảng câu hỏi" mở rộng — ExpandCollapseAnimation port */}
      <div
        aria-hidden={!paletteOpen}
        style={{
          maxHeight: paletteOpen ? '40vh' : 0,
          overflowY: paletteOpen ? 'auto' : 'hidden',
          transition: 'max-height 200ms ease',
          borderTop: `1px solid ${colorsV2.neutral20}`,
          padding: paletteOpen ? '12px 24px' : '0 24px',
        }}
      >
        {palettePanel}
      </div>

      {/* Chip bar section hiện tại — QuestionBarWrapper port */}
      <div
        style={{
          height: 56,
          display: 'flex',
          padding: '0 16px',
          justifyContent: 'center',
          alignItems: 'center',
          borderTop: `1px solid ${colorsV2.neutral20}`,
          backgroundColor: colorsV2.white100,
        }}
      >
        {children}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto 1fr auto',
          alignItems: 'center',
          padding: '12px 16px',
          gap: 8,
        }}
      >
        {/* ReadingBottomInfo port */}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button
            type="button"
            aria-label={paletteOpen ? 'Đóng bảng câu hỏi' : 'Xem danh sách tất cả câu hỏi'}
            aria-expanded={paletteOpen}
            onClick={onTogglePalette}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 40,
              height: 40,
              borderRadius: 8,
              border: `1px solid ${colorsV2.neutral40}`,
              backgroundColor: colorsV2.white100,
              color: colorsV2.neutral180,
              cursor: 'pointer',
            }}
          >
            <Icon name="menu-bars" size={16} />
          </button>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span
              style={{
                fontSize: 14,
                lineHeight: '20px',
                fontWeight: 600,
                color: colorsV2.neutralPrimary,
              }}
            >
              {sectionLabel}
            </span>
            <span style={{ fontSize: 14, lineHeight: '20px', color: colorsV2.neutralSecondary }}>
              Đã làm {answeredInSection} / {totalInSection}
            </span>
          </div>
        </div>

        <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'center', minWidth: 0 }} />

        {/* ButtonQuestionNavigation port */}
        <div style={{ display: 'flex', gap: 8 }}>
          {prevLabel !== null && (
            <Button
              type="default"
              size="large"
              aria-label={`Trở lại: ${prevLabel}`}
              disabled={disabled}
              onClick={onPrev}
              icon={<Icon name="arrow-left" size={16} aria-hidden={true} />}
              style={{ borderColor: colorsV2.neutral40 }}
            >
              {prevLabel}
            </Button>
          )}
          <Button
            type="primary"
            size="large"
            aria-label={isSubmit ? 'Nộp bài' : `Tiếp theo: ${nextLabel}`}
            loading={disabled && isSubmit}
            disabled={disabled && !isSubmit}
            onClick={onNext}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {nextLabel}
              {!isSubmit && <Icon name="arrow-right" size={16} aria-hidden={true} />}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
