// CourseDetailSider — sidebar trái trang chi tiết khóa học (port
// SidebarStudentCourseDetail + SidebarStudentCourseDetailItem +
// SidebarMenuItemStudentViewCourse[Expandable|Grouping] và menu builder
// useStudentCourseDetailMenu của doltech).
//
// Menu 1:1 nhãn + điều kiện doltech — 24 MENU_KEY; mỗi item hiện điều kiện theo
// `courseInfo.syllabusResourceTypes` (SyllabusResourceType doltech) + program
// (IELTS/S/W → Extra class, SAT → Thống kê SAT Tests, TOEIC-WS → ẩn Final Test).
// Route path theo lmsStudentCourseDetailRoutingUrls doltech (/my-classes/:courseId/...).
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { LmsCourseDetail, LmsSyllabusResourceType, LmsSyllabusWeek } from '../../api/lms';
import {
  IconAttendanceCheck,
  IconAssignment,
  IconCertificate,
  IconExercise,
  IconFeedbackCheck,
  IconMemoryCapsule,
} from '../lms/lms-icons';
import { dolTextStyle } from '../lms/lms-tokens';
import {
  IconAiEffect,
  IconAiMockTest,
  IconChevronUp,
  IconCourseInfo,
  IconDictation,
  IconFinalTest,
  IconMaterialNews,
  IconMentalModel,
  IconOnlineTestLine,
  IconOverviewGlobe,
  IconRoadmap,
  IconSampleStar,
  IconStatisticChart,
  IconSyllabusBook,
  IconVocabulary,
  StatusIconDone,
  StatusIconInProgress,
  StatusIconNotStartedYet,
} from './course-detail-icons';

// ─── MENU_KEY — 24 keys (parity useStudentCourseDetailMenu doltech) ───────────

export const MENU_KEY = {
  OVERVIEW: 'OVERVIEW',
  ASSIGNMENT: 'ASSIGNMENT',
  TOEIC_ASSIGNMENT: 'TOEIC_ASSIGNMENT',
  EXERCISE: 'EXERCISE',
  ATTENDANCE: 'ATTENDANCE',
  COURSE_INFO: 'COURSE_INFO',
  FEEDBACK: 'FEEDBACK',
  HOMEWORK: 'HOMEWORK',
  FINAL_TEST: 'FINAL_TEST',
  SAMPLE: 'SAMPLE',
  DICTATION: 'DICTATION',
  ONLINE_TEST: 'ONLINE_TEST',
  SAT_ONLINE_TEST: 'SAT_ONLINE_TEST',
  SAT_STATISTIC_TESTS: 'SAT_STATISTIC_TESTS',
  TOEIC_ONLINE_TEST: 'TOEIC_ONLINE_TEST',
  VOCAB: 'VOCAB',
  AI_MOCK_TEST: 'AI_MOCK_TEST',
  ROADMAP: 'ROADMAP',
  MEMORIES: 'MEMORIES',
  CERTIFICATION: 'CERTIFICATION',
  MATERIAL: 'MATERIAL',
  MENTAL_MODEL: 'MENTAL_MODEL',
  VIRTUAL_EXAM: 'VIRTUAL_EXAM',
  EXTRA_CLASS: 'EXTRA_CLASS',
} as const;

export type CourseDetailMenuKey = (typeof MENU_KEY)[keyof typeof MENU_KEY];

