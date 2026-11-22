// Teacher workspace — fixture + menu tree, port 1:1 từ doltech spec:
//   libs/modules/src/lib/course-app-sheet/teacher/detail/menu/teacher-menu-items.tsx
//   (menu labels/descriptions/paths GIỮ NGUYÊN tiếng Việt + routing config)
//   teacher/detail/pages/home/TeacherHomeMainContent.tsx (shapes widget tiêu thụ)
//
// NOTE spec: mission trỏ menu tree ở app-menus/by-role/ nhưng teacher menu thật
// sống ở course-app-sheet/teacher/detail/menu/teacher-menu-items.tsx (by-role
// không có menu teacher) — port từ nguồn đúng đó.
//
// Shapes dưới là HỢP ĐỒNG duy nhất cho cả live (GET /api/lms/v1/teacher/home)
// lẫn fixture — UI render giống hệt 2 nguồn (pattern app/shell/src/api/lms.ts).

// ─── Menu types (mirror doltech SidebarLinkItem data contract) ───────────────

export type TeacherMenuItemType = 'link' | 'group' | 'group-item' | 'separator';

/** Icon key — map sang @wakii/ui-kit Icon trong TeacherSider (doltech SystemV2
 * icons không có ở wakii; xem deviation note trong TeacherSider). */
export type TeacherMenuIcon =
  | 'home'
  | 'calendar'
  | 'log-work'
  | 'course'
  | 'attendance'
  | 'extra-assignment'
  | 'ticket'
  | 'assignment'
  | 'final-test'
  | 'feedback'
  | 'note'
  | 'supply'
  | 'student'
  | 'penalty'
  | 'reward'
  | 'extra-weekend'
  | 'statistics'
  | 'dot';

export interface TeacherMenuItem {
  id: string;
  /** separator không có title (doltech menu separator chỉ có id + type). */
  title?: string;
  description?: string;
  path?: string;
  type: TeacherMenuItemType;
  icon?: TeacherMenuIcon;
  subs?: TeacherMenuItem[];
  /** Badge count (menu 'Bài chờ duyệt' / 'Bài HV chờ chấm' doltech gắn từ API). */
  countedItems?: number;
}

/** retrieveTeacherMenuItems — port nguyên bản doltech (tìm sâu theo id trong subs). */
export function retrieveTeacherMenuItems(
  key: string | undefined,
  items: TeacherMenuItem[],
): TeacherMenuItem | undefined {
  for (let i = 0; i < items.length; i++) {
    if (items[i].id === key) {
      return items[i];
    }
    if (items[i].subs) {
      const item = retrieveTeacherMenuItems(key, items[i].subs as TeacherMenuItem[]);
      if (item) {
        return item;
      }
    }
  }
  return undefined;
}

