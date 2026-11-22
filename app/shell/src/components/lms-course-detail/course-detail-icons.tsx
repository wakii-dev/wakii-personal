// course-detail-icons.tsx — icon khu LMS COURSE DETAIL, port tương đương
// @doltech/icons SystemV2 (glyph vẽ lại giữ ngôn ngữ line-icon 1.7px stroke,
// 24 viewBox, currentColor). Glyph trùng khu dashboard tái dùng từ ../lms/lms-icons
// (scope guard: không edit components/lms/*). Chỉ dùng trong lms-course-detail/.
import type { ReactNode } from 'react';

interface CdIconProps {
  size?: number;
  color?: string;
  className?: string;
  'aria-hidden'?: boolean;
}

function Svg({
  size = 20,
  color = 'currentColor',
  className,
  children,
  ...rest
}: CdIconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flexShrink: 0 }}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** StatisticOverviewGlobe — menu Overview. */
export const IconOverviewGlobe = (p: CdIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M4 12h16" />
    <path d="M12 4c2.5 2.2 3.8 5 3.8 8s-1.3 5.8-3.8 8c-2.5-2.2-3.8-5-3.8-8s1.3-5.8 3.8-8Z" />
  </Svg>
);

/** CourseTestHomework — menu Syllabus (HOMEWORK). */
export const IconSyllabusBook = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H18a1 1 0 0 1 1 1v13.5" />
    <path d="M5 4.5V19a2 2 0 0 0 2 2h12v-3.5" />
    <path d="M12 8.5 10.6 12l-1.6.6 1.6.6L12 17l1.4-3.8 1.6-.6-1.6-.6L12 8.5Z" />
  </Svg>
);

/** CourseTestOnlineTest — menu Online tests / Online test (SAT/TOEIC). */
export const IconOnlineTestLine = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M6 3.5h9.5L19 7v13.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z" />
    <path d="M15 3.5V7h3.5" />
    <path d="M9 12.5l1.5 1.5 3-3.2" />
    <path d="M9 17h5" />
  </Svg>
);

/** CourseTestDictation — menu Dictation. */
export const IconDictation = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M4.5 13.5v-2a7.5 7.5 0 0 1 15 0v2" />
    <rect x="3.5" y="13" width="4" height="6.5" rx="1.5" />
    <rect x="16.5" y="13" width="4" height="6.5" rx="1.5" />
    <path d="M19 19.5c0 1.4-2 2.5-4 2.5" />
  </Svg>
);

/** CourseTestVocabulary — menu Vocabulary. */
export const IconVocabulary = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M4.5 6A1.5 1.5 0 0 1 6 4.5h13v13H6A1.5 1.5 0 0 0 4.5 19V6Z" />
    <path d="M4.5 19a1.5 1.5 0 0 0 1.5 1.5h13v-2.5" />
    <path d="M9 8.5v5M9 11h3M12 8.5v5" />
    <path d="M15.5 8.5v5" />
  </Svg>
);

/** CourseTestSample — menu Sample W/S. */
export const IconSampleStar = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M6 3.5h9.5L19 7v13.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z" />
    <path d="M15 3.5V7h3.5" />
    <path d="m12 10.5 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3 1-2Z" />
  </Svg>
);

/** CourseTestAiMockTest — menu AI mock test + Phòng thi ảo. */
export const IconAiMockTest = (p: CdIconProps) => (
  <Svg {...p}>
    <rect x="4.5" y="7.5" width="15" height="10" rx="2" />
    <path d="M12 7.5V5" />
    <circle cx="12" cy="4" r="1" />
    <path d="M9 11v3M15 11v3" />
    <path d="M2.5 11.5v2M21.5 11.5v2" />
  </Svg>
);

/** TestMentalModel — menu Mental model. */
export const IconMentalModel = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M12 5a3.5 3.5 0 0 0-3.3 2.3A3 3 0 0 0 6 10.2c0 .9.4 1.7 1 2.3a3 3 0 0 0 1.2 4.4A3.3 3.3 0 0 0 12 19a3.3 3.3 0 0 0 3.8-2.1 3 3 0 0 0 1.2-4.4c.6-.6 1-1.4 1-2.3a3 3 0 0 0-2.7-2.9A3.5 3.5 0 0 0 12 5Z" />
    <path d="M12 5V3.5M12 19v1.5" />
  </Svg>
);

/** EssentialNews — menu Materials - Video, Blog, PDF. */
export const IconMaterialNews = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5H16v14H5.5A1.5 1.5 0 0 1 4 17.5v-11Z" />
    <path d="M16 8h2.5A1.5 1.5 0 0 1 20 9.5v8a1.5 1.5 0 0 1-1.5 1.5H16" />
    <path d="M6.5 8.5h7M6.5 11.5h7M6.5 14.5h4" />
  </Svg>
);

