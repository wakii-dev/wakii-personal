// lms-icons.tsx — bộ icon khu LMS, port tương đương @doltech/icons SystemV2
// (wakii chưa có thư viện icon doltech; glyph vẽ lại giữ ngôn ngữ line-icon
// 1.7px stroke, 24 viewBox, size theo prop — currentColor để màu đi theo token).
// Chỉ dùng trong khu lms/ — KHÔNG thay Icon của @wakii/ui-kit ở nơi khác.
import type { ReactNode } from 'react';

interface LmsIconProps {
  size?: number;
  color?: string;
  className?: string;
  /** mr như icon doltech (px). */
  mr?: number;
  'aria-hidden'?: boolean;
}

function Svg({
  size = 20,
  color = 'currentColor',
  className,
  mr,
  children,
  ...rest
}: LmsIconProps & { children: ReactNode }) {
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
      style={{ marginRight: mr ? `${mr}px` : undefined, flexShrink: 0 }}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** EssentialHome — menu Home. */
export const IconHome = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5Z" />
    <path d="M9.5 20.5v-6h5v6" />
  </Svg>
);

/** CourseBookCourse2 — menu Courses + khuyến nghị khóa học. */
export const IconBookCourse = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H18a1 1 0 0 1 1 1v13.5" />
    <path d="M5 4.5V19a2 2 0 0 0 2 2h12v-3.5" />
    <path d="M9 8h6M9 11h4" />
  </Svg>
);

/** CourseCalendar2 — menu Room & schedule + ngày học. */
export const IconCalendar = (p: LmsIconProps) => (
  <Svg {...p}>
    <rect x="4" y="5.5" width="16" height="15" rx="2" />
    <path d="M8 3.5v4M16 3.5v4M4 10h16" />
    <path d="M8.5 14h2M13.5 14h2M8.5 17h2" />
  </Svg>
);

/** CourseHistory — menu Test history. */
export const IconHistory = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M4 12a8 8 0 1 1 2.34 5.66" />
    <path d="M4 12V8m0 4h4" />
    <path d="M12 8v4.5l3 1.8" />
  </Svg>
);

/** CourseTestCertificate — menu Certificates. */
export const IconCertificate = (p: LmsIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="9.5" r="5" />
    <path d="M9.5 13.5 8 21l4-2 4 2-1.5-7.5" />
    <path d="M10.5 9.5l1.2 1.2 2.3-2.4" />
  </Svg>
);

/** MediaImagePictureEditStars — menu Memory capsule. */
export const IconMemoryCapsule = (p: LmsIconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="14" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M3.5 16.5 9 12l3.5 3L16 12l4.5 4" />
    <path d="M18.5 3v2M20.5 4h-2" />
  </Svg>
);

/** SpecificBulb2LightIdea — menu DOL Linearculture. */
export const IconBulbIdea = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M9.5 18h5M10.5 21h3" />
    <path d="M12 3a6 6 0 0 1 3.6 10.8c-.7.55-1.1 1.3-1.1 2.2h-5c0-.9-.4-1.65-1.1-2.2A6 6 0 0 1 12 3Z" />
  </Svg>
);

/** EssentialBellNotifications — Notification (UserCardNotification). */
export const IconBell = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M6 10a6 6 0 0 1 12 0c0 3.4.8 5 1.5 6H4.5C5.2 15 6 13.4 6 10Z" />
    <path d="M10 19a2 2 0 0 0 4 0" />
  </Svg>
);

/** EssentialEntranceForm — remind entrance form. */
export const IconEntranceForm = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M6 3.5h9.5L19 7v13.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z" />
    <path d="M15 3.5V7h3.5" />
    <path d="M8.5 11h7M8.5 14h5" />
  </Svg>
);

/** CommunicationFeedbackCheck — remind feedback. */
export const IconFeedbackCheck = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v8a1.5 1.5 0 0 1-1.5 1.5H9l-4 3.5V16H5.5A1.5 1.5 0 0 1 4 14.5v-8Z" />
    <path d="M9 10.5l2 2 4-4" />
  </Svg>
);

/** CourseBookCourseUpcoming — box "khóa sắp diễn ra". */
export const IconBookUpcoming = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H18a1 1 0 0 1 1 1v13.5" />
    <path d="M5 4.5V19a2 2 0 0 0 2 2h12v-3.5" />
    <path d="M12 8v5M9.5 10.5h5" />
  </Svg>
);

/** CourseBookCourseCheck — box "đã học xong". */
export const IconBookCheck = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H18a1 1 0 0 1 1 1v13.5" />
    <path d="M5 4.5V19a2 2 0 0 0 2 2h12v-3.5" />
    <path d="M9 11.5l2.2 2.2 4-4.4" />
  </Svg>
);

/** CourseAttendanceCheck — metric "Đi học". */
export const IconAttendanceCheck = (p: LmsIconProps) => (
  <Svg {...p}>
    <rect x="4" y="5.5" width="16" height="15" rx="2" />
    <path d="M8 3.5v4M16 3.5v4M4 10h16" />
    <path d="M9 14.8l1.8 1.8 3.7-4" />
  </Svg>
);