// Paths port verbatim từ @doltech/core routing/lms-teacher/lms-teacher-routing.config
// (giữ 1:1; wakii admin mount tại /teacher — route đích land ở sub-task sau).
export const TEACHER_MENUS: TeacherMenuItem[] = [
  { id: 'home', title: 'Home', description: 'Home', path: '/home', type: 'link', icon: 'home' },
  {
    id: 'calendar',
    title: 'Calendar',
    description: 'calendar',
    path: '/calendar',
    type: 'link',
    icon: 'calendar',
  },
  {
    id: 'log_work',
    title: 'Log work',
    description: 'Quản lý hoạt động khác của GV',
    path: '/logwork',
    type: 'link',
    icon: 'log-work',
  },
  {
    id: 'khoa_hoc',
    title: 'Khóa học',
    description: 'Khóa học',
    path: '/admin/khoa-hoc',
    type: 'group',
    subs: [
      {
        id: 'course_management',
        title: 'Course mgmt.',
        description: 'Course mgmt.',
        path: 'course-management/courses',
        type: 'group-item',
        subs: [
          {
            id: 'course_management_all_courses',
            title: 'All course (normal +lẻ)',
            description: 'All course (normal +lẻ)',
            path: '/course-management/courses/all',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'course_management_in_progress',
            title: 'In-progress',
            description: 'Khóa học đang diễn ra',
            path: '/course-management/courses/in-progress',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'course_management_upcoming',
            title: 'Up-coming',
            description: 'Khóa học sắp diễn ra',
            path: '/course-management/courses/upcoming',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'course_management_completed',
            title: 'Completed',
            description: 'Khóa học đã hoàn thành',
            path: '/course-management/courses/completed',
            type: 'link',
            icon: 'dot',
          },
        ],
        icon: 'course',
      },
      {
        id: 'attendance_mgmt',
        title: 'Attendance mgmt.',
        description: 'Attendance mgmt.',
        path: '/attendance-management/listing',
        type: 'group-item',
        subs: [],
        icon: 'attendance',
      },
      {
        id: 'EXTRA_ASSIGNMENT',
        title: 'Extra assignment',
        description: 'Extra assignment',
        path: '/extra-assignment-management',
        type: 'group-item',
        icon: 'extra-assignment',
        subs: [
          {
            id: 'EXTRA_ASSIGNMENT_WAITING_MARK',
            title: 'Bài HV chờ chấm',
            description: 'Bài HV chờ chấm',
            path: '/extra-assignment-management/waiting-for-mark',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'EXTRA_ASSIGNMENT_SENT_BACK',
            title: 'Bài HV bị trả lại',
            description: 'Bài HV bị trả lại',
            path: '/extra-assignment-management/sent-back',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'EXTRA_ASSIGNMENT_MARKED_BY_ME',
            title: 'Bài đã chấm của tôi',
            description: 'Bài đã chấm của tôi',
            path: '/extra-assignment-management/my-marked',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'EXTRA_ASSIGNMENT_MARKING_BY_ME',
            title: 'Bài đang chấm của tôi',
            description: 'Bài đang chấm của tôi',
            path: '/extra-assignment-management/my-marking',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'EXTRA_ASSIGNMENT_ALL',
            title: 'Tất cả bài tập',
            description: 'Tất cả bài tập',
            path: '/extra-assignment-management/all',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'TEACHER_MANAGE_EXTRA_ASSIGNMENT',
            title: 'Quản lý teacher',
            description: 'Quản lý teacher',
            path: '/extra-assignment-management/manage-teacher',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'ticket_management',
        title: 'Ticket management',
        description: 'Ticket management',
        path: '/ticket-management',
        type: 'group-item',
        icon: 'ticket',
        subs: [
          {
            id: 'teacher_ticket',
            title: 'Ticket riêng của GV',
            description: 'Ticket riêng của GV',
            path: '/ticket-management/my-ticket',
            type: 'link',
            icon: 'dot',
          },
        ],
      },
      {
        id: 'assignment_management',
        title: 'Assignment IELTS',
        description: 'Assignment IELTS',
        path: '/assignment-management',
        type: 'group-item',
        subs: [
          {
            id: 'tong_quan_assignment',
            title: 'Tổng quan',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/overview',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'bai_hv_tra_lai_assignment',
            title: 'Bài HV bị trả lại',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/my-course/waiting-for-resubmitted',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'bai_cho_duyet_assignment',
            title: 'Bài chờ duyệt',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/my-course/waiting-for-approve',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'bai_da_duyet_assignment',
            title: 'Bài đã duyệt',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/me/approved',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'tat_ca_bai_assignment',
            title: 'Tất cả bài assignment',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/all',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_ta_assignment',
            title: 'Quản lý TA',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/manage-ta',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_teacher_assignment',
            title: 'Quản lý teacher',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/manage-teacher',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_course_assignment',
            title: 'Quản lý theo course',
            description: 'Tổng quan quản lý course',
            path: '/assignment-management/manage-by-course',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_course_assignment_deadline',
            title: 'Quản lý deadline',
            description: 'Quản lý deadline',
            path: '/assignment-management/manage-by-deadline',
            type: 'link',
            icon: 'dot',
          },
        ],
        icon: 'assignment',
      },
      {
        id: 'khoa_hoc_course_mgmt',
        title: 'Final test IELTS',
        description: 'Final test IELTS',
        path: '/final-test',
        type: 'group-item',
        subs: [
          {
            id: 'tong_quan_final_test',
            title: 'Tổng quan',
            description: 'Tổng quan',
            path: '/final-test/all/overview',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'bai_hv_cho_cham_final_test',
            title: 'Bài HV chờ chấm',
            description: 'Bài HV chờ chấm',
            path: '/final-test/all/waiting-for-mark',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'bai_da_tra_lai_lop_cua_toi_final_test',
            title: 'Bài học viên bị trả lại',
            description: 'Tổng quan quản lý course',
            path: '/final-test/me/request-re-submit',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'bai_dang_cham_lop_cua_toi_final_test',
            title: 'Bài đang chấm lớp của tôi',
            description: 'Tổng quan quản lý course',
            path: '/final-test/me/in-marking',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'bai_da_cham_lop_cua_toi_final_test',
            title: 'Bài đã chấm lớp của tôi',
            description: 'Tổng quan quản lý course',
            path: '/final-test/me/marked',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'tat_ca_bai_test_lop_cua_toi_final_test',
            title: 'Tất cả bài test lớp của tôi',
            description: 'Tổng quan quản lý course',
            path: '/final-test/me/listing',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'tat_ca_bai_test_final_test',
            title: 'Tất cả bài test',
            description: 'Tổng quan quản lý course',
            path: '/final-test/all/listing',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_teacher_final_test',
            title: 'Quản lý teacher',
            description: 'Tổng quan quản lý course',
            path: '/final-test/all/teacher-statistic',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_ta_final_test',
            title: 'Quản lý TA',
            description: 'Tổng quan quản lý course',
            path: '/final-test/all/ta-statistic',
            type: 'link',
            icon: 'dot',
          },
          {
            id: 'quan_ly_theo_course_final_test',
            title: 'Quản lý theo course',
            description: 'Tổng quan quản lý course',
            path: '/final-test/all/course-management',
            type: 'link',
            icon: 'dot',
          },
        ],
        icon: 'final-test',
      },
      {
        id: 'feedback_mgmt',
        title: 'Feedback mgmt.',
        description: 'Feedback mgmt.',
        path: '/feedback-management/my-feedback',
        type: 'group-item',
        subs: [],
        icon: 'feedback',
      },
      {
        id: 'teacher_note_hv',
        title: 'Teacher note HV',
        description: 'Teacher note HV',
        path: '/note-management/my-note',
        type: 'group-item',
        subs: [],
        icon: 'note',
      },
      {
        id: 'quan_ly_day_thay',
        title: 'Quản lý dạy thay',
        description: 'Quản lý dạy thay',
        path: '/course-management/supply-class',
        type: 'group-item',
        subs: [],
        icon: 'supply',
      },
      {
        id: 'quan_ly_hoc_vien',
        title: 'Quản lý học viên',
        description: 'Quản lý học viên',
        path: '/student-management',
        type: 'group-item',
        subs: [],
        icon: 'student',
      },
      {
        id: 'penalty_management',
        title: 'Quản lý tiền phạt',
        description: 'Quản lý tiền phạt',
        path: '/penalty-management/my-penalty',
        type: 'group-item',
        subs: [],
        icon: 'penalty',
      },
      {
        id: 'reward_management',
        title: 'Quản lý tiền thưởng',
        description: 'Quản lý tiền thưởng',
        path: '/reward-management/my-reward',
        type: 'group-item',
        subs: [],
        icon: 'reward',
      },
      {
        id: 'teacher_extra_weekend_listing',
        title: 'Buổi extra cuối tuần',
        description: 'Buổi extra cuối tuần',
        path: '/course-management/session/extra-weekend',
        type: 'group-item',
        subs: [],
        icon: 'extra-weekend',
      },
    ],
  },
  { id: 'separator', type: 'separator' },
  {
    id: 'thong_ke',
    title: 'Thống kê',
    description: 'Thống kê',
    path: '/statistic',
    type: 'group',
    subs: [
      {
        id: 'thong_ke_ielts_statistic',
        title: 'Thống kê dạy IELTS',
        description: 'Thống kê dạy IELTS',
        path: '/statistic/my-statistic/ielts',
        type: 'link',
        icon: 'statistics',
      },
    ],
  },
];

// ─── Home data types — mirror doltech TeacherHomeMainContentProps (fields 5
//     widget tiêu thụ; courseTaskSummary/teacherNotePhase chưa dùng → sub-task sau) ─

/** Một buổi dạy trong 7 ngày (BoxNextLesson NextLessonSmall props). */
export interface TeacherSchedule {
  /** Hiển thị sẵn 'DD MMM' (DAY_MONTH_FORMAT doltech). */
  date: string;
  startTime: string;
  endTime: string;
  supplyLesson: boolean;
  today: boolean;
  subClassKey: string;
  scheduleDataKey: string;
}

export interface TeacherSchedulesPage {
  content: TeacherSchedule[];
  totalElements: number;
}

/** AssignmentStatus doltech (mapStatusToLabel QuickBoxAssignmentTracking). */
export type TeacherAssignmentStatus = 'PENDING' | 'MARKING' | 'MARKED' | 'IN_APPROVING' | 'REMOVED';

export const TEACHER_ASSIGNMENT_STATUS_LABEL: Record<TeacherAssignmentStatus, string> = {
  PENDING: 'Chờ chấm',
  MARKING: 'Đang chấm',
  MARKED: 'Chờ duyệt',
  IN_APPROVING: 'Đang duyệt',
  REMOVED: 'Bị gỡ',
};

export interface TeacherUserAssignment {
  correctionId: string;
  studentName: string;
  studentEmail: string;
  studentAvatarUrl?: string;
  assignmentName: string;
  /** ISO — hiển thị 'Chấm xong' qua time-diff. */
  submittedAt: string;
  status: TeacherAssignmentStatus;
}

export interface TeacherAssignmentTask {
  userAssignments: TeacherUserAssignment[];
  inApprovingCount: number;
  waitingForApproveCount: number;
}

export interface TeacherAttendanceDue {
  sessionNumber: number;
  /** Hiển thị sẵn 'DD MMM'. */
  date: string;
  courseName: string;
  status: 'LATE' | 'NOT_CHECKED';
  /** Giây đã qua hạn (cột 'Đã qua' — secondsToShortTimeString). */
  expiredTimeDiffInSeconds: number;
  subClassKey: string;
  scheduleDataKey: string;
}

export interface TeacherSessionNeedAttendance {
  attendances: TeacherAttendanceDue[];
  lateAttendanceCount: number;
  unCheckedAttendanceCount: number;
}

/** TICKET_TYPE_CONTENT — port doltech course-app-sheet/teacher/note/constanst.ts. */
export const TICKET_TYPE_CONTENT: Record<string, string> = {
  SEND_DOC: 'Gửi tài liệu',
  GROUP_BOOK: 'Group book',
  INBOX_REMIND: 'Inbox nhắc',
};

export interface TeacherTicketDue {
  id: string;
  type: string;
  description: string;
  courseName: string;
  studentNames: string[];
  /** Hiển thị sẵn 'DD MMM'. */
  deadlineAt: string;
  status: 'IN_PROGRESS' | 'NEED_COMPLETE_TODAY' | 'LATE';
}

export interface TeacherTicketTask {
  tickets: TeacherTicketDue[];
  lateCount: number;
  inProgressCount: number;
  needCompleteTodayCount: number;
}

/** FinalTestSkillProgressStatus (subset QuickBoxFinalTestTracking lọc). */
export type TeacherFinalTestSkillStatus =
  | 'SUBMITTED'
  | 'IN_MARKING'
  | 'IN_MARKING_BACK'
  | 'MARKED'
  | 'NOT_SUBMITTED';

export interface TeacherFinalTestSkill {
  skillName: string;
  status: TeacherFinalTestSkillStatus;
  teacherId: string;
}

export interface TeacherUserFinalTest {
  id: string;
  student: { fullName: string; email: string; avatarUrl?: string };
  finalTest: { name: string };
  /** ISO — cột 'NỘP' hiển thị time-diff. */
  submittedAt: string;
  openSkills: TeacherFinalTestSkill[];
}

export interface TeacherFinalTestStatistic {
  waitingForMarkCount: number;
  markingCount: number;
}

/** Aggregate teacher home — MỘT shape cho live + fixture. */
export interface TeacherHomeData {
  schedulesWithinNext7Days: TeacherSchedulesPage;
  assignmentTask: TeacherAssignmentTask;
  sessionNeedAttendance: TeacherSessionNeedAttendance;
  teacherTicket: TeacherTicketTask;
  userFinalTest: TeacherUserFinalTest[];
  finalTestStatistic: TeacherFinalTestStatistic;
}

// ─── Fixture (fallback day-1 — LMS service wakii chưa có) ────────────────────

export const FIXTURE_TEACHER_HOME: TeacherHomeData = {
  schedulesWithinNext7Days: {
    content: [
      {
        date: '29/10',
        startTime: '18:30',
        endTime: '20:30',
        supplyLesson: false,
        today: true,
        subClassKey: 'ielts60-t35-1900',
        scheduleDataKey: 'sch-1024',
      },
      {
        date: '30/10',
        startTime: '18:30',
        endTime: '20:30',
        supplyLesson: false,
        today: false,
        subClassKey: 'ielts60-t35-1900',
        scheduleDataKey: 'sch-1025',
      },
      {
        date: '31/10',
        startTime: '19:00',
        endTime: '21:00',
        supplyLesson: false,
        today: false,
        subClassKey: 'toeic500-t7-1400',
        scheduleDataKey: 'sch-0812',
      },
      {
        date: '01/11',
        startTime: '09:00',
        endTime: '11:00',
        supplyLesson: true,
        today: false,
        subClassKey: 'ielts60-t35-1900',
        scheduleDataKey: 'sch-1026',
      },
      {
        date: '03/11',
        startTime: '18:30',
        endTime: '20:30',
        supplyLesson: false,
        today: false,
        subClassKey: 'ielts60-t35-1900',
        scheduleDataKey: 'sch-1027',
      },
      {
        date: '04/11',
        startTime: '14:00',
        endTime: '16:00',
        supplyLesson: false,
        today: false,
        subClassKey: 'toeic500-t7-1400',
        scheduleDataKey: 'sch-0813',
      },
    ],
    totalElements: 9,
  },
  assignmentTask: {
    waitingForApproveCount: 5,
    inApprovingCount: 2,
    userAssignments: [
      {
        correctionId: 'cor-5501',
        studentName: 'Nguyễn Văn An',
        studentEmail: 'an.nguyen@example.com',
        assignmentName: 'IELTS Writing Task 2 — Essay 3',
        submittedAt: '2026-10-27T09:24:00.000Z',
        status: 'MARKED',
      },
      {
        correctionId: 'cor-5502',
        studentName: 'Lê Văn C',
        studentEmail: 'c.le@example.com',
        assignmentName: 'IELTS Writing Task 1 — Letter 2',
        submittedAt: '2026-10-26T15:02:00.000Z',
        status: 'IN_APPROVING',
      },
      {
        correctionId: 'cor-5503',
        studentName: 'Phạm Thị D',
        studentEmail: 'd.pham@example.com',
        assignmentName: 'Grammar Assignment 4 — Reported Speech',
        submittedAt: '2026-10-25T11:47:00.000Z',
        status: 'MARKING',
      },
    ],
  },
  sessionNeedAttendance: {
    lateAttendanceCount: 1,
    unCheckedAttendanceCount: 3,
    attendances: [
      {
        sessionNumber: 8,
        date: '29/10',
        courseName: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00',
        status: 'LATE',
        expiredTimeDiffInSeconds: 172_800,
        subClassKey: 'ielts60-t35-1900',
        scheduleDataKey: 'sch-1024',
      },
      {
        sessionNumber: 12,
        date: '28/10',
        courseName: 'TOEIC 500 Cấp Tốc — T7 14:00',
        status: 'NOT_CHECKED',
        expiredTimeDiffInSeconds: 259_200,
        subClassKey: 'toeic500-t7-1400',
        scheduleDataKey: 'sch-0811',
      },
    ],
  },
  teacherTicket: {
    lateCount: 1,
    inProgressCount: 2,
    needCompleteTodayCount: 1,
    tickets: [
      {
        id: 'ticket-301',
        type: 'SEND_DOC',
        description: 'Gửi bộ đề Writing batch 3 cho lớp T3&T5 19:00',
        courseName: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00',
        studentNames: ['Nguyễn Văn An', 'Phạm Thị D'],
        deadlineAt: '30/10',
        status: 'IN_PROGRESS',
      },
      {
        id: 'ticket-302',
        type: 'INBOX_REMIND',
        description: 'Inbox nhắc học viên Lê Văn C nộp bài bổ sung',
        courseName: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00',
        studentNames: ['Lê Văn C'],
        deadlineAt: '02/11',
        status: 'NEED_COMPLETE_TODAY',
      },
    ],
  },
  finalTestStatistic: {
    waitingForMarkCount: 4,
    markingCount: 1,
  },
  userFinalTest: [
    {
      id: 'uft-8810',
      student: { fullName: 'Trần Thị Bích', email: 'bich.tran@example.com' },
      finalTest: { name: 'IELTS Final Test — Full 4 skills' },
      submittedAt: '2026-10-24T08:30:00.000Z',
      openSkills: [
        { skillName: 'Writing', status: 'SUBMITTED', teacherId: 'teacher-001' },
        { skillName: 'Speaking', status: 'SUBMITTED', teacherId: 'teacher-001' },
        { skillName: 'Reading', status: 'NOT_SUBMITTED', teacherId: 'teacher-001' },
      ],
    },
    {
      id: 'uft-8811',
      student: { fullName: 'Đinh Văn E', email: 'e.dinh@example.com' },
      finalTest: { name: 'IELTS Final Test — Writing skill' },
      submittedAt: '2026-10-23T13:15:00.000Z',
      openSkills: [{ skillName: 'Writing', status: 'IN_MARKING', teacherId: 'teacher-001' }],
    },
  ],
};
