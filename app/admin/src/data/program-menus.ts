// Program Director menu tree — port 1:1 doltech
// libs/modules/src/lib/app-menus/by-role/programDirectorMenu.tsx (useProgramDirectorMenu):
// id/title/path GIỮ NGUYÊN (lms-course-management.routing.url). Menu doltech 2 cấp
// (top-level item + subMenu) → map type 'group' + leaf 'link' cho TeacherSider.
// Icon SystemV2 → TeacherMenuIcon gần đúng (deviation như center-menus.ts).
import type { TeacherMenuItem } from '../sections/teacher/fixture.js';

export function retrieveProgramMenuItems(
  key: string | undefined,
  items: TeacherMenuItem[],
): TeacherMenuItem | undefined {
  for (let i = 0; i < items.length; i++) {
    if (items[i].id === key) {
      return items[i];
    }
    if (items[i].subs) {
      const item = retrieveProgramMenuItems(key, items[i].subs as TeacherMenuItem[]);
      if (item) {
        return item;
      }
    }
  }
  return undefined;
}

export const PROGRAM_MENUS: TeacherMenuItem[] = [
  {
    id: 'PD_SYLLABUS_MANA',
    title: 'Syllabus mgmt.',
    description: 'Syllabus mgmt.',
    type: 'group',
    icon: 'course',
    subs: [
      {
        id: 'PD_SYLLABUS_MANA_ALL',
        title: 'Syllabus',
        description: 'Syllabus',
        path: '/program-director/syllabus',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'PD_TEACHER_MANAGEMENT',
    title: 'Quản lý GV',
    description: 'Quản lý GV',
    type: 'group',
    icon: 'attendance',
    subs: [
      {
        id: 'PD_ATTENDANCE_GV',
        title: 'Attendance',
        description: 'Attendance',
        path: '/program-director/teacher-management/attendance-gv',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'PD_FEEDBACK_GV',
        title: 'Feedback',
        description: 'Feedback',
        path: '/program-director/teacher-management/feedback',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'PD_NOTE_GV',
        title: 'GV Note',
        description: 'GV Note',
        path: '/program-director/teacher-management/note',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'PD_ASSIGNMENT_MANAGEMENT',
    title: 'Assignment',
    description: 'Assignment',
    type: 'group',
    icon: 'assignment',
    subs: [
      {
        id: 'ALL_ASSIGNMENT',
        title: 'Tất cả bài assignment',
        description: 'Tổng quan quản lý course',
        path: '/program-director/assignment-management/all',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'TA_MANAGEMENT',
        title: 'Quản lý TA',
        description: 'Tổng quan quản lý course',
        path: '/program-director/assignment-management/manage-ta',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'TEACHER_MANAGEMENT',
        title: 'Quản lý Teacher',
        description: 'Tổng quan quản lý course',
        path: '/program-director/assignment-management/manage-teacher',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'PD_FINAL_MANAGEMENT',
    title: 'Final test IELTS',
    description: 'Final test IELTS',
    type: 'group',
    icon: 'final-test',
    subs: [
      {
        id: 'ALL_FINAL_TEST',
        title: 'Tất cả bài test',
        description: 'Tổng quan quản lý course',
        path: '/program-director/final-test/all',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'TA_FINAL_TEST_MANAGEMENT',
        title: 'Quản lý teacher',
        description: 'Tổng quan quản lý course',
        path: '/program-director/final-test/teacher-statistic',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'TEACHER_FINAL_TEST_MANAGEMENT',
        title: 'Quản lý TA',
        description: 'Tổng quan quản lý course',
        path: '/program-director/final-test/ta-statistic',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'PD_COURSE_MANAGEMENT',
    title: 'Course mgmt.',
    description: 'Course mgmt.',
    type: 'group',
    icon: 'course',
    subs: [
      {
        id: 'ALL_COURSES',
        title: 'All course (normal +lẻ)',
        description: 'All course (normal +lẻ)',
        path: '/program-director/course-mgmt/all',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'IN_PROGRESS_COURSES',
        title: 'In-progress',
        description: 'In-progress',
        path: '/program-director/course-mgmt/in-progress',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'UPCOMING_COURSES',
        title: 'Up-coming',
        description: 'Up-coming',
        path: '/program-director/course-mgmt/upcoming',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'COMPLETED_COURSES',
        title: 'Completed',
        description: 'Completed',
        path: '/program-director/course-mgmt/completed',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'PD_LOG_WORK',
    title: 'Log work',
    description: 'Quản lý hoạt động khác của GV',
    path: '/program-director/log-work',
    type: 'link',
    icon: 'log-work',
  },
  {
    id: 'PD_TEACHER_PROGRESS_MANAGEMENT',
    title: 'Quản lý tiến độ GV',
    description: 'Quản lý tiến độ GV',
    path: '/program-director/teacher-progress-management',
    type: 'link',
    icon: 'statistics',
  },
  {
    id: 'PD_TEACHER_PENALTY',
    title: 'Tiền phạt giáo viên',
    description: 'Tiền phạt giáo viên',
    path: '/program-director/teacher-penalty',
    type: 'link',
    icon: 'penalty',
  },
  {
    id: 'PD_COURSE_REWARD',
    title: 'Thưởng khóa học',
    description: 'Thưởng khóa học',
    type: 'group',
    icon: 'reward',
    subs: [
      {
        id: 'PD_COURSE_REVIEW',
        title: 'Đánh giá khóa học',
        description: 'Đánh giá khóa học',
        path: '/program-director/course-review',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'PD_TEACHER_REWARD',
        title: 'Tiền thưởng giáo viên',
        description: 'Tiền thưởng giáo viên',
        path: '/program-director/teacher-reward',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'PROGRAM_DIRECTOR_VIDEO_MENU',
    title: 'Video buổi học',
    description: 'Video buổi học',
    type: 'group',
    icon: 'extra-weekend',
    subs: [
      {
        id: 'PD_VIDEO_NORMAL_N_ROLLING',
        title: 'Normal & rolling courses',
        description: 'Normal & rolling courses',
        path: '/program-director/video-session-management/normal-rolling-courses',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'PD_VIDEO_EXTRA',
        title: 'Extra courses',
        description: 'Extra courses',
        path: '/program-director/video-session-management/extra-courses',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
];

// Sheet id được port — còn lại render trang gap (xem ProgramWorkspace).
export const PROGRAM_PORTED_SHEET_IDS = new Set<string>([
  'ALL_COURSES',
  'IN_PROGRESS_COURSES',
  'UPCOMING_COURSES',
  'COMPLETED_COURSES',
  'PD_TEACHER_PENALTY',
  'PD_COURSE_REVIEW',
  'PD_TEACHER_REWARD',
]);
