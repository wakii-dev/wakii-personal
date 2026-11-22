// CourseDetailHeader — topbar trang chi tiết khóa học (port LmsStudentDetailHeader
// + NavbarOfflineStudentViewCourse + DrawerHeaderRightSidebarMenu doltech):
// nút back (outline block icon) · logo DOL · tên khóa semi-bold/16-24 (sub-line
// Giai đoạn khi ROLLING) · chip "Đã bảo lưu..." khi registration bảo lưu ·
// nút menu (<1025px) mở drawer dưới header chứa sidebar menu khóa học.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import { dolTextStyle, flexGap } from '../lms/lms-tokens';
import { IconArrowLeft, IconClose, IconMenuCenter } from './course-detail-icons';

/** Logo DOL English (parity DolLogoIeltsSatJuniorMedium — giống DashboardHeader). */
function DolWordmark() {
  return (
    <span className="flex items-center" style={{ ...flexGap(8) }} aria-label="DOL English">
      <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true" fill={colorsV2.primary100}>
        <path d="M3 9.2 12 5.5l9 3.7-9 3.7-9-3.7Z" />
        <path d="M7 11.6v4.2c0 1.4 2.2 2.7 5 2.7s5-1.3 5-2.7v-4.2l-5 2-5-2Z" />
        <path d="M20.4 9.6v5.1" stroke={colorsV2.primary100} strokeWidth={1.6} strokeLinecap="round" />
      </svg>
      <span style={{ ...dolTextStyle('semi-bold/16-24', 'black100'), letterSpacing: '-0.01em' }}>
        DOL <span style={{ color: colorsV2.primary100 }}>English</span>
      </span>
    </span>
  );
}

/** BAO_LUU_THOI_HOC_STATUS_TEXT parity (nhãn trạng thái bảo lưu). */
const BAO_LUU_STATUS_TEXT: Record<string, string> = {
  'bảo lưu': 'bảo lưu',
  'bảo lưu học lại': 'bảo lưu học lại',
};

export interface CourseDetailHeaderProps {
  courseName?: string;
  classType?: string;
  /** Sub-line dưới tên khóa (ROLLING: "Giai đoạn x - skill - date range"). */
  courseSubName?: string;
  /** Nội dung sidebar menu — render trong drawer <1025px. */
  sidebarMenuContent?: ReactNode;
  onBack?: () => void;
  /** registrationInfo của học viên (chip bảo lưu khi status bảo lưu). */
  studentRegistrationInfo?: {
    status?: string;
    updateStatusDate?: string;
  };
}

export function CourseDetailHeader(props: CourseDetailHeaderProps) {
  const {
    courseName,
    classType,
    courseSubName,
    sidebarMenuContent,
    onBack,
    studentRegistrationInfo,
  } = props;
  const navigate = useNavigate();
  const [drawerVisible, setDrawerVisible] = useState(false);

  const isSpecialCourse = Boolean(
    studentRegistrationInfo?.status?.startsWith('bảo lưu'),
  );

  return (
    <div className="lms-student-detail-header">
      {/* NavbarOfflineStudentViewCourse parity */}
      <div
        className="navbar-offline-student-view-course flex items-center justify-between"
        style={{ padding: '12px 16px', ...flexGap(16), backgroundColor: colorsV2.white100 }}
      >
        <div className="flex min-w-0 items-center" style={{ ...flexGap(16) }}>
          {/* ButtonIconBlockStyles neutral outline parity — nút back 40px */}
          <button
            type="button"
            data-testid="course-detail-back-btn"
            aria-label="Quay lại"
            className="flex shrink-0 cursor-pointer items-center justify-center border bg-gray-5 p-0"
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              border: `1px solid ${colorsV2.gray20}`,
              color: colorsV2.gray180,
            }}
            onClick={() => (onBack ? onBack() : navigate(-1))}
          >
            <IconArrowLeft size={24} />
          </button>
          <DolWordmark />
          <div className="min-w-0">
            <p className="truncate" style={{ ...dolTextStyle('semi-bold/16-24', 'gray180'), margin: 0 }}>
              {courseName}
            </p>
            {classType === 'ROLLING' && courseSubName && (
              <p className="truncate" style={{ ...dolTextStyle('regular/12-16', 'gray120'), margin: 0 }}>
                {courseSubName}
              </p>
            )}
          </div>
          {isSpecialCourse && (
            <div
              className="special-course-noti hidden min-[768px]:block"
              style={{ padding: '6px 12px', borderRadius: 8, backgroundColor: colorsV2.yellow10 }}
            >
              <p style={{ ...dolTextStyle('medium/14-20', 'yellow120'), margin: 0 }}>
                {`Đã ${
                  BAO_LUU_STATUS_TEXT[studentRegistrationInfo?.status ?? ''] ?? 'bảo lưu'
                } vào ${studentRegistrationInfo?.updateStatusDate ?? '-'}`}
              </p>
            </div>
          )}
        </div>

        {/* Nút menu — chỉ <1025px (fromScreen(1025) .button-icon-touchable none) */}
        {!drawerVisible ? (
          <button
            type="button"
            data-testid="course-detail-menu-btn"
            aria-label="Mở menu khóa học"
            className="flex cursor-pointer items-center justify-center rounded-full border-none bg-transparent p-1.5 min-[1025px]:hidden"
            style={{ color: colorsV2.gray120 }}
            onClick={() => setDrawerVisible(true)}
          >
            <IconMenuCenter size={24} />
          </button>
        ) : (
          <button
            type="button"
            data-testid="course-detail-menu-close-btn"
            aria-label="Đóng menu khóa học"
            className="flex cursor-pointer items-center justify-center rounded-full border-none bg-transparent p-1.5 min-[1025px]:hidden"
            style={{ color: colorsV2.gray120 }}
            onClick={() => setDrawerVisible(false)}
          >
            <IconClose size={24} />
          </button>
        )}
      </div>

      {/* HeaderDrawer parity — overlay dưới header chứa sidebar menu */}
      {drawerVisible && (
        <div
          className="header-drawer fixed inset-x-0 bottom-0 z-40 overflow-y-auto min-[1025px]:hidden"
          style={{
            top: `${shellGeometry.topbarHeight}px`,
            backgroundColor: colorsV2.gray5,
          }}
          data-testid="course-detail-header-drawer"
        >
          <div className="flex items-end justify-end" style={{ padding: 12 }}>
            <button
              type="button"
              aria-label="Đóng menu khóa học"
              className="flex cursor-pointer items-center justify-center rounded-full border-none p-2"
              style={{ backgroundColor: colorsV2.white100, color: colorsV2.gray120 }}
              onClick={() => setDrawerVisible(false)}
            >
              <IconClose size={20} />
            </button>
          </div>
          <div style={{ padding: '0 16px 32px' }}>{sidebarMenuContent}</div>
        </div>
      )}
    </div>
  );
}
