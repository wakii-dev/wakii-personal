// Center Director menu tree — port 1:1 doltech
// libs/modules/src/lib/center-director/menu/cd-cm-menu-items.tsx (cdCmMenuItems):
// id/title/description/path GIỮ NGUYÊN (để mapping getLayout activeItem + routing
// config parity). Icon SystemV2 doltech không có ở wakii → map gần đúng
// TeacherMenuIcon (same deviation như sections/teacher/fixture.ts — TeacherSider render).
import type { TeacherMenuItem } from '../sections/teacher/fixture.js';

// retrieveCenterMenuItems — mirror retrieveCdCmMenuItems (tìm sâu theo id).
export function retrieveCenterMenuItems(
  key: string | undefined,
  items: TeacherMenuItem[],
): TeacherMenuItem | undefined {
  for (let i = 0; i < items.length; i++) {
    if (items[i].id === key) {
      return items[i];
    }
    if (items[i].subs) {
      const item = retrieveCenterMenuItems(key, items[i].subs as TeacherMenuItem[]);
      if (item) {
        return item;
      }
    }
  }
  return undefined;
}

export const CENTER_MENUS: TeacherMenuItem[] = [
  {
    id: 'calendar',
    title: 'Calendar',
    description: 'calendar',
    path: '/center-director/course-management/calendar',
    type: 'link',
    icon: 'calendar',
  },
  { id: 'separator-1', type: 'separator' },
  {
    id: 'khoa_hoc',
    title: 'Khóa học',
    description: 'Khóa học',
    type: 'group',
    subs: [
      {
        id: 'course_management',
        title: 'Course mgmt.',
        description: 'Course mgmt.',
        path: '/center-director/course-management/courses',
        type: 'group-item',
        icon: 'course',
        subs: [
          {
            id: 'course_management_all_courses',
            title: 'All course (normal +lẻ)',
            description: 'All course (normal +lẻ)',
            path: '/center-director/course-management/courses/all',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'course_management_in_progress',
            title: 'In-progress',
            description: 'Khóa học đang diễn ra',
            path: '/center-director/course-management/courses/in-progress',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'course_management_upcoming',
            title: 'Up-coming',
            description: 'Khóa học sắp diễn ra',
            path: '/center-director/course-management/courses/upcoming',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'course_management_completed',
            title: 'Completed',
            description: 'Khóa học đã hoàn thành',
            path: '/center-director/course-management/courses/completed',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'schedule_video',
        title: 'Video buổi học',
        description: 'Video buổi học',
        path: '/center-director/video-session-management',
        type: 'group-item',
        icon: 'extra-weekend',
        subs: [
          {
            id: 'schedule_video_normal_n_rolling',
            title: 'Normal & rolling courses',
            description: 'Normal & rolling courses',
            path: '/center-director/video-session-management/normal-rolling-courses',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'schedule_video_extra',
            title: 'Extra courses',
            description: 'Khóa học đang diễn ra',
            path: '/center-director/video-session-management/extra-courses',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'supply_session',
        title: 'Quản lý dạy thay',
        description: 'Quản lý dạy thay',
        path: '/center-director/course-management/courses/supply-class',
        type: 'link',
        icon: 'supply',
      },
      {
        id: 'buoi_khong_can_hoc',
        title: 'Buổi không cần học',
        description: 'Buổi không cần học',
        path: '/center-director/free-day',
        type: 'link',
        icon: 'attendance',
      },
      {
        id: 'session_extra_weekend',
        title: 'Buổi extra cuối tuần',
        description: 'Buổi extra cuối tuần',
        path: '/center-director/course-management/session/extra-weekend',
        type: 'link',
        icon: 'extra-weekend',
      },
      {
        id: 'course_trial',
        title: 'Course học thử',
        description: 'Course học thử',
        path: '/center-director/course-trial',
        type: 'group-item',
        icon: 'course',
        subs: [
          {
            id: 'course_trial_all',
            title: 'All course',
            description: 'All course',
            path: '/center-director/course-trial/all-courses',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'adjust_attendance_listing',
        title: 'DS điều chỉnh điểm danh',
        description: 'Danh sách học viên được điều chỉnh thành vắng mặt',
        path: '/center-director/adjust-attendance',
        type: 'link',
        icon: 'attendance',
      },
      {
        id: 'alert_management',
        title: 'Quản lý alert',
        description: 'Quản lý alert',
        path: '/center-director/alert-management',
        type: 'group-item',
        icon: 'ticket',
        subs: [
          {
            id: 'mismatch_attendance',
            title: 'Lỗi sai GV và số HV',
            description: 'Lỗi sai GV và số HV',
            path: '/center-director/alert-management/session-check',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'CENTER_DIRECTOR_LOG_WORK_MENU',
        title: 'Log work',
        description: 'Quản lý hoạt động khác của GV',
        path: '/center-director/log-work',
        type: 'link',
        icon: 'log-work',
      },
      {
        id: 'khoa_hoc_final_test',
        title: 'Assignment',
        description: 'Assignment',
        type: 'group-item',
        icon: 'assignment',
        subs: [
          {
            id: 'tat_ca_bai_assignment',
            title: 'Tất cả bài assignment',
            description: 'Tổng quan quản lý course',
            path: '/center-director/assignment-management/all',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_ta_assignment',
            title: 'Quản lý TA',
            description: 'Tổng quan quản lý course',
            path: '/center-director/assignment-management/manage-ta',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_teacher_assignment',
            title: 'Quản lý teacher',
            description: 'Tổng quan quản lý course',
            path: '/center-director/assignment-management/manage-teacher',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'khoa_hoc_course_mgmt',
        title: 'Final test IELTS',
        description: 'Final test IELTS',
        type: 'group-item',
        icon: 'final-test',
        subs: [
          {
            id: 'tat_ca_bai_test_final_test',
            title: 'Tất cả bài test',
            description: 'Tổng quan quản lý course',
            path: '/final-test',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_teacher_final_test',
            title: 'Quản lý teacher',
            description: 'Tổng quan quản lý course',
            path: '/center-director/final-test/teacher-statistic',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_ta_final_test',
            title: 'Quản lý TA',
            description: 'Tổng quan quản lý course',
            path: '/center-director/final-test/ta-statistic',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
    ],
  },
  { id: 'separator-2', type: 'separator' },
  {
    id: 'cs_management',
    title: 'Quản lý CS',
    description: 'CS management',
    type: 'group',
    subs: [
      {
        id: 'cs_note',
        title: 'CS note',
        description: 'CS note',
        path: '/center-director/cs-management/note',
        type: 'link',
        icon: 'note',
      },
      {
        id: 'cs_goi_vang',
        title: 'Danh sách gọi vắng',
        description: 'Danh sách gọi vắng',
        path: '/center-director/cs-management/danh-sach-goi-vang',
        type: 'link',
        icon: 'attendance',
      },
      {
        id: 'cs_red_flag',
        title: 'Danh sách Red Flag',
        description: 'Danh sách Red Flag',
        path: '/center-director/cs-management/red-flag',
        type: 'link',
        icon: 'penalty',
      },
      {
        id: 'cs_xep_hoc_bu',
        title: 'Xếp học bù',
        description: 'Quản lý xếp học bù cho HV vắng',
        path: '/center-director/cs-management/xep-hoc-bu',
        type: 'link',
        icon: 'supply',
      },
      {
        id: 'cs_xep_dummy',
        title: 'Xếp dummy ',
        description: 'Yêu cầu xếp dummy cho HV',
        path: '/center-director/cs-management/xep-dummy',
        type: 'link',
        icon: 'student',
      },
      {
        id: 'check_list',
        title: 'Course checkList',
        description: 'Course checkList',
        type: 'group-item',
        path: '/center-director/cs-management/check-list',
        icon: 'assignment',
        subs: [
          {
            id: 'CHECK_LIST_BY_COURSE_MANAGEMENT',
            title: 'Quản lý theo course',
            description: 'Quản lý theo course',
            path: '/center-director/cs-management/check-list/by-course-management',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'CHECK_LIST_TEMPLATE',
            title: 'Checklist template',
            description: 'Checklist template',
            path: '/center-director/cs-management/check-list/template-management',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'cs_task_statistic',
        title: 'Statistic',
        description: 'Thống kê task',
        path: '/center-director/cs-management/task-statistic',
        type: 'link',
        icon: 'statistics',
      },
    ],
  },
  { id: 'separator-3', type: 'separator' },
  {
    id: 'teacher_management',
    title: 'Quản lý GV',
    description: 'Center management',
    type: 'group',
    subs: [
      {
        id: 'attendance_gv',
        title: 'Attendance',
        description: 'Attendance',
        path: '/center-director/teacher-management/attendance-gv',
        type: 'link',
        icon: 'attendance',
      },
      {
        id: 'feedback_hv',
        title: 'Feedback HV',
        description: 'Feedback HV',
        path: '/center-director/teacher-management/feedback',
        type: 'link',
        icon: 'feedback',
      },
      {
        id: 'teacher_note',
        title: 'GV note',
        description: 'GV note',
        path: '/center-director/teacher-management/note',
        type: 'link',
        icon: 'note',
      },
    ],
  },
  { id: 'separator-4', type: 'separator' },
  {
    id: 'info_management',
    title: 'Info management',
    description: 'Info management',
    type: 'group',
    subs: [
      {
        id: 'student_management',
        title: 'Student management',
        description: 'Student management',
        path: '/student-management',
        type: 'link',
        icon: 'student',
      },
      {
        id: 'teacher_info_system',
        title: 'Teacher Info System',
        description: 'Teacher Info System',
        path: '/center-director/statistic/teachers',
        type: 'link',
        icon: 'statistics',
      },
    ],
  },
];

// Sheet id được port đầy đủ — còn lại render trang gap (xem CenterWorkspace).
export const CENTER_PORTED_SHEET_IDS = new Set<string>([
  'calendar',
  'course_management_all_courses',
  'course_management_in_progress',
  'course_management_upcoming',
  'course_management_completed',
  'supply_session',
]);
