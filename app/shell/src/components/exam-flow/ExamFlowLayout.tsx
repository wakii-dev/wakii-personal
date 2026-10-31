// ExamFlowLayout — layout dùng chung của các màn state quanh bài thi (WEAVER
// port doltech IELTSEntranceTestStatePageLayout + FixedWidthContentLayout +
// HorizontalInfo/DurationComp của CardIntroduction).
// Doltech dùng styled-components; wakii shell dùng inline style + tokens
// @wakii/fe-shared/dol-theme (colorsV2) — quy ước như ExamTopBar/ExamRunner.
import { Button, Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { ReactNode } from 'react';
import type { SectionSkill } from '../exam/examModel';

/** Icon theo skill — thay colored icons của doltech (IconCourseCourseColorBook/
 * Listening/Speaking/Test) bằng bộ Icon chung của ui-kit, tint màu skill. */
export const SKILL_ICON_NAME: Record<SectionSkill, React.ComponentProps<typeof Icon>['name']> = {
  reading: 'file',
  listening: 'caret-right',
  speaking: 'user',
  writing: 'pencil',
};

/** Màu skill — port programSkillEnglish*Primary (reading=green, listening=blue,
 * speaking=pink, writing=yellow). */
export const SKILL_COLOR: Record<SectionSkill, string> = {
  reading: colorsV2.programSkillEnglishReadingPrimary,
  listening: colorsV2.programSkillEnglishListeningPrimary,
  speaking: colorsV2.programSkillEnglishSpeakingPrimary,
  writing: colorsV2.programSkillEnglishWritingPrimary,
};

/** Icon tròn nền màu skill — tương đương thị giác colored icon 28px của doltech. */
export function SkillIcon({ skill, size = 28 }: { skill: SectionSkill; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size + 12,
        height: size + 12,
        borderRadius: '50%',
        backgroundColor: colorsV2.white100,
        flexShrink: 0,
      }}
    >
      <Icon name={SKILL_ICON_NAME[skill]} size={size} style={{ color: SKILL_COLOR[skill] }} />
    </span>
  );
}

/** Thiết bị đầu trang: logo mark đỏ (giữ nhận diện W như ExamTopBar — thay
 * DolLogoIeltsSatJuniorLarge của doltech). */
export function ExamFlowLogo() {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 44,
        height: 44,
        borderRadius: 12,
        background: colorsV2.primary100,
        color: colorsV2.white100,
        fontWeight: 800,
        fontSize: 24,
      }}
    >
      W
    </span>
  );
}

export interface ExamFlowStatePageLayoutProps {
  /** Slot header (progress parts) — render TRƯỚC logo như doltech layout. */
  header?: ReactNode;
  showLogo?: boolean;
  children: ReactNode;
}

/**
 * Khung màn state (port IELTSEntranceTestStatePageLayout): nền trắng full
 * height, header slot (nếu có) + logo giữa (padding 60px 0 20px desktop).
 */
export function ExamFlowStatePageLayout({ header, showLogo = true, children }: ExamFlowStatePageLayoutProps) {
  return (
    <div
      style={{
        minHeight: '100%',
        backgroundColor: colorsV2.white100,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {header}
      {showLogo && (
        <div
          style={{
            padding: '60px 0 20px',
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <ExamFlowLogo />
        </div>
      )}
      {children}
    </div>
  );
}

/** Nội dung căn giữa chiều rộng cố định — port FixedWidthContentLayout. */
export function FixedWidthContent({
  width,
  children,
}: {
  width: number;
  children: ReactNode;
}) {
  return (
    <div style={{ width: '100%' }}>
      <div style={{ width, maxWidth: '100%', margin: '0 auto' }}>{children}</div>
    </div>
  );
}

export interface InfoItem {
  icon?: ReactNode;
  text: string;
}

/**
 * Dòng info ngang "icon value · icon value" — port HorizontalInfo +
 * DurationComp (icon black40 18px, text regular/14-20 black80, dot separator
 * gray40 giữa các item).
 */
export function HorizontalInfo({ items }: { items: InfoItem[] }) {
  return (
    <div style={{ display: 'flex', flexFlow: 'row wrap', alignItems: 'center', gap: 8 }}>
      {items.map((item, index) => (
        <span key={index} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {index > 0 && (
            <span
              aria-hidden="true"
              style={{ width: 4, height: 4, borderRadius: '50%', backgroundColor: colorsV2.gray40 }}
            />
          )}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {item.icon && (
              <span style={{ color: colorsV2.black40, lineHeight: 0, display: 'inline-flex' }}>
                {item.icon}
              </span>
            )}
            <span style={{ fontSize: 14, lineHeight: '20px', color: colorsV2.black80 }}>{item.text}</span>
          </span>
        </span>
      ))}
    </div>
  );
}

/** Icon info chuẩn cho HorizontalInfo (question-circle / file / clock — doltech). */
export function InfoIcon({ name }: { name: React.ComponentProps<typeof Icon>['name'] }) {
  return <Icon name={name} size={18} />;
}

/** Nút primary "Bắt đầu/Tiếp tục →" căn phải (port ActionBtn + Button.Primary
 * iconRight arrow — ui-kit Button không có iconRight nên icon nằm trong children). */
export function ActionButtonRow({
  label,
  onClick,
  loading,
  align = 'flex-end',
}: {
  label: string;
  onClick: () => void;
  loading?: boolean;
  align?: 'flex-end' | 'center';
}) {
  return (
    <div style={{ marginTop: 48, display: 'flex', justifyContent: align }}>
      <Button type="primary" onClick={onClick} loading={loading} icon={<Icon name="arrow-right" size={14} />}>
        {label}
      </Button>
    </div>
  );
}
