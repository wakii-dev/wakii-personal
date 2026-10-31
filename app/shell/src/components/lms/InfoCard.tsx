// InfoCard — cột info phải của dashboard home (port HomePageSidebarInfoContent
// + SideCardNextClass/ProfileUpdate/InProgressCourse/Streak doltech; width 304,
// gap 16). SideCardRoadmap (banner Tết Lunar đang call API riêng của doltech)
// chưa port — xem TODO ở report.
import { Avatar } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { LmsRecentAttendance, LmsStudentCourse, LmsUserProfile } from '../../api/lms';
import {
  IconArrowRight,
  IconAttendanceA,
  IconAttendanceP,
  IconCalendar,
  IconFlame,
} from './lms-icons';
import { dolCard, dolTextStyle, dotDivider, flexGap, verticalSpace } from './lms-tokens';

const WEEKDAYS_VI = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

/** formatDate + WEEKDAY_FORMAT doltech — "Thứ ba 28/10". */
function formatWeekdayDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${WEEKDAYS_VI[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Chữ cái đầu mỗi skill ghép lại (getSkillName doltech: Speaking+Listening → SL). */
function skillInitials(skillNames?: string[]): string {
  return (skillNames ?? []).map((s) => s.charAt(0)).join('');
}

/** Vòng tròn tiến độ 76px (ProgressCircle doltech) — conic + số % giữa. */
function ProgressCircle({ percentage, size = 76 }: { percentage: number; size?: number }) {
  return (
    <span
      role="img"
      aria-label={`Tiến độ ${percentage}%`}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: `conic-gradient(${colorsV2.blue100} ${percentage}%, ${colorsV2.gray20} 0)`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: size - 12,
          height: size - 12,
          borderRadius: '50%',
          backgroundColor: colorsV2.white100,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span style={dolTextStyle('bold/14-20', 'blue100')}>{percentage}%</span>
      </span>
    </span>
  );
}

/** SideCardNextClass parity — buổi học gần đây + badge P/A. */
function NextClassCard({ sessions }: { sessions: LmsRecentAttendance[] }) {
  return (
    <section className="side-card-next-class" style={{ ...dolCard(), ...verticalSpace(20) }} aria-label="Buổi học gần đây">
      <p style={{ ...dolTextStyle('semi-bold/16-24', 'gray180'), marginBottom: 8 }}>Buổi học gần đây</p>
      {sessions.map((session, idx) => {
        const absent = session.attendanceStatus === 'ABSENT';
        return (
          <div key={`${session.sessionNumber}-${session.date}`}>
            <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 16 }}>
              <div style={{ ...verticalSpace(4) }}>
                <p className="flex items-center" style={{ ...dolTextStyle('medium/12-20', 'gray120'), ...flexGap(8) }}>
                  {session.program} {session.level}
                  {(session.subClassNumber ?? 0) > 0 && (
                    <>
                      <span style={dotDivider('gray40')} />
                      Giai đoạn {session.subClassNumber}
                    </>
                  )}
                  <span style={dotDivider('gray40')} />
                  {skillInitials(session.skillNames)}
                </p>
                <p className="flex items-center" style={{ ...flexGap(12) }}>
                  <span style={dolTextStyle('semi-bold/14-20', 'black100')}>Buổi {session.sessionNumber}</span>
                  <span className="flex items-center" style={{ ...flexGap(6), ...dolTextStyle('regular/12-20', 'gray120') }}>
                    <IconCalendar size={16} color={colorsV2.gray120} />
                    {formatWeekdayDate(session.date)}
                  </span>
                </p>
                <p style={dolTextStyle('regular/12-20', 'gray120')}>
                  {absent
                    ? 'Hãy chăm chỉ đi học để tiếp thu được bài học tốt nhất nhé!'
                    : 'Bạn đã hoàn thành buổi học, hãy ôn lại bài và làm thêm bài tập nhé!'}
                </p>
                <span style={dolTextStyle('regular/12-20', 'blue100')}>View Summary</span>
              </div>
              <span
                className="flex items-center"
                style={{
                  padding: '0 12px',
                  borderRadius: 8,
                  backgroundColor: absent ? colorsV2.red10 : colorsV2.blue10,
                }}
                aria-label={absent ? 'Vắng mặt' : 'Có mặt'}
              >
                {absent ? (
                  <IconAttendanceA size={16} color={colorsV2.red100} />
                ) : (
                  <IconAttendanceP size={16} color={colorsV2.blue100} />
                )}
              </span>
            </div>
            {idx < sessions.length - 1 && (
              <div style={{ height: 1, backgroundColor: colorsV2.gray20, marginTop: 20 }} aria-hidden="true" />
            )}
          </div>
        );
      })}
    </section>
  );
}