/** Nhãn menu 1:1 doltech (test neo đây). */
export const MENU_LABELS: Record<CourseDetailMenuKey, string> = {
  [MENU_KEY.OVERVIEW]: 'Overview',
  [MENU_KEY.ASSIGNMENT]: 'Assignments',
  [MENU_KEY.TOEIC_ASSIGNMENT]: 'Assignments',
  [MENU_KEY.EXERCISE]: 'Exercises',
  [MENU_KEY.ATTENDANCE]: 'Attendance & summary',
  [MENU_KEY.COURSE_INFO]: 'Course info',
  [MENU_KEY.FEEDBACK]: 'Feedback khóa học',
  [MENU_KEY.HOMEWORK]: 'Syllabus',
  [MENU_KEY.FINAL_TEST]: 'Final Test',
  [MENU_KEY.SAMPLE]: 'Sample W/S',
  [MENU_KEY.DICTATION]: 'Dictation',
  [MENU_KEY.ONLINE_TEST]: 'Online tests',
  [MENU_KEY.SAT_ONLINE_TEST]: 'Online test',
  [MENU_KEY.SAT_STATISTIC_TESTS]: 'Thống kê SAT Tests',
  [MENU_KEY.TOEIC_ONLINE_TEST]: 'Online test',
  [MENU_KEY.VOCAB]: 'Vocabulary',
  [MENU_KEY.AI_MOCK_TEST]: 'AI mock test',
  [MENU_KEY.ROADMAP]: 'Roadmap cá nhân hóa',
  [MENU_KEY.MEMORIES]: 'Kỷ yếu',
  [MENU_KEY.CERTIFICATION]: 'Certification',
  [MENU_KEY.MATERIAL]: 'Materials - Video, Blog, PDF',
  [MENU_KEY.MENTAL_MODEL]: 'Mental model',
  [MENU_KEY.VIRTUAL_EXAM]: 'Phòng thi ảo',
  [MENU_KEY.EXTRA_CLASS]: 'Extra class',
};

// ─── Menu model (port MenuItemModel / WrapperMenuItemModel doltech) ───────────

export interface CourseDetailMenuItem {
  key: CourseDetailMenuKey;
  label: string;
  subText?: string;
  icon?: ReactNode;
  tag?: ReactNode;
  /** 'group' = expandable (Syllabus — nhóm tuần). */
  type?: 'group';
  groups?: CourseDetailMenuItem[];
  /** Route path doltech (/my-classes/:courseId/...). */
  path: string;
  /** Với item tuần syllabus — key tuần đang chọn. */
  weekKey?: string;
}

export interface CourseDetailMenuGroup {
  /** CoursePartEnum doltech: NONE (không tiêu đề) / EXERCISES / STATS. */
  id: 'NONE' | 'EXERCISES' | 'STATS';
  title?: string;
  items: CourseDetailMenuItem[];
}

/** Item đang chọn — activeKey doltech là mảng [MENU_KEY.HOMEWORK, weekKey]. */
export interface CourseDetailMenuSelection {
  menuKey: CourseDetailMenuKey;
  weekKey?: string;
}

/** AITag parity — chip "AI" (TagLabel blue + IconSystemV2SpecificAiEffect). */
function AiTag() {
  return (
    <span
      className="flex items-center"
      style={{
        ...dolTextStyle('medium/12-20', 'blue100'),
        gap: 2,
        padding: '1px 8px',
        borderRadius: 10,
        backgroundColor: colorsV2.blue10,
      }}
    >
      AI <IconAiEffect size={12} />
    </span>
  );
}

const WEEK_STATUS_ICON: Record<string, (p: { size?: number }) => ReactNode> = {
  NOT_OPEN: StatusIconNotStartedYet,
  DONE: StatusIconDone,
  SUBMITTED: StatusIconDone,
  IN_PROGRESS: StatusIconInProgress,
};

/** getSyllabusHomeworkItem parity — icon theo status + tên tuần. */
function WeekStatusIcon({ status }: { status?: LmsSyllabusWeek['status'] }) {
  const Icon = status ? WEEK_STATUS_ICON[status] : undefined;
  if (!Icon) return null;
  return (
    <span
      className="icon-wrapper"
      style={{
        display: 'flex',
        lineHeight: 0,
        color:
          status === 'IN_PROGRESS'
            ? colorsV2.blue100
            : status === 'NOT_OPEN'
              ? colorsV2.gray60
              : colorsV2.green100,
      }}
    >
      <Icon size={20} />
    </span>
  );
}

// ─── Builder — port useStudentCourseDetailMenu (điều kiện theo resource types) ─

const hasResource = (types: LmsSyllabusResourceType[], ...needed: LmsSyllabusResourceType[]) =>
  needed.some((t) => types.includes(t));

