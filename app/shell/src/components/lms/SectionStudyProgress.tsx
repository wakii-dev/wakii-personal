// SectionStudyProgress — widget "Xem nhanh quá trình học của bạn" (port
// SectionYourStudyProgress + BoxYourStudyProgressInprogress/Upcoming/Completed +
// ItemSmallMetricCourse doltech): box đang học (metric %Attendance/Practice/
// Assignment với vòng tròn tiến độ) + box sắp diễn ra/đã xong (metric số buổi).
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  IconArrowRight,
  IconAssignment,
  IconAttendanceCheck,
  IconBookCheck,
  IconBookCourse,
  IconBookUpcoming,
  IconExercise,
} from './lms-icons';
import { dolCard, dolTextStyle, flexGap, SECTION_TITLE_STYLE, verticalSpace } from './lms-tokens';

export interface InProgressStatistic {
  title: string;
  percentage: number;
}

export interface CompletedCourseStatistic {
  title: string;
  totalResourceCount: number;
  resourceType: string;
  icon: ReactNode;
}

/** ProgressBarCircular 20px parity — conic-gradient blue100 + lỗ trắng giữa. */
function ProgressCircular({ percentage }: { percentage?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: 20,
        height: 20,
        borderRadius: '50%',
        background: `conic-gradient(${colorsV2.blue100} ${percentage ?? 0}%, ${colorsV2.gray20} 0)`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <span style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: colorsV2.white100 }} />
    </span>
  );
}

/** ItemSmallMetricCourse parity — pill metric viền gray20. */
function MetricPill({
  percentage,
  title,
  icon,
  totalResourceCount,
  resourceType,
}: {
  percentage?: number;
  title?: string;
  icon?: ReactNode;
  totalResourceCount?: number;
  resourceType?: string;
}) {
  const hasIcon = icon !== undefined;
  return (
    <div
      className="metric-pill flex items-center"
      style={{
        padding: '8px 10px',
        borderRadius: 12,
        border: `1px solid ${colorsV2.gray20}`,
        ...flexGap(8),
      }}
    >
      {hasIcon ? (
        <span style={{ color: colorsV2.gray140, display: 'flex', fontSize: 16 }}>{icon}</span>
      ) : (
        <ProgressCircular percentage={percentage} />
      )}
      <span className="flex" style={{ ...flexGap(4) }}>
        <span style={dolTextStyle('medium/14-20', 'gray180')}>{title}</span>
        {hasIcon ? (
          <>
            <span style={dolTextStyle('bold/14-20', 'green100')}>{totalResourceCount}</span>
            <span style={dolTextStyle('medium/14-20', 'gray180')}>{resourceType}</span>
          </>
        ) : (
          <span style={dolTextStyle('bold/14-20', 'gray180')}>{percentage}%</span>
        )}
      </span>
    </div>
  );
}

/** TextLink parity — link xanh medium + arrow, trỏ courses kèm query status. */
function CoursesLink({ text, status }: { text: string; status: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="flex cursor-pointer items-center border-none bg-transparent p-0"
      style={{ ...flexGap(4), color: colorsV2.blue100 }}
      onClick={() => navigate(`/my-classes/courses?status=${status}`)}
    >
      <span style={dolTextStyle('medium/14-20', 'blue100')}>{text}</span>
      <IconArrowRight size={16} />
    </button>
  );
}

/** Box icon vuông 48px (IconWrapper pattern doltech — bg + glyph 20px). */
function IconBox({ bg, color, children }: { bg: keyof typeof colorsV2; color: keyof typeof colorsV2; children: ReactNode }) {
  return (
    <div
      className="flex items-center justify-center"
      style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: colorsV2[bg], flexShrink: 0 }}
    >
      <span style={{ color: colorsV2[color], display: 'flex', fontSize: 20 }}>{children}</span>
    </div>
  );
}

export interface SectionStudyProgressProps {
  inProgressCourseCount?: number;
  inProgressStatistics: InProgressStatistic[];
  completedCourseCount?: number;
  upcomingCourseCount?: number;
  completedCourseStatistics: CompletedCourseStatistic[];
}

