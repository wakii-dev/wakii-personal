// CourseCard — thẻ khóa học cho các danh sách courses của LMS dashboard (port
// CourseCardStudentViewInProgressClassSmallCard + UpcomingCourse + Completed
// của doltech, gom 3 variant vào 1 component theo layout chung):
//   in-progress — program logo + tag trạng thái + tên + info (mode/level/center)
//                 + chip ngày học + thẻ buổi tiếp theo (NextClass) + progress
//                 "Đã học được x/y" + streak + dải dot buổi học (ClassProcess).
//   upcoming    — body đổi thành thông báo ngày khai giảng (TextWrapper gray5).
//   completed   — thông tin tổng kết: điểm cuối khóa, ngày, assignment, %
//                 hoàn thành practice + streak (CompletedCourse* doltech).
import { colorsV2, shadows } from '@wakii/fe-shared/dol-theme';
import type { LmsScheduleSession, LmsStudentCourse } from '../../api/lms';
import {
  IconCalendar,
  IconCenter,
  IconClock,
  IconFlame,
  IconRoom,
} from './lms-icons';
import { dolTextStyle, flexGap, verticalSpace } from './lms-tokens';

const WEEKDAY_SHORT_VI: Record<string, string> = {
  MONDAY: 'T2',
  TUESDAY: 'T3',
  WEDNESDAY: 'T4',
  THURSDAY: 'T5',
  FRIDAY: 'T6',
  SATURDAY: 'T7',
  SUNDAY: 'CN',
};

/** RegistrationTagLabel parity — tag trạng thái đăng ký. */
function RegistrationTag({ label, tone }: { label: string; tone: 'yellow' | 'light-gray' | 'dashed' }) {
  const stylesByTone = {
    yellow: { backgroundColor: colorsV2.yellow10, color: colorsV2.yellow120, border: 'none' },
    'light-gray': { backgroundColor: colorsV2.gray10, color: colorsV2.gray120, border: 'none' },
    dashed: { backgroundColor: 'transparent', color: colorsV2.gray120, border: `1px dashed ${colorsV2.gray60}` },
  } as const;
  return (
    <span
      style={{
        ...dolTextStyle('medium/12-20'),
        padding: '2px 10px',
        borderRadius: 12,
        ...stylesByTone[tone],
      }}
    >
      {label}
    </span>
  );
}

/** ProgramLogo parity — wordmark program 66px. */
function ProgramLogo({ program }: { program: string }) {
  return (
    <span
      style={{
        ...dolTextStyle('bold/20-28', 'primary100'),
        width: 66,
        display: 'inline-block',
        letterSpacing: '-0.02em',
      }}
    >
      {program}
    </span>
  );
}

/** ItemScheduleStudyDay parity — chip ngày học. */
function DayChip({ day }: { day: string }) {
  return (
    <span
      style={{
        ...dolTextStyle('medium/12-20', 'primary100'),
        padding: '2px 10px',
        borderRadius: 12,
        backgroundColor: colorsV2.primary10,
      }}
    >
      {WEEKDAY_SHORT_VI[day] ?? day}
    </span>
  );
}

/** ItemStreak parity — pill lửa + số streak. */
function StreakPill({ streakCount }: { streakCount?: number }) {
  return (
    <span className="flex items-center" style={{ padding: '0 6px 0 4px', backgroundColor: colorsV2.cabaret20, borderRadius: 12 }}>
      <IconFlame size={14} color={colorsV2.cabaret80} mr={2} />
      <span style={dolTextStyle('bold/14-20', 'cabaret80')}>{streakCount ?? 0}</span>
    </span>
  );
}