export function buildCourseDetailMenu(
  detail: LmsCourseDetail,
  active: CourseDetailMenuSelection,
): CourseDetailMenuGroup[] {
  const { courseInfo } = detail;
  const program = courseInfo.opDataCourseInfo.program;
  const skill = courseInfo.opDataSubClassId.skill;
  const types = courseInfo.syllabusResourceTypes;
  const base = `/my-classes/${detail.courseId}`;

  // doltech: IELTS + S/W là nhóm IELTS (hiện Extra class); TOEIC WS ẩn Final Test
  const isIELTS = ['IELTS', 'S/W'].includes(program);
  const isSAT = program === 'SAT';
  const isToeicWS = program === 'TOEIC' && skill === 'WS';

  // finalSyllabus doltech: ưu tiên syllabus.weeks, fallback syllabusWeekMenus
  const weeks = detail.syllabus?.weeks?.length
    ? detail.syllabus.weeks
    : (courseInfo.syllabusWeekMenus ?? []);

  const isKey = (key: CourseDetailMenuKey) => active.menuKey === key;
  const item = (
    key: CourseDetailMenuKey,
    path: string,
    extra?: Partial<CourseDetailMenuItem>,
  ): CourseDetailMenuItem => ({
    key,
    label: MENU_LABELS[key],
    path: `${base}${path}`,
    ...extra,
  });

  return [
    {
      id: 'NONE',
      items: [
        item(MENU_KEY.OVERVIEW, '/overview', {
          icon: <IconOverviewGlobe />,
        }),
        {
          ...item(MENU_KEY.HOMEWORK, '/syllabus', { icon: <IconSyllabusBook />, type: 'group' }),
          path: `${base}/syllabus/${active.weekKey ?? weeks[0]?.key ?? ''}`,
          groups: weeks.map((week) => ({
            key: MENU_KEY.HOMEWORK,
            label: week.name,
            weekKey: week.key,
            path: `${base}/syllabus/${week.key}`,
            icon: <WeekStatusIcon status={week.status} />,
          })),
        },
        item(MENU_KEY.ATTENDANCE, '/attendance', {
          icon: <IconAttendanceCheck />,
          subText: 'Kèm summary mỗi buổi học',
        }),
      ],
    },
    {
      id: 'EXERCISES',
      title: 'BÀI TẬP TRONG KHOÁ',
      items: [
        types.includes('ASSIGNMENT') &&
          item(MENU_KEY.ASSIGNMENT, '/assignment', { icon: <IconAssignment /> }),
        types.includes('TOEIC_ASSIGNMENT') &&
          item(MENU_KEY.TOEIC_ASSIGNMENT, '/toeic-assignment', { icon: <IconAssignment /> }),
        hasResource(
          types,
          'SAT_TEST',
          'SAT_MODULE_TEST',
          'SAT_MODULE_TEST_MINI',
          'SAT_FULL_TEST',
          'SAT_SECTION_TEST',
        ) && item(MENU_KEY.SAT_ONLINE_TEST, '/sat-test', { icon: <IconOnlineTestLine /> }),
        hasResource(
          types,
          'TOEIC_TEST',
          'TOEIC_ASSIGNMENT',
          'TOEIC_PRACTICE_TEST_MINI',
          'TOEIC_FULL_TEST',
          'TOEIC_SKILL_TEST',
          'TOEIC_PRACTICE_TEST',
        ) && item(MENU_KEY.TOEIC_ONLINE_TEST, '/toeic-test', { icon: <IconOnlineTestLine /> }),
        types.includes('ONLINE_TEST') &&
          item(MENU_KEY.ONLINE_TEST, '/online-test', { icon: <IconOnlineTestLine /> }),
        types.includes('DICTATION') &&
          item(MENU_KEY.DICTATION, '/dictation', { icon: <IconDictation /> }),
        types.includes('VOCAB_SET') && item(MENU_KEY.VOCAB, '/vocab', { icon: <IconVocabulary /> }),
        types.includes('EXERCISE') && item(MENU_KEY.EXERCISE, '/exercise', { icon: <IconExercise /> }),
        types.includes('SAMPLE') && item(MENU_KEY.SAMPLE, '/sample', { icon: <IconSampleStar /> }),
        types.includes('AI_MOCK_TEST') &&
          item(MENU_KEY.AI_MOCK_TEST, '/ai-mock-test', { icon: <IconAiMockTest />, tag: <AiTag /> }),
        types.includes('MENTAL_MODEL') &&
          item(MENU_KEY.MENTAL_MODEL, '/mental-model', { icon: <IconMentalModel /> }),
        types.includes('MATERIAL') &&
          item(MENU_KEY.MATERIAL, '/material', { icon: <IconMaterialNews /> }),
        types.includes('VIRTUAL_EXAM') &&
          item(MENU_KEY.VIRTUAL_EXAM, '/virtual-exam', { icon: <IconAiMockTest /> }),
        item(MENU_KEY.ROADMAP, '/roadmap', { icon: <IconRoadmap /> }),
      ].filter(Boolean) as CourseDetailMenuItem[],
    },
    {
      id: 'STATS',
      title: 'THỐNG KÊ KHOÁ',
      items: [
        !isToeicWS && item(MENU_KEY.FINAL_TEST, '/final-test', { icon: <IconFinalTest /> }),
        isSAT &&
          item(MENU_KEY.SAT_STATISTIC_TESTS, '/sat-statistic-tests', { icon: <IconStatisticChart /> }),
        item(MENU_KEY.MEMORIES, '/memories', { icon: <IconMemoryCapsule /> }),
        item(MENU_KEY.CERTIFICATION, '/certification', { icon: <IconCertificate /> }),
        item(MENU_KEY.FEEDBACK, '/feedback', { icon: <IconFeedbackCheck /> }),
        item(MENU_KEY.COURSE_INFO, '/course-info', { icon: <IconCourseInfo /> }),
        isIELTS && item(MENU_KEY.EXTRA_CLASS, '/extra-class', { icon: <IconCourseInfo /> }),
      ].filter(Boolean) as CourseDetailMenuItem[],
    },
  ];
}

