// HomePage — LMS STUDENT DASHBOARD HOME (port LmsStudentDashboardHome +
// HomePageMainContent + HomePageSidebarInfoContent doltech): shell topbar+sider,
// main content (remind → study progress → khóa đang học → gợi ý → resources),
// sidebar info phải (≥1025px). Dữ liệu: useLmsDashboard (live-first, fixture
// fallback khi LMS service chưa có — UI giống hệt 2 nguồn).
//
// Self-contained export — route wiring do coordinator gắn sau review.
import { Skeleton } from '@wakii/ui-kit';
import { useLmsDashboard } from '../../api/lms';
import { DashboardHeader } from '../../components/lms/DashboardHeader';
import { CourseCard } from '../../components/lms/CourseCard';
import { InfoCard } from '../../components/lms/InfoCard';
import { LmsShell } from '../../components/lms/LmsShell';
import { SectionRecommendedCourse, getSuggestedCourse } from '../../components/lms/SectionRecommendedCourse';
import { SectionRemind } from '../../components/lms/SectionRemind';
import { SectionResources } from '../../components/lms/SectionResources';
import {
  COMPLETED_COURSE_STATISTIC_ICONS,
  SectionStudyProgress,
} from '../../components/lms/SectionStudyProgress';
import { StudentSider } from '../../components/lms/StudentSider';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { dolTextStyle, flexGap } from '../../components/lms/lms-tokens';
import { IconSearch } from '../../components/lms/lms-icons';

/** COURSE_LEVEL_ORDER doltech — xếp hạng level để lấy khóa cao nhất đang học. */
const COURSE_LEVEL_ORDER: Record<string, number> = {
  PRE: 100,
  '4.0': 200,
  '5.0': 300,
  '6.0': 400,
  '6.5': 500,
  '7.0': 600,
  INT0: 700,
  INT1: 800,
  INT2: 900,
};

/**
 * Feedback link — getFeedbackLink doltech port rút gọn: preset survey theo
 * classType (NORMAL offline). Full mapping skill/program (W/SL/R online-offline)
 * land cùng LMS service — TODO ghi ở report.
 */
function getFeedbackLink(hasUnsubmitted: boolean): string | null {
  return hasUnsubmitted ? 'https://survey.hsforms.com/1g5TUkSxITkKu845d8ANC8Q4a81j' : null;
}

/** Section "Khóa đang học" — SectionInProgressCoursesStates parity (đầy đủ /
 * upcoming-only / completed-only empty states). */
function SectionInProgressCourses({
  courses,
  existingCourseCheck,
  loading,
}: {
  courses: ReturnType<typeof useLmsDashboard>['data']['inProgressCourseData'];
  existingCourseCheck: ReturnType<typeof useLmsDashboard>['data']['existingCourseCheck'];
  loading: boolean;
}) {
  if (loading) {
    return (
      <section aria-label="Khóa đang học" style={{ display: 'grid', rowGap: 16 }}>
        <Skeleton variant="card" />
      </section>
    );
  }

  const activeCourses = courses.filter((c) =>
    ['bình thường', 'chuyển từ lớp cũ', 'học song song', 'bảo lưu học lại', 'hỗ trợ học lại'].includes(
      c.registrationInfo.status,
    ),
  );
  const count = activeCourses.length;

  if (count > 0) {
    return (
      <section className="in-progress-courses" aria-label="Khóa đang học" style={{ display: 'grid', rowGap: 20 }}>
        <p style={{ ...dolTextStyle('semi-bold/14-20', 'gray120'), textTransform: 'uppercase' }}>
          {`Khóa đang học (${count})`}
        </p>
        <div className={`grid gap-4 ${count === 1 ? '' : 'md:grid-cols-2'}`}>
          {courses.map((course) => (
            <CourseCard key={course.course.subClassKey} variant="in-progress" course={course} />
          ))}
        </div>
      </section>
    );
  }

  if (existingCourseCheck.existingUpComingCourse) {
    return (
      <section aria-label="Khóa đang học" style={{ display: 'grid', rowGap: 20 }}>
        <p style={{ ...dolTextStyle('semi-bold/14-20', 'gray120'), textTransform: 'uppercase' }}>Khóa đang học</p>
        <div
          className="grid place-items-center"
          style={{ padding: 24, borderRadius: 16, backgroundColor: colorsV2.white100, gap: 8 }}
        >
          <p style={dolTextStyle('medium/14-20', 'gray100')}>
            Khóa học của bạn sẽ được diễn ra trong thời gian sắp tới.
          </p>
        </div>
      </section>
    );
  }

  if (existingCourseCheck.existingCompletedCourse) {
    return (
      <section aria-label="Khóa đang học" style={{ display: 'grid', rowGap: 20 }}>
        <p style={{ ...dolTextStyle('semi-bold/14-20', 'gray120'), textTransform: 'uppercase' }}>Khóa đang học</p>
        <div
          className="grid place-items-center"
          style={{ padding: 24, borderRadius: 16, backgroundColor: colorsV2.white100, gap: 8 }}
        >
          <p style={dolTextStyle('medium/14-20', 'gray100')}>Bạn đang không theo học khóa học nào.</p>
          <button
            type="button"
            className="flex cursor-pointer items-center border-none bg-transparent p-0"
            style={{ ...flexGap(4), color: colorsV2.blue100 }}
            onClick={() => window.open('https://www.dolenglish.vn/khoa-hoc-ielts', '_blank')}
          >
            <span style={dolTextStyle('medium/14-20', 'blue100')}>Tìm kiếm khoá học</span>
            <IconSearch size={16} />
          </button>
        </div>
      </section>
    );
  }
  return null;
}