export function SectionStudyProgress({
  inProgressCourseCount,
  inProgressStatistics,
  completedCourseCount,
  upcomingCourseCount,
  completedCourseStatistics,
}: SectionStudyProgressProps) {
  return (
    <section
      className="section-your-study-progress"
      style={{ ...verticalSpace(20) }}
      aria-label="Xem nhanh quá trình học của bạn"
    >
      <p style={SECTION_TITLE_STYLE}>Xem nhanh quá trình học của bạn</p>
      <div style={{ ...verticalSpace(16) }}>
        {(inProgressCourseCount ?? 0) > 0 && (
          <div className="box-inprogress" style={{ ...dolCard(), ...verticalSpace(16) }}>
            <div className="grid" style={{ gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: 16 }}>
              <IconBox bg="blue10" color="blue100">
                <IconBookCourse />
              </IconBox>
              <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 4, alignItems: 'start' }}>
                <div>
                  <p style={{ ...dolTextStyle('semi-bold/16-24', 'gray180'), marginBottom: 2 }}>
                    Bạn đang theo học {inProgressCourseCount} khóa học
                  </p>
                  <p style={dolTextStyle('regular/14-20', 'gray120')}>
                    Phát triển kỹ năng của bạn qua khóa học IELTS
                  </p>
                </div>
                <CoursesLink text="In-progress courses" status="in-progress-courses" />
              </div>
            </div>
            <div className="flex flex-wrap" style={{ ...flexGap(12) }}>
              {inProgressStatistics.map((item) => (
                <MetricPill key={item.title} percentage={item.percentage} title={item.title} />
              ))}
            </div>
          </div>
        )}

        {((upcomingCourseCount ?? 0) > 0 || (completedCourseCount ?? 0) > 0) && (
          <div
            className="box-upcoming-completed"
            style={{ ...dolCard(), ...verticalSpace(20) }}
          >
            {(upcomingCourseCount ?? 0) > 0 && (
              <div className="grid" style={{ gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: 16 }}>
                <IconBox bg="gray10" color="gray140">
                  <IconBookUpcoming />
                </IconBox>
                <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 4, alignItems: 'start' }}>
                  <div>
                    <p style={{ ...dolTextStyle('semi-bold/16-24', 'gray180'), marginBottom: 2 }}>
                      Bạn có {upcomingCourseCount} khóa học sắp diễn ra
                    </p>
                    <p style={dolTextStyle('regular/14-20', 'gray120')}>
                      Chuẩn bị sẵn sàng cho khóa học IELTS sắp tới
                    </p>
                  </div>
                  <CoursesLink text="Upcoming courses" status="upcoming-courses" />
                </div>
              </div>
            )}
            {(completedCourseCount ?? 0) > 0 && (
              <div style={{ ...verticalSpace(16) }}>
                <div className="grid" style={{ gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: 16 }}>
                  <IconBox bg="green10" color="green100">
                    <IconBookCheck />
                  </IconBox>
                  <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 4, alignItems: 'start' }}>
                    <div>
                      <p style={{ ...dolTextStyle('semi-bold/16-24', 'gray180'), marginBottom: 2 }}>
                        Bạn đã học xong {completedCourseCount} khóa học
                      </p>
                      <p style={dolTextStyle('regular/14-20', 'gray120')}>
                        Xem lại khóa học IELTS của bạn tại DOL
                      </p>
                    </div>
                    <CoursesLink text="Completed courses" status="completed-courses" />
                  </div>
                </div>
                <div className="flex flex-wrap" style={{ ...flexGap(12) }}>
                  {completedCourseStatistics.map((item) => (
                    <MetricPill
                      key={item.title}
                      title={item.title}
                      icon={item.icon}
                      totalResourceCount={item.totalResourceCount}
                      resourceType={item.resourceType}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** Bộ icon metric "Đi học/Luyện tập/Hoàn thành" dùng cho completed stats
 * (HomePageMainContent doltech truyền icon cứng — wakii export để 1 chỗ). */
export const COMPLETED_COURSE_STATISTIC_ICONS = {
  attendance: <IconAttendanceCheck />,
  practice: <IconExercise />,
  assignment: <IconAssignment />,
} as const;