// ─── Item components (port SidebarMenuItemStudentViewCourse*) ─────────────────

/** Một item menu — pill trắng radius 8, padding 12px 14px, hover gray10, active
 * text primary100 (bg primary10 từ 1025px như doltech fromScreen(1025)). */
export function CourseDetailMenuItemView({
  item,
  active,
  onClick,
}: {
  item: CourseDetailMenuItem;
  active?: boolean;
  onClick?: () => void;
}) {
  const variant = active ? 'semi-bold/14-20' : 'regular/14-20';
  return (
    <button
      type="button"
      data-testid={`course-menu-item-${item.weekKey ?? item.key}`}
      aria-current={active ? 'true' : undefined}
      className="course-menu-item flex w-full cursor-pointer items-center justify-between rounded-2 border-none bg-transparent p-[12px_14px] text-left transition-colors hover:bg-[var(--course-menu-hover)] min-[1025px]:bg-[var(--course-menu-active)]"
      style={
        {
          backgroundColor: colorsV2.white100,
          '--course-menu-hover': colorsV2.gray10,
          '--course-menu-active': active ? colorsV2.primary10 : colorsV2.white100,
        } as React.CSSProperties
      }
      onClick={onClick}
    >
      <span className="flex items-center" style={{ gap: 12, minWidth: 0 }}>
        <span
          style={{
            display: 'flex',
            color: active ? colorsV2.primary100 : colorsV2.gray120,
          }}
        >
          {item.icon}
        </span>
        <span style={{ minWidth: 0 }}>
          <span
            className="block truncate"
            style={{ ...dolTextStyle(variant, active ? 'primary100' : 'black100') }}
          >
            {item.label}
          </span>
          {item.subText && (
            <span className="block" style={dolTextStyle('regular/14-20', 'black60')}>
              {item.subText}
            </span>
          )}
        </span>
      </span>
      {item.tag}
    </button>
  );
}

/** Item expandable (Syllabus) — chevron xoay 180°, expanded mặc định = active
 * (SidebarMenuItemStudentViewCourseExpandable parity). */