export function HomePage() {
  const { data, isPending } = useLmsDashboard();
  const {
    statistic,
    userProfile,
    inProgressCourseData,
    existingCourseCheck,
    reminder,
    studentRecentAttendance,
  } = data;

  const { submittedEntranceForm, unSubmittedFeedbackCourse } = reminder ?? {};
  const showReminder = !submittedEntranceForm || unSubmittedFeedbackCourse;

  // khóa đang học level cao nhất → gợi ý khóa kế tiếp (HomePageMainContent doltech)
  const highestCourse = inProgressCourseData.reduce<(typeof inProgressCourseData)[number] | null>(
    (prev, current) => {
      const currentLevel = current.course.opDataCourseInfo.level;
      const prevLevel = prev?.course.opDataCourseInfo.level ?? '';
      if (!prev || (COURSE_LEVEL_ORDER[currentLevel] ?? 0) > (COURSE_LEVEL_ORDER[prevLevel] ?? 0)) {
        return current;
      }
      return prev;
    },
    null,
  );

  return (
    <LmsShell
      header={<DashboardHeader userProfile={userProfile} />}
      sidebar={<StudentSider />}
    >
      {/* Container doltech: bg gray10, padding responsive 16/24/32, max-w 1200 */}
      <div
        className="lms-dashboard-home"
        style={{ backgroundColor: colorsV2.gray10, padding: '16px 16px 32px', overflow: 'auto' }}
      >
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-start min-[1025px]:grid-cols-[minmax(0,1fr)_auto] min-[1025px]:gap-14">
          {/* Main content — row-gap 50 (HomePageMainContent) */}
          <main className="grid" style={{ rowGap: 50 }}>
            {isPending ? (
              <Skeleton variant="card" />
            ) : (
              showReminder && (
                <SectionRemind
                  submittedEntranceForm={submittedEntranceForm}
                  unSubmittedFeedbackCourse={unSubmittedFeedbackCourse}
                  feedbackLink={getFeedbackLink(Boolean(unSubmittedFeedbackCourse))}
                />
              )
            )}

            {isPending ? (
              <Skeleton variant="card" />
            ) : (
              <SectionStudyProgress
                inProgressCourseCount={statistic.inProgressCoursesStatistics.totalCourse}
                inProgressStatistics={[
                  {
                    title: 'Attendance',
                    percentage: statistic.inProgressCoursesStatistics.presentAttendancePercentage,
                  },
                  {
                    title: 'Practice',
                    percentage: statistic.inProgressCoursesStatistics.completedPracticePercentage,
                  },
                  {
                    title: 'Assignment',
                    percentage: statistic.inProgressCoursesStatistics.completedAssignmentPercentage,
                  },
                ]}
                completedCourseCount={statistic.completedCoursesStatistics.totalCourse}
                upcomingCourseCount={statistic.upcomingCourseCount}
                completedCourseStatistics={[
                  {
                    title: 'Đi học',
                    totalResourceCount: statistic.completedCoursesStatistics.totalPresentAttendance,
                    resourceType: 'buổi',
                    icon: COMPLETED_COURSE_STATISTIC_ICONS.attendance,
                  },
                  {
                    title: 'Luyện tập',
                    totalResourceCount: statistic.completedCoursesStatistics.totalCompletedPractice,
                    resourceType: 'bài',
                    icon: COMPLETED_COURSE_STATISTIC_ICONS.practice,
                  },
                  {
                    title: 'Hoàn thành',
                    totalResourceCount: statistic.completedCoursesStatistics.totalCompletedAssignment,
                    resourceType: 'assignment',
                    icon: COMPLETED_COURSE_STATISTIC_ICONS.assignment,
                  },
                ]}
              />
            )}

            <SectionInProgressCourses
              courses={inProgressCourseData}
              existingCourseCheck={existingCourseCheck}
              loading={isPending}
            />

            <SectionRecommendedCourse
              recommendedCourse={getSuggestedCourse(highestCourse?.course.opDataCourseInfo.level)}
            />

            <SectionResources />
          </main>

          {/* Sidebar info — ẩn dưới 1025px (SidebarInfo doltech) */}
          <aside className="hidden min-[1025px]:block" aria-label="Thông tin nhanh">
            {!isPending && (
              <InfoCard
                courses={inProgressCourseData}
                userProfile={userProfile}
                studentRecentAttendance={studentRecentAttendance}
              />
            )}
          </aside>
        </div>
      </div>
    </LmsShell>
  );
}
