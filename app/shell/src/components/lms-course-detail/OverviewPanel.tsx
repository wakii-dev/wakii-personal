// OverviewPanel — nội dung tab Overview của trang chi tiết khóa học (port rút
// gọn StudentMyClassOverviewMainContent doltech):
//   SyllabusHeader — tên khóa (semi-bold/24-32) + tag trạng thái + card thông
//   tin (Your classmates / Course duration / Teachers — SectionOfflineCourseInfo);
//   SyllabusWeekOverview — 4 ô thống kê (Attendance / Buổi học / Bài luyện tập /
//   Assignment) với progress bar;
//   SectionStudentProgressOverview — thẻ buổi tiếp theo + buổi gần nhất.
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { LmsCourseDetail } from '../../api/lms';
import { IconCalendar, IconClock, IconCenter, IconRoom } from '../lms/lms-icons';
import { dolTextStyle, flexGap, verticalSpace } from '../lms/lms-tokens';
import { IconPeople, IconTeacherRole } from './course-detail-icons';

/** StudentCourseStatus parity — tag In progress / Completed / Upcoming. */
const COURSE_STATUS: Record<string, { label: string; bg: keyof typeof colorsV2; color: keyof typeof colorsV2 }> = {
  IN_PROGRESS: { label: 'In progress', bg: 'blue5', color: 'blue100' },
  COMPLETED: { label: 'Completed', bg: 'green10', color: 'green100' },
  UPCOMING: { label: 'Upcoming', bg: 'gray10', color: 'gray120' },
};

function CourseStatusTag({ status }: { status?: string }) {
  const cfg = COURSE_STATUS[status ?? ''] ?? COURSE_STATUS.UPCOMING;
  return (
    <span
      data-testid="overview-course-status"
      style={{
        ...dolTextStyle('medium/12-20', cfg.color),
        padding: '2px 10px',
        borderRadius: 12,
        backgroundColor: colorsV2[cfg.bg],
        justifySelf: 'start',
      }}
    >
      {cfg.label}
    </span>
  );
}

/** Một cột trong card thông tin (column-header icon + title SemiBold/14-20). */
function InfoColumn({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div style={{ display: 'grid', rowGap: 4, minWidth: 0 }}>
      <div
        className="flex items-center"
        style={{ gap: 6, marginBottom: 8, color: colorsV2.black60 }}
      >
        {icon}
        <span style={dolTextStyle('semi-bold/14-20', 'gray180')}>{title}</span>
      </div>
      {children}
    </div>
  );
}

/** Một ô thống kê có progress bar (SectionOverviewPractice StatisticItem parity). */
function StatisticBlock({
  title,
  value,
  percentage,
}: {
  title: string;
  value: string;
  percentage: number;
}) {
  return (
    <div
      className="statistic-block"
      data-testid={`overview-stat-${title}`}
      style={{ ...verticalSpace(8), padding: 16, borderRadius: 12, backgroundColor: colorsV2.white100 }}
    >
      <span style={dolTextStyle('regular/14-20', 'gray120')}>{title}</span>
      <span style={dolTextStyle('semi-bold/20-28', 'gray180')}>{value}</span>
      <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 8, alignItems: 'center' }}>
        <span style={{ display: 'block', height: 8, borderRadius: 6, backgroundColor: colorsV2.gray10, overflow: 'hidden' }}>
          <span
            style={{
              display: 'block',
              height: '100%',
              width: `${Math.min(100, Math.max(0, percentage))}%`,
              borderRadius: 6,
              backgroundColor: colorsV2.primary100,
            }}
          />
        </span>
        <span style={dolTextStyle('regular/12-20', 'gray80')}>{percentage}%</span>
      </span>
    </div>
  );
}

