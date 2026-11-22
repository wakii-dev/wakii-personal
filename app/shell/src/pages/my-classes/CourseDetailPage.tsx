// CourseDetailPage — trang chi tiết khóa học LMS Student (port
// LmsStudentCourseDetailOverviewPage + LayoutPageLmsStudentDetail doltech):
// header (back + logo + tên khóa + menu drawer <1025px) · sidebar trái 280px
// (menu 24 keys điều kiện theo resource types, chỉ ≥1025px) · body 712px switch
// panel theo menu (Overview = course info summary; còn lại placeholder liệt kê
// spec doltech). Dữ liệu: useCourseDetail (live-first, fixture fallback).
//
// Self-contained — route wiring do coordinator gắn:
//   <Route path="/my-classes/courses/:courseId" element={<CourseDetailRoute />} />
// CourseDetailRoute đọc :courseId (+ ?menu= / ?weekKey= nếu truyền).
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Skeleton } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import { useCourseDetail } from '../../api/lms';
import { CourseDetailHeader } from '../../components/lms-course-detail/CourseDetailHeader';
import {
  CourseDetailSider,
  MENU_KEY,
  type CourseDetailMenuKey,
  type CourseDetailMenuSelection,
} from '../../components/lms-course-detail/CourseDetailSider';
import { OverviewPanel } from '../../components/lms-course-detail/OverviewPanel';
import { PlaceholderPanel } from '../../components/lms-course-detail/PlaceholderPanel';

export interface CourseDetailPageProps {
  /** subClassKey khóa học (route :courseId). */
  courseId?: string;
  /** Menu active lúc mount (route-ready). */
  initialMenuKey?: CourseDetailMenuKey;
  /** Tuần syllabus active lúc mount (khi initialMenuKey = HOMEWORK). */
  initialWeekKey?: string;
}

export function CourseDetailPage({
  courseId: courseIdProp,
  initialMenuKey = MENU_KEY.OVERVIEW,
  initialWeekKey,
}: CourseDetailPageProps) {
  const navigate = useNavigate();
  const params = useParams();
  const courseId = courseIdProp ?? params.courseId;
  const { data: courseDetail, isPending } = useCourseDetail(courseId);

  const [selection, setSelection] = useState<CourseDetailMenuSelection>({
    menuKey: initialMenuKey,
    weekKey: initialWeekKey,
  });

  const weeks = courseDetail.syllabus?.weeks?.length
    ? courseDetail.syllabus.weeks
    : courseDetail.courseInfo.syllabusWeekMenus;
  const activeWeek =
    weeks.find((w) => w.key === selection.weekKey) ?? weeks[0];

  const headerSubName = useMemo(() => {
    // ROLLING parity: "Giai đoạn x - skill - ngày" (getCourseName doltech)
    if (courseDetail.courseInfo.classType !== 'ROLLING') return undefined;
    const sub = courseDetail.courseInfo.opDataSubClassId;
    const skills = sub?.skillNames?.join(', ');
    return `Giai đoạn ${sub?.subClassNumber ?? 1}${skills ? ` - ${skills}` : ''} - ${
      sub?.startDate ?? ''
    } -> ${sub?.endDate ?? ''}`;
  }, [courseDetail]);

  const onSelect = (next: CourseDetailMenuSelection) => setSelection(next);

  return (
    <div
      className="course-detail-page relative min-h-screen"
      style={{
        backgroundColor: colorsV2.gray10,
        '--lms-topbar-h': `${shellGeometry.topbarHeight}px`,
      } as React.CSSProperties}
    >
      {/* Header — fixed trắng 64px, border-bottom gray20 (LmsStudentDetailHeader) */}
      <header
        className="fixed inset-x-0 top-0 z-30"
        style={{
          height: 'var(--lms-topbar-h)',
          backgroundColor: colorsV2.white100,
          borderBottom: `1px solid ${colorsV2.gray20}`,
        }}
      >
        <CourseDetailHeader
          courseName={courseDetail.courseInfo.correctCourseName}
          classType={courseDetail.courseInfo.classType}
          courseSubName={headerSubName}
          studentRegistrationInfo={{
            status: courseDetail.registrationInfo?.registrationStatus,
            updateStatusDate: courseDetail.registrationInfo?.updateStatusDate,
          }}
          onBack={() => navigate('/my-classes')}
          sidebarMenuContent={
            <CourseDetailSider
              courseDetail={courseDetail}
              activeMenuKey={selection.menuKey}
              activeWeekKey={selection.weekKey ?? activeWeek?.key}
              onSelect={onSelect}
            />
          }
        />
      </header>

      {/* Container doltech: padding responsive 16/24/32 → 60px bottom */}
      <div className="pt-[var(--lms-topbar-h)]">
        <div style={{ padding: '16px 16px 32px' }}>
        <div className="mx-auto grid max-w-[1080px] grid-cols-1 min-[1025px]:grid-cols-[280px_712px] min-[1025px]:justify-between min-[1025px]:gap-5">
          {/* StickySidebar — chỉ ≥1025px (LayoutPageLmsStudentDetail) */}
          <aside className="hidden min-[1025px]:block" aria-label="Menu khóa học">
            <div
              className="sticky overflow-y-auto"
              style={{
                top: 'var(--lms-topbar-h)',
                height: 'calc(100vh - var(--lms-topbar-h))',
                padding: '32px 0 60px',
                margin: '-32px 0 -60px',
              }}
            >
              {isPending ? (
                <Skeleton variant="card" />
              ) : (
                <CourseDetailSider
                  courseDetail={courseDetail}
                  activeMenuKey={selection.menuKey}
                  activeWeekKey={selection.weekKey ?? activeWeek?.key}
                  onSelect={onSelect}
                />
              )}
            </div>
          </aside>

          {/* Body section */}
          <main className="body-section min-w-0" data-testid="course-detail-body">
            {isPending ? (
              <Skeleton variant="card" />
            ) : selection.menuKey === MENU_KEY.OVERVIEW ? (
              <OverviewPanel courseDetail={courseDetail} />
            ) : (
              <PlaceholderPanel
                menuKey={selection.menuKey}
                weekName={
                  selection.menuKey === MENU_KEY.HOMEWORK ? activeWeek?.name : undefined
                }
              />
            )}
          </main>
        </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Route-ready export — coordinator wire:
 *   <Route path="/my-classes/courses/:courseId" element={<CourseDetailRoute />} />
 * Query tùy chọn: ?menu=&lt;MENU_KEY&gt; (vd vocab, ai-mock-test) & ?weekKey=week-06.
 */
export function CourseDetailRoute() {
  const { courseId } = useParams();
  const [searchParams] = useSearchParams();
  const menuParam = searchParams.get('menu');
  const initialMenuKey =
    menuParam && menuParam in MENU_KEY ? (menuParam as CourseDetailMenuKey) : undefined;
  return (
    <CourseDetailPage
      courseId={courseId}
      initialMenuKey={initialMenuKey}
      initialWeekKey={searchParams.get('weekKey') ?? undefined}
    />
  );
}

export default CourseDetailRoute;
