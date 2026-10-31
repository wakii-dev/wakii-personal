// Marking console sider menu — port 1:1 doltech test-marker menu tree (viewMode TATM):
//   libs/modules/src/lib/app-menus/by-role/tatmMenu.tsx (nhóm 'Entrance test' — titles
//   tiếng Việt giữ nguyên: Đang chờ chấm · Bài đang chấm của tôi · Đã chấm xong của tôi ·
//   Tất cả bài test) + nhóm Manage by company (pages/manage-by-company/[company]) +
//   Mid-final AI marking (apps/mid-final-test — AI streaming marking).
// Shape tái dùng TeacherMenuItem (sections/teacher/fixture.ts) để render qua TeacherSider
// import — KHÔNG sửa file đó. Icon doltech SystemV2 không có ở wakii → map gần đúng.
import type { TeacherMenuItem } from '../sections/teacher/fixture.js';

export const MARKING_MENUS: TeacherMenuItem[] = [
  { id: 'home', title: 'Home', description: 'Home', path: '/admin', type: 'link', icon: 'home' },
  {
    id: 'entrance_test_ta_tm',
    title: 'Entrance test',
    description: 'Entrance test',
    path: '/admin/entrance-test',
    type: 'group',
    subs: [
      {
        id: 'teacher_entrance_test_ta_overview',
        title: 'Dashboard',
        description: 'Tổng quan bài test',
        path: '/admin/entrance-test/overview',
        type: 'link',
        icon: 'statistics',
      },
      {
        id: 'USER_ENTRANCE_WFM',
        title: 'Đang chờ chấm',
        description: 'Các bài test chờ chấm',
        path: '/admin/entrance-test/waiting-for-mark',
        type: 'link',
        icon: 'assignment',
      },
      {
        id: 'USER_ENTRANCE_IN_MARKING_BY_ME',
        title: 'Bài đang chấm của tôi',
        description: 'Các bài test tôi đang chấm',
        path: '/admin/entrance-test/marking',
        type: 'link',
        icon: 'assignment',
      },
      {
        id: 'USER_ENTRANCE_APPROVED',
        title: 'Đã chấm xong của tôi',
        description: 'Các bài test tôi đã chấm xong',
        path: '/admin/entrance-test/marked',
        type: 'link',
        icon: 'assignment',
      },
      {
        id: 'USER_ENTRANCE_ALL',
        title: 'Tất cả bài test',
        description: 'Tất cả bài test',
        path: '/admin/entrance-test/all',
        type: 'link',
        icon: 'course',
      },
    ],
  },
  {
    id: 'manage_by_company',
    title: 'Manage by company',
    description: 'Quản lý bài test theo công ty đối tác',
    path: '/admin/manage-by-company',
    type: 'group',
    subs: [
      {
        id: 'manage_by_company_overall',
        title: 'Overall',
        description: 'Tổng quan theo công ty',
        path: '/admin/manage-by-company/overall',
        type: 'link',
        icon: 'statistics',
      },
      {
        id: 'manage_by_company_all_tests',
        title: 'Tất cả bài test',
        description: 'Bài test theo công ty',
        path: '/admin/manage-by-company/all-tests',
        type: 'link',
        icon: 'course',
      },
    ],
  },
  {
    id: 'mid_final_test_ai_marking',
    title: 'Mid-final AI marking',
    description: 'AI chấm bài streaming — GV override điểm',
    path: '/admin/mid-final-test/ai-marking',
    type: 'link',
    icon: 'final-test',
  },
];