export function CourseDetailMenuItemExpandable({
  item,
  active,
  activeWeekKey,
  onSelectWeek,
}: {
  item: CourseDetailMenuItem;
  active?: boolean;
  activeWeekKey?: string;
  onSelectWeek?: (weekKey: string) => void;
}) {
  const [expanded, setExpanded] = useState(Boolean(active));
  return (
    <div className="course-menu-item-expandable">
      <button
        type="button"
        data-testid={`course-menu-item-${item.key}`}
        aria-expanded={expanded}
        className="flex w-full cursor-pointer items-center justify-between rounded-2 border-none p-[12px_14px] text-left transition-colors hover:bg-[var(--course-menu-hover)]"
        style={
          {
            backgroundColor: colorsV2.white100,
            '--course-menu-hover': colorsV2.gray10,
          } as React.CSSProperties
        }
        onClick={() => setExpanded((o) => !o)}
      >
        <span className="flex items-center" style={{ gap: 12, minWidth: 0 }}>
          <span style={{ display: 'flex', color: active ? colorsV2.primary100 : colorsV2.gray120 }}>
            {item.icon}
          </span>
          <span className="block truncate" style={dolTextStyle(active ? 'semi-bold/14-20' : 'regular/14-20', active ? 'primary100' : 'black100')}>
            {item.label}
          </span>
        </span>
        <span
          className="icon-expand-collapse"
          style={{
            transition: 'all 0.3s ease',
            fontSize: 24,
            lineHeight: 0,
            display: 'flex',
            transform: expanded ? 'rotate(0deg)' : 'rotate(180deg)',
            color: colorsV2.gray100,
          }}
        >
          <IconChevronUp size={18} />
        </span>
      </button>
      {expanded && (
        <div className="group-list" style={{ padding: '0 8px', display: 'grid', rowGap: 4 }}>
          {(item.groups ?? []).map((week) => (
            <CourseDetailMenuItemView
              key={week.weekKey}
              item={week}
              active={active && activeWeekKey === week.weekKey}
              onClick={() => onSelectWeek?.(week.weekKey as string)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Sider — SidebarStudentCourseDetail parity ─────────────────────────────────

export interface CourseDetailSiderProps {
  /** Dữ liệu khóa học — drives conditional menu. */
  courseDetail: LmsCourseDetail;
  /** Menu key đang active. */
  activeMenuKey: CourseDetailMenuKey;
  /** Tuần syllabus đang active (khi activeMenuKey = HOMEWORK). */
  activeWeekKey?: string;
  /** Bắt sự kiện chọn (mặc định: navigate path doltech). */
  onSelect?: (selection: CourseDetailMenuSelection) => void;
}

/** Sidebar menu khóa học — nhóm NONE / EXERCISES ("BÀI TẬP TRONG KHOÁ") / STATS
 * ("THỐNG KÊ KHOÁ") — SidebarMenuItemStudentGrouping parity. */
export function CourseDetailSider({
  courseDetail,
  activeMenuKey,
  activeWeekKey,
  onSelect,
}: CourseDetailSiderProps) {
  const navigate = useNavigate();
  const groups = buildCourseDetailMenu(courseDetail, {
    menuKey: activeMenuKey,
    weekKey: activeWeekKey,
  });

  const select = (item: CourseDetailMenuItem, weekKey?: string) => {
    if (onSelect) {
      onSelect({ menuKey: item.key, weekKey });
    } else {
      navigate(item.path);
    }
  };

  return (
    <nav className="sidebar-student-course-detail" aria-label="Menu khóa học" style={{ display: 'grid', rowGap: 4 }}>
      {groups.map((group) => (
        <div key={group.id} data-testid={`course-menu-group-${group.id}`} style={{ display: 'grid', rowGap: 4 }}>
          {group.title && (
            <p
              data-testid={`course-menu-group-title-${group.id}`}
              style={{ ...dolTextStyle('semi-bold/12-20', 'gray100'), padding: '16px 12px 4px', margin: 0 }}
            >
              {group.title}
            </p>
          )}
          {group.items.map((item) =>
            item.type === 'group' ? (
              <CourseDetailMenuItemExpandable
                key={item.key}
                item={item}
                active={activeMenuKey === item.key}
                activeWeekKey={activeWeekKey}
                onSelectWeek={(weekKey) => select(item, weekKey)}
              />
            ) : (
              <CourseDetailMenuItemView
                key={item.key}
                item={item}
                active={activeMenuKey === item.key}
                onClick={() => select(item)}
              />
            ),
          )}
        </div>
      ))}
    </nav>
  );
}