/** Hàng lịch một buổi (NextClass card / previous row). */
function ScheduleRow({ label, schedule }: { label: string; schedule: NonNullable<LmsCourseDetail['courseInfo']['nextSchedule']> }) {
  const items = [
    { icon: <IconCalendar size={16} />, k: 'Date', v: schedule.date ?? '-' },
    { icon: <IconClock size={16} />, k: 'Time', v: `${schedule.startTime ?? '-'} - ${schedule.endTime ?? '-'}` },
    { icon: <IconCenter size={16} />, k: 'Center', v: schedule.center ?? '-' },
    { icon: <IconRoom size={16} />, k: 'Room', v: schedule.room ?? '-' },
  ];
  return (
    <div style={{ ...verticalSpace(8), padding: 12, borderRadius: 8, backgroundColor: colorsV2.blue5 }}>
      <p style={{ ...dolTextStyle('semi-bold/14-20', 'blue100'), margin: 0 }}>{label}</p>
      <div className="grid grid-cols-2 items-center" style={{ gap: 8 }}>
        {items.map((item) => (
          <span key={item.k} className="flex items-center" style={{ ...flexGap(6) }}>
            <span style={{ color: colorsV2.blue100, display: 'flex' }}>{item.icon}</span>
            <span style={dolTextStyle('medium/14-20', 'blue100')}>
              {item.k}: <span style={{ fontWeight: 400 }}>{item.v}</span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Section title "BÀI LUYỆN TẬP" (SectionTitleUppercaseLine parity). */
function SectionTitle({ title }: { title: string }) {
  return (
    <p style={{ ...dolTextStyle('semi-bold/14-20', 'gray120'), textTransform: 'uppercase', margin: 0 }}>
      {title}
    </p>
  );
}

export interface OverviewPanelProps {
  courseDetail: LmsCourseDetail;
}

export function OverviewPanel({ courseDetail }: OverviewPanelProps) {
  const { courseInfo, registrationInfo, syllabus } = courseDetail;
  const {
    correctCourseName,
    opDataSubClassId,
    teachers,
    students,
    sessionStatistic,
    nextSchedule,
    previousSchedule,
  } = courseInfo;

  const attendance = registrationInfo?.attendanceStatistic;
  const practiceTotal = syllabus?.totalPractice ?? 0;
  const practiceDone = syllabus?.totalCompletePractice ?? 0;
  const assignmentTotal = syllabus?.assignment?.totalResources ?? 0;
  const assignmentDone = syllabus?.assignment?.totalDone ?? 0;

  return (
    <div className="overview-panel" style={verticalSpace(32)}>
      {/* SyllabusHeader parity */}
      <section aria-label="Thông tin khóa học" style={verticalSpace(24)}>
        <h1
          style={{ ...dolTextStyle('semi-bold/24-32', 'black100'), margin: 0, wordBreak: 'break-word' }}
          data-testid="overview-course-name"
        >
          {correctCourseName}
        </h1>
        <CourseStatusTag status={opDataSubClassId?.correctedCourseStatus} />

        {/* SectionOfflineCourseInfo parity — xếp chồng <612px, 3 cột ≥612px */}
        <div
          className="grid grid-cols-1 min-[612px]:grid-cols-3"
          style={{ gap: 24, padding: '16px 20px', borderRadius: 16, backgroundColor: colorsV2.white100 }}
        >
          <InfoColumn icon={<IconPeople size={20} />} title="Your classmates">
            <p style={{ ...dolTextStyle('regular/14-20', 'gray120'), margin: '0 0 12px' }}>
              DOLBies who share this learning experience with you
            </p>
            <div className="flex flex-wrap" style={{ ...flexGap(8) }}>
              {students.map((s) => (
                <span
                  key={s.email}
                  title={s.name}
                  className="grid place-items-center rounded-full"
                  style={{
                    ...dolTextStyle('medium/12-20', 'gray180'),
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    backgroundColor: colorsV2.primary10,
                  }}
                >
                  {s.name.charAt(0)}
                </span>
              ))}
              <span style={dolTextStyle('regular/14-20', 'gray120')}>{students.length} DOLBies</span>
            </div>
          </InfoColumn>
          <InfoColumn icon={<IconCalendar size={20} />} title="Course duration">
            <p style={{ ...dolTextStyle('regular/14-20', 'gray120'), margin: 0 }}>
              Start: {opDataSubClassId?.startDate ?? '-'}
            </p>
            <p style={{ ...dolTextStyle('regular/14-20', 'gray120'), margin: 0 }}>
              End: {opDataSubClassId?.endDate ?? '-'}
            </p>
          </InfoColumn>
          <InfoColumn icon={<IconTeacherRole size={20} />} title="Teachers">
            <div style={verticalSpace(4)}>
              {teachers.map((t) => (
                <p key={t.teacherInfo.email} style={{ ...dolTextStyle('regular/14-20', 'gray120'), margin: 0 }}>
                  {t.teacherInfo.name}
                </p>
              ))}
            </div>
          </InfoColumn>
        </div>
      </section>

      {/* SyllabusWeekOverview parity — 4 ô thống kê */}
      <section aria-label="Thống kê khóa học" style={verticalSpace(12)}>
        <SectionTitle title="Bài luyện tập" />
        <div className="grid grid-cols-1 min-[612px]:grid-cols-2" style={{ gap: 12 }}>
          <StatisticBlock
            title="Attendance"
            value={`${attendance?.presentCount ?? 0}/${attendance?.totalCount ?? 0} buổi`}
            percentage={attendance?.presentPercentage ?? 0}
          />
          <StatisticBlock
            title="Buổi học"
            value={`${sessionStatistic.countStandardSessionPassed}${
              sessionStatistic.countExtraSessionPassed > 0
                ? `+${sessionStatistic.countExtraSessionPassed}`
                : ''
            } / ${sessionStatistic.totalSession}`}
            percentage={sessionStatistic.sessionPassedPercentage}
          />
          <StatisticBlock
            title="Practice"
            value={`${practiceDone}/${practiceTotal} bài`}
            percentage={practiceTotal > 0 ? Math.round((practiceDone / practiceTotal) * 100) : 0}
          />
          <StatisticBlock
            title="Assignment"
            value={`${assignmentDone}/${assignmentTotal} bài`}
            percentage={assignmentTotal > 0 ? Math.round((assignmentDone / assignmentTotal) * 100) : 0}
          />
        </div>
      </section>

      {/* SectionStudentProgressOverview parity */}
      <section aria-label="Lịch học" style={verticalSpace(12)}>
        <SectionTitle title="Lịch học" />
        <div style={verticalSpace(12)}>
          {nextSchedule && <ScheduleRow label="Buổi tiếp theo" schedule={nextSchedule} />}
          {previousSchedule && (
            <p style={{ ...dolTextStyle('regular/14-20', 'gray120'), margin: 0 }}>
              Buổi gần nhất: {previousSchedule.date ?? '-'} · {previousSchedule.startTime ?? '-'} -{' '}
              {previousSchedule.endTime ?? '-'} · {previousSchedule.room ?? '-'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
