// Referral-ops menu tree — port 1:1 doltech referral-admin-menu-items.tsx
// (libs/modules/src/lib/referral/shared/menu/referral-admin-menu-items.tsx):
// titles/descriptions/menu id (activeKey từng page getLayout) GIỮ NGUYÊN.
//
// Gap ghi báo cáo: doltech có 5 group — group 'Quản lý tài khoản'
// (account/active-teacher-kol-blocked) ngoài scope mission console này, chỉ port
// 4 group trong phạm vi (KYC · rút tiền · chương trình · hành vi đáng ngờ).
// Item type/icon dùng TeacherMenuItem (sections/teacher/fixture) để tái dùng
// TeacherSider QUA IMPORT (KHÔNG sửa).
import type { TeacherMenuItem } from '../sections/teacher/fixture.js';

export const REFERRAL_OPS_MENUS: TeacherMenuItem[] = [
  {
    id: 'identity_account_management',
    title: 'Định danh tài khoản',
    path: '/referral-ops/identity-card',
    type: 'group-item',
    icon: 'student',
    subs: [
      {
        id: 'waiting_for_approval_identify_account_management',
        title: 'Chờ duyệt',
        description: 'Chờ duyệt',
        path: '/referral-ops/identity-card/waiting-for-approval',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'rejected_identify_account_management',
        title: 'Bị từ chối',
        description: 'Bị từ chối',
        path: '/referral-ops/identity-card/rejected',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'approved_identify_account_management',
        title: 'Đã duyệt',
        description: 'Đã duyệt',
        path: '/referral-ops/identity-card/approved',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'withdrawal_request',
    title: 'Yêu cầu rút tiền',
    path: '/referral-ops/withdrawal-request',
    type: 'group-item',
    icon: 'reward',
    subs: [
      {
        id: 'withdrawal_request_pending',
        title: 'Chờ xử lý',
        description: 'Chờ xử lý',
        path: '/referral-ops/withdrawal-request/pending',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'withdrawal_request_transferred',
        title: 'Đã chuyển tiền',
        description: 'Đã chuyển tiền',
        path: '/referral-ops/withdrawal-request/transferred',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'withdrawal_request_complaint',
        title: 'Khiếu nại',
        description: 'Khiếu nại',
        path: '/referral-ops/withdrawal-request/complaint',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'withdrawal_request_payment_account_invalid',
        title: 'Sai tài khoản',
        description: 'Sai tài khoản',
        path: '/referral-ops/withdrawal-request/payment-account-invalid',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'withdrawal_request_completed',
        title: 'Đã hoàn thành',
        description: 'Đã hoàn thành',
        path: '/referral-ops/withdrawal-request/completed',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'withdrawal_request_all',
        title: 'Tất cả yêu cầu',
        description: 'Tất cả yêu cầu',
        path: '/referral-ops/withdrawal-request/all',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'program',
    title: 'Chương trình giới thiệu',
    path: '/referral-ops/program',
    type: 'group-item',
    icon: 'course',
    subs: [
      {
        id: 'program_management',
        title: 'Quản lý chương trình',
        description: 'Quản lý chương trình',
        path: '/referral-ops/program/program-management',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'user_group_management',
        title: 'Quản lý nhóm người dùng',
        description: 'Quản lý nhóm người dùng',
        path: '/referral-ops/program/user-group-management',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
  {
    id: 'suspicious_activity',
    title: 'Hành vi đáng ngờ',
    path: '/referral-ops/suspicious-activity',
    type: 'group-item',
    icon: 'statistics',
    subs: [
      {
        id: 'suspicious_activity_by_ec',
        title: 'Theo EC',
        description: 'Theo EC',
        path: '/referral-ops/suspicious-activity/by-ec',
        type: 'link',
        icon: 'dot',
      },
      {
        id: 'suspicious_activity_by_user',
        title: 'Theo người dùng',
        description: 'Theo người dùng',
        path: '/referral-ops/suspicious-activity/by-user',
        type: 'link',
        icon: 'dot',
      },
    ],
  },
];