/** SideCardProfileUpdate parity — progress profile + link Your profile. */
function ProfileUpdateCard({
  userProfile,
  onViewUserInfo,
}: {
  userProfile: LmsUserProfile;
  onViewUserInfo?: () => void;
}) {
  const pct = userProfile.completedStatistic.progressPercentage;
  return (
    <section
      className="side-card-profile-update grid"
      style={{ ...dolCard(), gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 16 }}
      aria-label="Hoàn thành thông tin profile của bạn"
    >
      <div>
        <p style={{ ...dolTextStyle('semi-bold/16-24', 'gray180') }}>Hoàn thành thông tin profile của bạn</p>
        <div
          className="grid items-center"
          style={{ gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 8, margin: '4px 0 8px' }}
        >
          <span
            style={{
              display: 'block',
              height: 8,
              borderRadius: 6,
              backgroundColor: colorsV2.blue10,
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                display: 'block',
                height: '100%',
                width: `${pct}%`,
                borderRadius: 6,
                backgroundColor: colorsV2.blue100,
              }}
            />
          </span>
          <span style={dolTextStyle('regular/12-20', 'gray80')}>{pct}%</span>
        </div>
        <button
          type="button"
          className="flex cursor-pointer items-center border-none bg-transparent p-0"
          style={{ ...flexGap(4), color: colorsV2.blue100 }}
          onClick={onViewUserInfo}
        >
          <span style={dolTextStyle('medium/14-20', 'blue100')}>Your profile</span>
          <IconArrowRight size={16} />
        </button>
      </div>
      <Avatar size={40} src={userProfile.studentAvatarInfo.path || userProfile.contact.avatarUrl || undefined} alt={userProfile.contact.fullName}>
        {userProfile.contact.fullName?.charAt(0)?.toUpperCase() ?? '?'}
      </Avatar>
    </section>
  );
}

/** SideCardInProgressCourse parity — từng khóa + vòng % . */
function InProgressCourseCard({ courses }: { courses: LmsStudentCourse[] }) {
  return (
    <section className="side-card-in-progress-course" style={{ ...dolCard(), ...verticalSpace(20) }} aria-label="Khóa học đang học">
      {courses.map((course, idx) => {
        const { program, level } = course.course.opDataCourseInfo;
        const pct = course.courseStatistic.passedSessionPercentage;
        return (
          <div key={course.course.subClassKey}>
            <div className="grid items-center" style={{ gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 16 }}>
              <div>
                <p style={{ ...dolTextStyle('semi-bold/16-24', 'gray180'), marginBottom: 4 }}>
                  Khóa học {program} {level}
                </p>
                <p style={dolTextStyle('regular/12-20', 'gray120')}>
                  Bạn đã học được {pct}% khóa học {course.personalizedCourseInfo.courseName}
                </p>
              </div>
              <div style={{ width: 76 }}>
                <ProgressCircle percentage={pct} />
              </div>
            </div>
            {idx < courses.length - 1 && (
              <div style={{ height: 1, backgroundColor: colorsV2.gray20, marginTop: 20 }} aria-hidden="true" />
            )}
          </div>
        );
      })}
    </section>
  );
}

/** SideCardStreak parity — nhắc streak + hộp lửa gradient (asset doltech). */
function StreakCard({ courseName }: { courseName: string }) {
  return (
    <section
      className="side-card-streak grid"
      style={{ ...dolCard(), gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 16 }}
      aria-label="Streak học tập"
    >
      <div>
        <p style={{ ...dolTextStyle('semi-bold/16-24', 'gray180'), marginBottom: 4 }}>
          Làm bài để bắt đầu streak đầu tiên!
        </p>
        <p style={dolTextStyle('regular/12-20', 'gray120')}>
          Số streak cao nhất mà bạn có thuộc khóa học {courseName}
        </p>
      </div>
      <div
        className="flex items-center justify-center"
        // gradient asset SideCardStreak doltech (fee0da→ffe5dd) — không có token palette
        style={{ width: 68, borderRadius: 8, background: 'linear-gradient(135deg, #fee0da 0%, #ffe5dd 97.43%)' }}
      >
        <IconFlame size={32} color={colorsV2.red100} />
      </div>
    </section>
  );
}

export interface InfoCardProps {
  courses?: LmsStudentCourse[];
  userProfile?: LmsUserProfile;
  studentRecentAttendance?: LmsRecentAttendance[];
  onViewUserInfo?: () => void;
}

/** Cột info phải — HomePageSidebarInfoContent parity (width 304, gap 16). */
export function InfoCard({ courses, userProfile, studentRecentAttendance, onViewUserInfo }: InfoCardProps) {
  return (
    <div className="home-page-sidebar-info-content" style={{ ...verticalSpace(16), width: 304, paddingBottom: 32 }}>
      {(studentRecentAttendance?.length ?? 0) > 0 && <NextClassCard sessions={studentRecentAttendance!} />}
      {userProfile && userProfile.completedStatistic.progressPercentage < 100 && (
        <ProfileUpdateCard userProfile={userProfile} onViewUserInfo={onViewUserInfo} />
      )}
      {(courses?.length ?? 0) > 0 && <InProgressCourseCard courses={courses!} />}
      <StreakCard courseName="IELTS 7.0" />
    </div>
  );
}
