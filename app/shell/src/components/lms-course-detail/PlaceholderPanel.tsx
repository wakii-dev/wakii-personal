// PlaceholderPanel — placeholder cho các tab menu chưa port, LIỆT KÊ doltech
// spec path + nội dung thật doltech hiển thị ở đó (từ libs/domains/lms-student
// src/lib/course-detail/* + apps/lms-student/pages/my-classes/[courseId]/*).
// Mỗi khi panel thật được port → thay PlaceholderPanel bằng component tương ứng.
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { MENU_KEY, MENU_LABELS, type CourseDetailMenuKey } from './CourseDetailSider';
import { dolTextStyle, verticalSpace } from '../lms/lms-tokens';

export interface MenuPlaceholderSpec {
  /** Label tiêu đề panel. */
  title: string;
  /** Spec path doltech (source of truth khi port). */
  specPath: string;
  /** Nội dung doltech hiển thị ở panel này. */
  features: string[];
}

/** Đặc tả 24 MENU_KEY — mô tả nội dung doltech tương ứng (spec paths). */
export const MENU_PLACEHOLDER_SPECS: Record<CourseDetailMenuKey, MenuPlaceholderSpec> = {
  [MENU_KEY.OVERVIEW]: {
    title: MENU_LABELS.OVERVIEW,
    specPath: 'features/offline-course/student syllabus StudentMyClassOverviewMainContent',
    features: [
      'SyllabusHeader: tên khóa + trạng thái + Your classmates / Course duration / Teachers',
      'OverviewStreakCard: streak học tập',
      'SyllabusWeekOverview: thống kê attendance / buổi học / practice / assignment',
      'SectionStudentProgressOverview: buổi tiếp theo + buổi gần nhất',
    ],
  },
  [MENU_KEY.ASSIGNMENT]: {
    title: MENU_LABELS.ASSIGNMENT,
    specPath: 'course-detail/assignment + pages/my-classes/[courseId]/assignment',
    features: [
      'Danh sách bài tập Writing/Speaking theo tuần (CardCourseContentAssignment / Trial)',
      'Trạng thái từng bài (chưa làm / đang làm / chấm / đã chấm) + CardCourseActionAssignment',
      'Floating action "Làm bài" / "Tiếp tục" (ButtonAssignmentFloatingAction)',
    ],
  },
  [MENU_KEY.TOEIC_ASSIGNMENT]: {
    title: MENU_LABELS.TOEIC_ASSIGNMENT,
    specPath: 'course-detail/toeic-test + pages/my-classes/[courseId]/toeic-assignment',
    features: [
      'Danh sách TOEIC assignments (CardCourseContentToeicTest / CardCourseActionToeicTest)',
      'Modal hành động làm bài / xem kết quả (CardCourseModalActionToeicTest)',
    ],
  },
  [MENU_KEY.EXERCISE]: {
    title: MENU_LABELS.EXERCISE,
    specPath: 'course-detail/exercise + pages/my-classes/[courseId]/exercise',
    features: [
      'Danh sách exercise theo tuần (CardCourseContentExercise / Action)',
      'Progress từng exercise + làm bài ngay từ listing',
    ],
  },
  [MENU_KEY.ATTENDANCE]: {
    title: MENU_LABELS.ATTENDANCE,
    specPath: 'pages/my-classes/[courseId]/attendance + standard-attendance-summary',
    features: [
      'Bảng điểm danh từng buổi (P/A) + tổng kết chuyên cần',
      'Summary nội dung mỗi buổi học (standard-attendance-summary)',
    ],
  },
  [MENU_KEY.COURSE_INFO]: {
    title: MENU_LABELS.COURSE_INFO,
    specPath: 'pages/my-classes/[courseId]/course-info',
    features: [
      'Thông tin khóa: lịch học, phòng, giáo trình, giáo viên',
      'Link nhóm Facebook / Zalo lớp (facebookGroupLink / zaloInvitationLink)',
    ],
  },
  [MENU_KEY.FEEDBACK]: {
    title: MENU_LABELS.FEEDBACK,
    specPath: 'pages/my-classes/[courseId]/feedback',
    features: [
      'Form feedback cuối khóa (survey theo program/skill)',
      'Trạng thái đã / chưa gửi feedback',
    ],
  },
  [MENU_KEY.HOMEWORK]: {
    title: MENU_LABELS.HOMEWORK,
    specPath: 'pages/my-classes/[courseId]/syllabus/[weekKey]',
    features: [
      'Syllabus 1 tuần: tài liệu + bài tập của từng buổi (weekKey)',
      'Trạng thái tuần NOT_OPEN / IN_PROGRESS / DONE / SUBMITTED',
    ],
  },
  [MENU_KEY.FINAL_TEST]: {
    title: MENU_LABELS.FINAL_TEST,
    specPath: 'pages/my-classes/[courseId]/final-test',
    features: [
      'Trạng thái + làm Final Test đầu/cuối khóa (getStudentFinalNeedToComplete)',
      'Kết quả final test theo skill (lớp ROLLING)',
    ],
  },
  [MENU_KEY.SAMPLE]: {
    title: MENU_LABELS.SAMPLE,
    specPath: 'course-detail/sample + pages/my-classes/[courseId]/sample',
    features: [
      'Bài mẫu Writing/Speaking (Sample W/S) theo task/part',
      'Filter skill + trạng thái đọc (Chưa đọc / Đang đọc / Đã đọc)',
    ],
  },
  [MENU_KEY.DICTATION]: {
    title: MENU_LABELS.DICTATION,
    specPath: 'course-detail/dictation + pages/my-classes/[courseId]/dictation',
    features: [
      'Danh sách bài chép chính tả theo tuần (CardCourseContentDictation)',
      'Trạng thái + làm bài từng dictation',
    ],
  },
  [MENU_KEY.ONLINE_TEST]: {
    title: MENU_LABELS.ONLINE_TEST,
    specPath: 'course-detail/online-test + pages/my-classes/[courseId]/online-test',
    features: [
      'Danh sách online test (filter skill: Reading/Listening, type: Full/Practice)',
      'Trạng thái NOT_STARTED / IN_PROGRESS / COMPLETED + giải thích khi mở',
    ],
  },
  [MENU_KEY.SAT_ONLINE_TEST]: {
    title: MENU_LABELS.SAT_ONLINE_TEST,
    specPath: 'course-detail/sat-test + pages/my-classes/[courseId]/sat-test',
    features: [
      'SAT Full Test 2 skills / 1 skill, Module Practice, Mini Practice',
      'Vào thi / xem kết quả từng SAT test',
    ],
  },
  [MENU_KEY.SAT_STATISTIC_TESTS]: {
    title: MENU_LABELS.SAT_STATISTIC_TESTS,
    specPath: 'pages/my-classes/[courseId]/sat-statistic-tests',
    features: ['Thống kê điểm các SAT test đã làm (biểu đồ theo module/skill)'],
  },
  [MENU_KEY.TOEIC_ONLINE_TEST]: {
    title: MENU_LABELS.TOEIC_ONLINE_TEST,
    specPath: 'course-detail/toeic-test + pages/my-classes/[courseId]/toeic-test',
    features: [
      'TOEIC Full Test 2 skills / 1 skill, Practice test, Practice mini test',
      'Vào thi / xem kết quả + transcript từng TOEIC test',
    ],
  },
  [MENU_KEY.VOCAB]: {
    title: MENU_LABELS.VOCAB,
    specPath: 'course-detail/vocab/learning-vocab + pages/my-classes/[courseId]/vocab',
    features: [
      'learning-vocab 7 modes: Flashcard, Learn, Matching, Pronunciation, Review, Test, Write-sentence',
      'Vocab set theo tuần (StudentInWeekVocabSets) + tiến độ từng set',
      'Kết quả từng mode (VocabTestResult, LearnResult, MatchingResult…)',
    ],
  },
  [MENU_KEY.AI_MOCK_TEST]: {
    title: MENU_LABELS.AI_MOCK_TEST,
    specPath: 'course-detail/ai-mock-test + pages/my-classes/[courseId]/ai-mock-test',
    features: [
      'Mock test AI chấm điểm (CardCourseAiMockTest / Trial / Empty)',
      'Floating action: Làm bài / Tiếp tục / Review / Review marking / Báo lỗi chấm / Redo',
      'ContentProgressBoxMockTest: tiến độ + điểm từng attempt',
    ],
  },
  [MENU_KEY.ROADMAP]: {
    title: MENU_LABELS.ROADMAP,
    specPath: 'course-detail/roadmap + pages/my-classes/[courseId]/roadmap',
    features: [
      'Lộ trình cá nhân hóa theo tuần (CardCourseRoadmap + RoadmapStudentTheme)',
      'Floating action Start / Continue / Review; roadmap extra (học thêm)',
      'Thống kê roadmap (StudentRoadmapStatistic) + listing theo tuần',
    ],
  },
  [MENU_KEY.MEMORIES]: {
    title: MENU_LABELS.MEMORIES,
    specPath: 'course-detail/memories + pages/my-classes/[courseId]/memories',
    features: ['Kỷ yếu lớp: gallery ảnh + khoảnh khắc trong khóa học'],
  },
  [MENU_KEY.CERTIFICATION]: {
    title: MENU_LABELS.CERTIFICATION,
    specPath: 'course-detail/certification + pages/my-classes/[courseId]/certification',
    features: ['Chứng nhận hoàn thành khóa + điểm cuối khóa (tải chứng chỉ)'],
  },
  [MENU_KEY.MATERIAL]: {
    title: MENU_LABELS.MATERIAL,
    specPath: 'course-detail/material + pages/my-classes/[courseId]/material',
    features: ['Materials - Video, Blog, PDF theo tuần (CardCourseContentMaterial)'],
  },
  [MENU_KEY.MENTAL_MODEL]: {
    title: MENU_LABELS.MENTAL_MODEL,
    specPath: 'course-detail/mental-model + pages/my-classes/[courseId]/mental-model',
    features: [
      'Luyện mental model từng topic (MentalModelCardCourse + PracticeAttemptCard)',
      'Leaderboard khối có sẵn (LeaderboardAvailable) + redo từng attempt',
    ],
  },
  [MENU_KEY.VIRTUAL_EXAM]: {
    title: MENU_LABELS.VIRTUAL_EXAM,
    specPath: 'pages/my-classes/[courseId]/virtual-exam (UI dùng kho ai-mock-test)',
    features: ['Phòng thi ảo: mô phỏng đề thi chuẩn theo lịch phòng thi'],
  },
  [MENU_KEY.EXTRA_CLASS]: {
    title: MENU_LABELS.EXTRA_CLASS,
    specPath: 'course-detail/extra-class + pages/my-classes/[courseId]/extra-class',
    features: ['Lớp học thêm (MyExtraClassMainContent): danh sách + đăng ký buổi extra'],
  },
};