/** CourseTestExercise2 — metric "Luyện tập". */
export const IconExercise = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M4.5 7.5v9M19.5 7.5v9" />
    <rect x="7" y="4.5" width="3.5" height="15" rx="1" />
    <rect x="13.5" y="4.5" width="3.5" height="15" rx="1" />
  </Svg>
);

/** CourseTestAssignment — metric "Hoàn thành". */
export const IconAssignment = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M8 4.5h8a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V6A1.5 1.5 0 0 1 8 4.5Z" />
    <path d="M9.5 9h5M9.5 12.5h5M9.5 16h3" />
  </Svg>
);

/** SpecificFireFlame — streak. */
export const IconFlame = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M12 3s1 2.6-1 5c-1.6 1.9-3.5 3.3-3.5 6a4.5 4.5 0 0 0 9 0c0-4.5-3-6-3-6s3 .5 3 4" />
  </Svg>
);

/** ArrowRight — text-link actions. */
export const IconArrowRight = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M4.5 12h15M13.5 6l6 6-6 6" />
  </Svg>
);

/** ChevronRight — dropdown/user card. */
export const IconChevronRight = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M9.5 6l6 6-6 6" />
  </Svg>
);

/** CourseTime — giờ học (NextClass). */
export const IconClock = (p: LmsIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4.5l3 1.8" />
  </Svg>
);

/** CourseCenter — trung tâm (NextClass). */
export const IconCenter = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M5 20.5h14M6.5 20.5V10l5.5-4 5.5 4v10.5" />
    <path d="M10 20.5v-4a2 2 0 0 1 4 0v4" />
  </Svg>
);

/** CourseRoom — phòng học (NextClass). */
export const IconRoom = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M4 20.5h16" />
    <path d="M6 20.5V5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5v15" />
    <circle cx="10" cy="10" r="1.3" />
    <circle cx="14" cy="10" r="1.3" />
  </Svg>
);

/** AttendanceP — badge có mặt. */
export const IconAttendanceP = (p: LmsIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M8.5 12.2l2.3 2.3 4.7-5" />
  </Svg>
);

/** AttendanceA — badge vắng. */
export const IconAttendanceA = (p: LmsIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M9.5 9.5l5 5M14.5 9.5l-5 5" />
  </Svg>
);

/** InfoInfoUser — dropdown "Thông tin cá nhân". */
export const IconInfoUser = (p: LmsIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.8-3.4 3.6-5 7-5s6.2 1.6 7 5" />
  </Svg>
);

/** OtherArrowsExit — dropdown "Đăng xuất". */
export const IconExit = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M14 4.5H7A1.5 1.5 0 0 0 5.5 6v12A1.5 1.5 0 0 0 7 19.5h7" />
    <path d="M13 12h7M17 8.5l3.5 3.5L17 15.5" />
  </Svg>
);

/** MenuBars — hamburger (drawer mobile). */
export const IconMenuBars = (p: LmsIconProps) => (
  <Svg {...p}>
    <path d="M4 6.5h16M4 12h16M4 17.5h16" />
  </Svg>
);

/** Colored: DictionaryTranslate — resource DOL Dictionary (fill glyph, không stroke). */
export const IconDictionary = ({ size = 24, color = 'currentColor' }: LmsIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill={color} aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d="M6 3.5A1.5 1.5 0 0 0 4.5 5v14A1.5 1.5 0 0 0 6 20.5h13V17H7.75a.75.75 0 0 1 0-1.5H19V3.5H6Zm2.5 3h6v1.8h-6V6.5Z" />
    <path d="M13 11.5h5.5v6H13a3 3 0 0 1 0-6Z" />
  </svg>
);

/** Colored: IeltsOnlineTest — resource IELTS Online Test. */
export const IconOnlineTest = ({ size = 24, color = 'currentColor' }: LmsIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill={color} aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15Zm2.5 2.5h9v1.7h-9V7Zm0 3.8h9v1.7h-9v-1.7Zm0 3.8h6v1.7h-6v-1.7Z" />
  </svg>
);

/** Colored: NotebookCourse — resource IELTS Writing sample. */
export const IconNotebook = ({ size = 24, color = 'currentColor' }: LmsIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill={color} aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d="M7 3h11.5v18H7a2.5 2.5 0 0 1-2.5-2.5v-13A2.5 2.5 0 0 1 7 3Zm-2.5 3.5H3v2h1.5v-2Zm0 4H3v2h1.5v-2Zm0 4H3v2h1.5v-2ZM9.5 7h6v1.8h-6V7Z" />
  </svg>
);

/** Search2 — empty state "Tìm kiếm khoá học". */
export const IconSearch = (p: LmsIconProps) => (
  <Svg {...p}>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="M15 15l4.5 4.5" />
  </Svg>
);
