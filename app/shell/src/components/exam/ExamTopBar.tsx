// ExamTopBar — thanh đầu trang duy nhất của exam runner (WEAVER port doltech
// DoTestHeaderDesktop: height 68, white, grid 2 cột 1fr/1fr padding 8px 24px,
// trái = nút thoát + logo + headline/subtitle; phải = TimeLimit + divider dọc +
// avatar). Border-bottom neutral (mission spec); timer ẩn <768px.
// Timer port ReadingTimeLimit: ProgressBarCircular 14px (track blue20, progress
// blue100, cutout 50%) + text MM:SSs semi-bold/16 neutral180.
import { Icon, useMediaQuery } from '@wakii/ui-kit';
import { colorsV2, shadows } from '@wakii/fe-shared/dol-theme';
import type { ReactNode } from 'react';
import { formatTimer } from './examModel';

export const EXAM_TOPBAR_HEIGHT = 68; // doltech HEADER_HEIGHT_DO_TEST_DESKTOP

/** ProgressBarCircular port (doltech Doughnut size 14, cutout 50%) — SVG donut
 * thay chart.js cho runner (không kéo bundle chart). */
export function ProgressBarCircular({
  percentage,
  size = 14,
  barColor = colorsV2.blue20,
  progressColor = colorsV2.blue100,
}: {
  percentage: number;
  size?: number;
  barColor?: string;
  progressColor?: string;
}) {
  const clamped = Math.min(Math.max(percentage, 0), 100);
  const r = 5; // size 14 → đường kính trong ~10, cắt 50% tạo vành 2.5px
  const c = 2 * Math.PI * r;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      aria-hidden="true"
      style={{ display: 'block', transform: 'rotate(-90deg)' }}
    >
      <circle cx="7" cy="7" r={r} fill="none" stroke={barColor} strokeWidth="3" />
      <circle
        cx="7"
        cy="7"
        r={r}
        fill="none"
        stroke={progressColor}
        strokeWidth="3"
        strokeDasharray={`${(c * clamped) / 100} ${c}`}
      />
    </svg>
  );
}

/** Timer display — ReadingTimeLimit port: circle + "MM:SSs". */
export function ExamTimerDisplay({
  seconds,
  progress,
  label,
}: {
  seconds: number;
  /** 0..1 — phần thời lượng còn lại (reading) hoặc đã dùng (listening). */
  progress: number;
  label?: string;
}) {
  return (
    <span
      className="wkq-exam-timer"
      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
      aria-label={label ?? 'Thời gian'}
    >
      <ProgressBarCircular percentage={progress * 100} />
      <span
        style={{
          fontSize: 16,
          lineHeight: '24px',
          fontWeight: 600,
          color: colorsV2.neutral180,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {formatTimer(seconds)}
      </span>
    </span>
  );
}

export interface ExamTopBarProps {
  /** Headline (bold/16) — doltech DoTestHeaderDesktop `title`. */
  headline: string;
  /** Dòng phụ (regular/12) — doltech `subtitle`. */
  subtitle?: string;
  /** Timer node — ExamTimerDisplay từ runner (per-section direction). */
  timer?: ReactNode;
  /** Avatar chữ cái đầu tên user. */
  userName?: string;
  /** Nút X trái — doltech showQuitButton + onQuit. */
  onQuit?: () => void;
}

export function ExamTopBar({ headline, subtitle, timer, userName, onQuit }: ExamTopBarProps) {
  const isMobile = useMediaQuery('(max-width: 767px)'); // timer hidden <768px
  return (
    <header
      className="wkq-exam-topbar"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
        alignItems: 'center',
        gap: 16,
        padding: '8px 24px',
        height: EXAM_TOPBAR_HEIGHT,
        boxSizing: 'border-box',
        width: '100%',
        backgroundColor: colorsV2.white100,
        borderBottom: `1px solid ${colorsV2.neutral20}`,
        boxShadow: shadows.zIndex2,
        position: 'relative',
        zIndex: 2,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
        {onQuit && (
          <button
            type="button"
            aria-label="Thoát khỏi bài thi"
            onClick={onQuit}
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
              flexShrink: 0,
            }}
          >
            <Icon name="times" size={16} />
          </button>
        )}
        {/* Logo mark — doltech DolLogoAcademy (chữ D đỏ + divider) */}
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: colorsV2.primary100,
              color: colorsV2.white100,
              fontWeight: 800,
              fontSize: 16,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            W
          </span>
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span
            className="wkq-exam-headline"
            style={{
              fontSize: 16,
              lineHeight: '16px',
              fontWeight: 700,
              color: colorsV2.gray180,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {headline}
          </span>
          {subtitle && (
            <span
              style={{
                fontSize: 12,
                lineHeight: '12px',
                color: colorsV2.gray140,
                marginTop: 4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {subtitle}
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 16 }}>
        {/* Timer hidden <768px (mission: exam shell header spec) */}
        {!isMobile && timer}
        {!isMobile && (
          <span aria-hidden="true" style={{ width: 1, height: 20, backgroundColor: colorsV2.neutral20 }} />
        )}
        <span
          aria-label={userName ? `Người làm bài: ${userName}` : 'Người làm bài'}
          style={{
            width: 32,
            height: 32,
            borderRadius: '50%',
            backgroundColor: colorsV2.blue10,
            color: colorsV2.blue100,
            fontWeight: 600,
            fontSize: 14,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {(userName ?? 'H').slice(0, 1).toUpperCase()}
        </span>
      </div>
    </header>
  );
}