export interface PlaceholderPanelProps {
  menuKey: CourseDetailMenuKey;
  /** Với HOMEWORK — tuần đang chọn (hiển thị tên tuần). */
  weekName?: string;
}

export function PlaceholderPanel({ menuKey, weekName }: PlaceholderPanelProps) {
  const spec = MENU_PLACEHOLDER_SPECS[menuKey];
  return (
    <div
      className="placeholder-panel"
      data-testid={`placeholder-panel-${menuKey}`}
      style={{
        ...verticalSpace(16),
        padding: 24,
        borderRadius: 16,
        backgroundColor: colorsV2.white100,
      }}
    >
      <div className="flex flex-wrap items-center" style={{ gap: 12 }}>
        <h2 style={{ ...dolTextStyle('semi-bold/20-28', 'black100'), margin: 0 }}>{spec.title}</h2>
        <span
          style={{
            ...dolTextStyle('medium/12-20', 'gray120'),
            padding: '2px 10px',
            borderRadius: 12,
            backgroundColor: colorsV2.gray10,
          }}
        >
          Chưa port
        </span>
      </div>
      {weekName && (
        <p style={{ ...dolTextStyle('medium/14-20', 'gray180'), margin: 0 }} data-testid="placeholder-week-name">
          Tuần đang chọn: {weekName}
        </p>
      )}
      <p style={{ ...dolTextStyle('regular/14-20', 'gray120'), margin: 0 }}>
        Doltech hiển thị ở đây (
        <code style={{ fontSize: 13, color: colorsV2.gray180 }}>{spec.specPath}</code>):
      </p>
      <ul style={{ ...verticalSpace(8), margin: 0, paddingLeft: 20 }}>
        {spec.features.map((feature) => (
          <li key={feature} style={{ ...dolTextStyle('regular/14-20', 'gray120'), listStyle: 'disc' }}>
            {feature}
          </li>
        ))}
      </ul>
    </div>
  );
}