/** ClassProcess parity — dải dot buổi: xanh standard, tím extra, đỏ cancel, xám upcoming. */
function ClassProcessDots({ schedule }: { schedule: LmsScheduleSession[] }) {
  return (
    <div className="grid" style={{ gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)', columnGap: 2 }} aria-hidden="true">
      {schedule.map((s: LmsScheduleSession, i: number) => {
        const bg =
          s.sessionStatus === 'UPCOMING'
            ? colorsV2.gray20
            : s.sessionType === 'CANCEL'
              ? colorsV2.red100
              : s.sessionType === 'EXTRA'
                ? colorsV2.purple100
                : colorsV2.green100;
        return <span key={i} style={{ height: 4, borderRadius: 2, backgroundColor: bg }} />;
      })}
    </div>
  );
}

/** NextClass parity (state default, length short) — thẻ xanh buổi tiếp theo. */
function NextClassCard({ next, centerName }: { next: NonNullable<LmsStudentCourse['nextSchedule']>; centerName: string }) {
  const items = [
    { icon: <IconCalendar size={16} />, label: 'Date', value: next.date ?? '-' },
    { icon: <IconClock size={16} />, label: 'Time', value: `${next.startTime ?? '-'} - ${next.endTime ?? '-'}` },
    { icon: <IconCenter size={16} />, label: 'Center', value: next.center ?? centerName },
    { icon: <IconRoom size={16} />, label: 'Room', value: next.room ?? '-' },
  ];
  return (
    <div style={{ ...verticalSpace(8), borderRadius: 8, backgroundColor: colorsV2.blue5, padding: 12 }}>
      <p style={dolTextStyle('semi-bold/14-20', 'blue100')}>Buổi tiếp theo</p>
      <div className="grid grid-cols-2 items-center" style={{ gap: 8 }}>
        {items.map((item) => (
          <span key={item.label} className="flex items-center" style={{ ...flexGap(6) }}>
            <span style={{ color: colorsV2.blue100, display: 'flex' }}>{item.icon}</span>
            <span style={dolTextStyle('medium/14-20', 'blue100')}>
              {item.label}: <span style={{ fontWeight: 400 }}>{item.value}</span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** InProgressClassCardBody parity — trạng thái khóa đổi nội dung body. */
function CourseCardBody({ course, centerName }: { course: LmsStudentCourse; centerName: string }) {
  const status = course.registrationInfo.status;
  const reserved = status.startsWith('bảo lưu');
  const droppedOut = ['đổi lớp', 'thôi học', 'bỏ lớp'].includes(status);
  const published = course.publishStatus === 'PUBLISHED' || course.course.classType === 'ROLLING';

  if (reserved) {
    return (
      <div style={{ ...verticalSpace(8), padding: '14px 16px 12px', backgroundColor: colorsV2.gray5, borderRadius: 8 }}>
        <p style={dolTextStyle('medium/14-20', 'gray160')}>
          {course.registrationInfo.date ? `Bảo lưu từ ${course.registrationInfo.date}` : 'Chưa có ngày bảo lưu'}
        </p>
        <p style={dolTextStyle('regular/14-20', 'gray120')}>
          Bạn có thể xem thông tin khóa và làm các bài tập ngoài assignment.
        </p>
      </div>
    );
  }
  if (droppedOut) {
    return (
      <div
        style={{
          ...verticalSpace(8),
          padding: '14px 16px 12px',
          backgroundColor: colorsV2.gray5,
          borderRadius: 8,
          border: `1px dashed ${colorsV2.gray60}`,
        }}
      >
        <p style={dolTextStyle('medium/14-20', 'gray160')}>Bạn không còn theo học lớp này</p>
        <p style={dolTextStyle('regular/14-20', 'gray120')}>Bạn không thể truy cập khóa học này được nữa.</p>
      </div>
    );
  }
  if (!published) {
    return (
      <div style={{ ...verticalSpace(8), padding: '14px 16px 12px', backgroundColor: colorsV2.gray5, borderRadius: 8 }}>
        <p style={dolTextStyle('medium/14-20', 'gray160')}>Khóa học đang được chuẩn bị</p>
        <p style={dolTextStyle('regular/14-20', 'gray120')}>
          DOL đang tiến hành lên lịch học và chuẩn bị bài tập cho bạn.
        </p>
      </div>
    );
  }
  if (!course.nextSchedule) {
    return (
      <div style={{ ...verticalSpace(8), padding: '14px 16px 12px', backgroundColor: colorsV2.gray5, borderRadius: 8 }}>
        <p style={dolTextStyle('medium/14-20', 'gray160')}>Hiện không có buổi học</p>
        <p style={dolTextStyle('regular/14-20', 'gray120')}>
          Bạn hiện không còn buổi học tiếp theo nào.
        </p>
      </div>
    );
  }
  return <NextClassCard next={course.nextSchedule} centerName={centerName} />;
}

/** Tag trạng thái theo registration (mappingLabelByRegisStatus doltech). */
function registrationTag(course: LmsStudentCourse): React.ReactNode {
  const status = course.registrationInfo.status;
  if (status.startsWith('bảo lưu')) return <RegistrationTag label="Bảo lưu" tone="yellow" />;
  if (status === 'đổi lớp') return <RegistrationTag label="Đổi lớp" tone="dashed" />;
  if (status === 'thôi học') return <RegistrationTag label="Thôi học" tone="dashed" />;
  if (status === 'bỏ lớp') return <RegistrationTag label="Bỏ lớp" tone="dashed" />;
  if (course.publishStatus !== 'PUBLISHED' && course.course.classType === 'NORMAL') {
    return <RegistrationTag label="Đang chuẩn bị" tone="light-gray" />;
  }
  return null;
}

export interface CompletedCourseData {
  courseName: string;
  program: string;
  level: string;
  date: string;
  finalScore?: string;
  percentage: number;
  practiceCount: number;
  completedPracticeCount: number;
  totalAssignment: number;
  totalCompletedAssignment: number;
  streakCount?: number;
}

export interface CourseCardProps {
  variant: 'in-progress' | 'upcoming' | 'completed';
  /** in-progress / upcoming — dữ liệu course đầy đủ. */
  course?: LmsStudentCourse;
  /** completed — dữ liệu tổng kết (endpoint riêng của doltech). */
  completed?: CompletedCourseData;
  streakCount?: number;
  onClick?: () => void;
}

export function CourseCard({ variant, course, completed, streakCount, onClick }: CourseCardProps) {
  if (variant === 'completed') {
    if (!completed) return null;
    return (
      <article
        className="course-card course-card--completed"
        data-testid="lms-course-card-completed"
        style={{
          ...verticalSpace(12),
          minWidth: 298,
          padding: 16,
          backgroundColor: colorsV2.white100,
          borderRadius: 16,
          boxShadow: shadows.neutralBlueToBot1,
          cursor: 'pointer',
        }}
        onClick={onClick}
      >
        <div className="flex items-center justify-between">
          <ProgramLogo program={completed.program} />
        </div>
        <h3 className="truncate" style={{ ...dolTextStyle('semi-bold/20-28', 'black100') }}>
          {completed.courseName}
        </h3>
        <div style={{ ...verticalSpace(8), padding: '14px 16px 12px', backgroundColor: colorsV2.green10, borderRadius: 8 }}>
          <p style={dolTextStyle('medium/14-20', 'gray180')}>
            {completed.program} {completed.level} · Hoàn thành {completed.date}
          </p>
          {completed.finalScore && (
            <p style={dolTextStyle('medium/14-20', 'gray180')}>
              Điểm cuối khóa: <span style={dolTextStyle('bold/14-20', 'green100')}>{completed.finalScore}</span>
            </p>
          )}
          <p style={dolTextStyle('regular/14-20', 'gray120')}>
            Assignment: {completed.totalCompletedAssignment}/{completed.totalAssignment}
          </p>
        </div>
        <div style={{ ...verticalSpace(8) }}>
          <div className="grid items-center" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto auto', columnGap: 8 }}>
            <span style={dolTextStyle('regular/14-20', 'gray120')}>Luyện tập:</span>
            <span style={dolTextStyle('medium/14-20', 'gray80')}>
              {completed.completedPracticeCount}/{completed.practiceCount}
            </span>
            <StreakPill streakCount={completed.streakCount} />
          </div>
          <div className="grid items-center" style={{ gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 8 }}>
            <span style={{ display: 'block', height: 8, borderRadius: 6, backgroundColor: colorsV2.gray10, overflow: 'hidden' }}>
              <span
                style={{
                  display: 'block',
                  height: '100%',
                  width: `${completed.percentage}%`,
                  borderRadius: 6,
                  backgroundColor: colorsV2.green100,
                }}
              />
            </span>
            <span style={dolTextStyle('regular/12-20', 'gray80')}>{completed.percentage}%</span>
          </div>
        </div>
      </article>
    );
  }

  if (!course) return null;
  const { opDataCourseInfo } = course.course;
  const centerName = `Center ${opDataCourseInfo.center ?? ''}`.trim();
  const stats = course.courseStatistic;

  return (
    <article
      className={`course-card course-card--${variant}`}
      data-testid={`lms-course-card-${variant}`}
      style={{
        ...verticalSpace(12),
        minWidth: 298,
        padding: 16,
        backgroundColor: colorsV2.white100,
        borderRadius: 16,
        boxShadow: shadows.neutralBlueToBot1,
        cursor: 'pointer',
      }}
      onClick={onClick}
    >
      {/* Program row + tag */}
      <div className="flex h-8 items-center justify-between">
        <ProgramLogo program={opDataCourseInfo.program} />
        {registrationTag(course)}
      </div>

      <h3 className="truncate" style={{ ...dolTextStyle('semi-bold/20-28', 'black100') }}>
        {course.personalizedCourseInfo.courseName}
      </h3>

      {/* Basic info: mode + level + center (CourseCardContentCourseBasicInfo) */}
      <div style={{ ...verticalSpace(16) }}>
        <p className="flex flex-wrap items-center" style={{ ...dolTextStyle('regular/14-20', 'gray120'), ...flexGap(12) }}>
          <span className="capitalize">{opDataCourseInfo.group}</span>
          <span style={dolTextStyle('medium/14-20', 'gray180')}>
            {opDataCourseInfo.program} {opDataCourseInfo.level}
          </span>
          <span>{centerName}</span>
        </p>
        <div className="flex flex-wrap items-center" style={{ ...flexGap(8) }}>
          {opDataCourseInfo.classDate.map((day) => (
            <DayChip key={day} day={day} />
          ))}
        </div>
      </div>

      {variant === 'upcoming' ? (
        <div style={{ ...verticalSpace(8), padding: '14px 16px 12px', backgroundColor: colorsV2.gray5, borderRadius: 8 }}>
          <p style={dolTextStyle('medium/14-20', 'gray160')}>Khóa học sắp bắt đầu</p>
          <p style={dolTextStyle('regular/14-20', 'gray120')}>
            {course.nextSchedule?.date
              ? `Lớp của bạn dự kiến sẽ bắt đầu vào ngày ${course.nextSchedule.date}`
              : 'Lớp của bạn sẽ sớm được công bố lịch khai giảng.'}
          </p>
        </div>
      ) : (
        <>
          <CourseCardBody course={course} centerName={centerName} />
          <div style={{ ...verticalSpace(8) }}>
            <div className="grid items-center" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto auto', columnGap: 8 }}>
              <span style={dolTextStyle('regular/14-20', 'gray120')}>Đã học được:</span>
              <span style={dolTextStyle('regular/14-20', 'gray80')}>
                <span style={{ fontWeight: 500, color: colorsV2.gray120 }}>
                  {stats.totalPassedExtraSession > 0
                    ? `${stats.totalPassedStandardSession}+${stats.totalPassedExtraSession}`
                    : stats.totalPassedStandardSession}
                </span>{' '}
                / {stats.totalSession}
              </span>
              <StreakPill streakCount={streakCount} />
            </div>
            <ClassProcessDots schedule={course.scheduleData} />
          </div>
        </>
      )}
    </article>
  );
}