/** CourseTestRoadmap — menu Roadmap cá nhân hóa. */
export const IconRoadmap = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M6 20.5v-17" />
    <path d="M6 4.5c2.5 1.8 5-1.8 8 0s4.5-.5 4.5-.5v9s-1.5 1.3-4.5-.5-5.5 1.8-8 0" />
  </Svg>
);

/** OtherFinalTest — menu Final Test. */
export const IconFinalTest = (p: CdIconProps) => (
  <Svg {...p}>
    <rect x="5" y="4.5" width="14" height="16" rx="2" />
    <path d="M9 4.5V3.5A1.5 1.5 0 0 1 10.5 2h3A1.5 1.5 0 0 1 15 3.5v1" />
    <path d="M9 11l1.5 1.5L15 8.5" />
    <path d="M9 15.5h6" />
  </Svg>
);

/** OtherDocumentChart — menu Thống kê SAT Tests. */
export const IconStatisticChart = (p: CdIconProps) => (
  <Svg {...p}>
    <rect x="4" y="4.5" width="16" height="15" rx="2" />
    <path d="M8 16.5v-4M12 16.5v-7M16 16.5v-5.5" />
  </Svg>
);

/** CourseCourseInfo — menu Course info + Extra class. */
export const IconCourseInfo = (p: CdIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 11v5" />
    <circle cx="12" cy="8" r="0.5" fill="currentColor" />
  </Svg>
);

/** ArrowsArrowLeft — nút back header (ButtonIconBlockStyles parity). */
export const IconArrowLeft = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Svg>
);

/** CourseArrowArrowUp — chevron expandable Syllabus (xoay theo expanded). */
export const IconChevronUp = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M6 14.5l6-6 6 6" />
  </Svg>
);

/** EssentialClose — đóng drawer menu header. */
export const IconClose = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

/** ContentMenuCenter — mở drawer menu header. */
export const IconMenuCenter = (p: CdIconProps) => (
  <Svg {...p}>
    <path d="M4.5 4.5h4v4h-4zM10 4.5h4v4h-4zM15.5 4.5h4v4h-4z" />
    <path d="M4.5 10h4v4h-4zM10 10h4v4h-4zM15.5 10h4v4h-4z" />
    <path d="M4.5 15.5h4v4h-4zM10 15.5h4v4h-4zM15.5 15.5h4v4h-4z" />
  </Svg>
);

/** SpecificAiEffect — icon chip AI tag (AITag parity). */
export const IconAiEffect = ({ size = 12, color = 'currentColor' }: CdIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill={color} aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d="M12 2.5 13.8 8l5.7 1.8L13.8 11.6 12 17.2 10.2 11.6 4.5 9.8 10.2 8 12 2.5ZM19 14.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6Z" />
  </svg>
);

/** CoursePeopleOutline — "Your classmates" (SectionOfflineCourseInfo). */
export const IconPeople = (p: CdIconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8.5" r="3.5" />
    <path d="M2.5 20c.8-3.4 3.6-5 6.5-5s5.7 1.6 6.5 5" />
    <path d="M16 5.6a3.5 3.5 0 0 1 0 5.8" />
    <path d="M17.5 15.4c1.9.7 3.4 2.2 4 4.6" />
  </Svg>
);

/** CourseRoleTeacherRole — "Teachers" (SectionOfflineCourseInfo). */
export const IconTeacherRole = (p: CdIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="7.5" r="3.5" />
    <path d="M5.5 20c.7-3.4 3.3-5 6.5-5s5.8 1.6 6.5 5" />
    <path d="M4 4.5h3M4 7h2" />
  </Svg>
);

// ─── Status icon tuần syllabus (syllabusIconMapper getSyllabusHomeworkItem) ──

/** StatusIconTestNotStartedYet1 — tuần NOT_OPEN: vòng tròn rỗng xám. */
export const StatusIconNotStartedYet = ({ size = 20 }: CdIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
    <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

/** StatusIconTestStatusInProgress1 — tuần IN_PROGRESS: nửa vòng xanh. */
export const StatusIconInProgress = ({ size = 20 }: CdIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d="M12 4a8 8 0 0 1 0 16" fill="currentColor" />
    <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.7" />
  </svg>
);

/** StatusCheckIcon — tuần DONE / SUBMITTED: check xanh. */
export const StatusIconDone = ({ size = 20 }: CdIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
    <circle cx="12" cy="12" r="8" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.7" />
    <path d="M8.5 12.2l2.3 2.3 4.7-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
