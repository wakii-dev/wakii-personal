// Port thuần data từ doltech libs/core/src/lib/roles/index.ts (getRolePathUtils, lines 43-179).
// Path giữ nguyên verbatim — các routing URL constant của doltech đã được resolve sang
// path literal (nguồn từng constant ghi ở comment cuối dòng).
import { RoleEnum } from './role-enum.js';

// doltech roles/index.ts lines 46-58 — 11 entry
export const allAdminAppNames = [
  'onlineTest',
  'entranceTest',
  'lms',
  'lms-ai-mock-test',
  'mid-final-test',
  'lms-course-management',
  'lms-grammar',
  'lms-teacher',
  'lms-eccs',
  'lms-mental-model',
  'referral-admin',
] as const;

export type AdminAppName = (typeof allAdminAppNames)[number];

// doltech roles/index.ts lines 60-122 — 13 app key (đếm tay)
export const roleToPathMapByAppName: Record<string, Record<string, string>> = {
  // lines 61-73
  onlineTest: {
    [RoleEnum.ONLINE_TESTS_INPUT]: '/admin/reading-test-sections', // routingUrls.onlineTest.ADMIN_READING_SECTIONS_PATH (routing.config.ts:125)
    [RoleEnum.DATA_ENTRY_DOL_ENGLISH]: '/admin/blog-management/reading-blog', // ADMIN_IELTS_READING_BLOG (routing.config.ts:388)
    [RoleEnum.MARKETER]: '/admin/ielts/marketer-practice-test-passage', // MARKETER_READING_PRACTICE_LANDING (routing.config.ts:335)
    [RoleEnum.MARKETER_CHINA]: '/admin-china/ielts/reading-practice-landing', // chinaRoutingUrls.ADMIN_IELTS_READING_PRACTICE_LANDING (china-routing.config.ts:32)
    [RoleEnum.MARKETER_GLOBAL]: '/admin-global/ielts/reading-practice-landing', // globalRoutingUrls.ADMIN_IELTS_READING_PRACTICE_LANDING (global-routing.config.ts:32)
    [RoleEnum.MARKETER_DOL_ENGLISH]: '/admin/dol-english/all-landings', // MARKETER_ALL_LANDINGS_DOL_ENGLISH (routing.config.ts:122)
    [RoleEnum.ENGINEER]: '/admin/impersonate', // ADMIN_API_AUTHS_PATH (routing.config.ts:383)
    [RoleEnum.DATA_ENTRY_DICTIONARY]: '/admin/dictionary-management', // ADMIN_DICTIONARY_MANAGEMENT (routing.config.ts:553)
    [RoleEnum.MARKETER_DICTIONARY]: '/admin/dictionary-listing', // pageManagement.MAKERTER_DICTATIONARY_LISTING (routing.config.ts:679)
    [RoleEnum.ONLINE_TESTS_CHINA_INPUT]: '/admin-china/reading-test-sections', // chinaRoutingUrls.READING_TEST_SECTIONS_LISTING (china-routing.config.ts:2)
    [RoleEnum.ONLINE_TESTS_GLOBAL_INPUT]: '/admin-global/reading-test-sections', // globalRoutingUrls.READING_TEST_SECTIONS_LISTING (global-routing.config.ts:2)
  },
  // lines 74-80
  entranceTest: {
    [RoleEnum.ORC_MANAGER]: '/course-data-entry/tests', // ENTRANCE_TEST_MANAGEMENT_ALL_TEST_LISTING (routing.config.ts:952)
    [RoleEnum.EC_X_UEF]: '/manage-by-company/uef/my-contact', // eccsUefRoutingUrls.MY_CONTACT (eccs-uef-routing.config.ts:7)
    [RoleEnum.ENTRANCE_TEST_MANAGER]: '/admin/my-contact', // ADMIN_MY_CONTACT (routing.config.ts:967)
    [RoleEnum.TA_TM]: '/test-marker/waiting-for-mark', // entranceTestMarked.ADMIN_WTF_TEST (routing.config.ts:1036)
    [RoleEnum.ENGINEER]: '/engineer/test-report', // ENGINEER_ENTRANCE_TEST_REPORT_LIST (routing.config.ts:965)
  },
  // lines 81-86
  lms: {
    [RoleEnum.TA_TM]: '/ta/assignment/marked', // TA_LIST_MARKED_ASSIGNMENT (routing.config.ts:795)
    [RoleEnum.ORC_MANAGER]: '/admin/assignment/writing', // lmsCourseDataEntryRoutingUrls.COURSE_DATA_ENTRY_ASSIGNMENT_WRITING_LISTING (lms-course-data-entry-routing.config.ts:31)
    [RoleEnum.PROGRAM_DIRECTOR]: '/admin/syllabus/all', // PD_SYLLABUS_MANA_ALL (routing.config.ts:847)
  },
  // lines 87-90
  'mid-final-test': {
    [RoleEnum.ORC_MANAGER]: '/course-data-entry/final-test', // FINAL_TEST_MANAGEMENT_ALL_TEST_LISTING (routing.config.ts:1399)
    [RoleEnum.ENGINEER]: '/engineer/test-report', // ENGINEER_ENTRANCE_TEST_REPORT_LIST (routing.config.ts:965)
  },
  // lines 91-93
  'lms-ai-mock-test': {
    [RoleEnum.ORC_MANAGER]: '/course-data-entry/ai-writing-mock-test/listing', // COURSE_DATA_ENTRY_AI_WRITING_TEST_LISTING (lms-routing.config.ts:4)
  },
  // lines 94-96
  'lms-mental-model': {
    [RoleEnum.ORC_MANAGER]: '/course-data-entry/listing', // COURSE_DATA_ENTRY_MENTAL_MODEL_LISTING (lms-mental-model-routing.config.ts:3)
  },
  // lines 97-101
  'lms-course-management': {
    [RoleEnum.CDCM]: '/center-director/course-management/courses/all', // CENTER_DIRECTOR_COURSE_MANAGEMENT_ALL_COURSES_LISTING (lms-course-management.routing.url.ts:94-95)
    [RoleEnum.POLICE]: '/police/session-check', // POLICE_SESSION_CHECK (lms-course-management.routing.url.ts:619)
  },
  // lines 102-105
  'lms-grammar': {
    [RoleEnum.DATA_ENTRY_GRAMMAR]: '/data-entry/theory', // COURSE_DATA_ENTRY_GRAMMAR_THEORY_LISTING (grammar-routing.config.ts:6)
    [RoleEnum.MARKETER_GRAMMAR]: '/marketer/theory', // COURSE_MARKETER_GRAMMAR_THEORY_LISTING (grammar-routing.config.ts:27)
  },
  // lines 106-108
  'lms-teacher': {
    [RoleEnum.TEACHER]: '/home', // TEACHER_HOME (lms-teacher-routing.config.ts:3)
  },
  // lines 109-112
  'lms-toeic': {
    [RoleEnum.ORC_MANAGER]: '/course-data-entry/listening-practice-test/listing', // COURSE_DATA_ENTRY_TOEIC_LISTENING_PRACTICE_LISTING (toeic-routing.config.ts:6-7)
  },
  // lines 113-115
  'lms-eccs': {
    [RoleEnum.CS]: '/admin', // lmsEccsRouting.ADMIN_PATH (lms-eccs.routing.ts:2)
  },
  // lines 116-118
  marketing: {
    [RoleEnum.MARKETING]: '/admin/khoa-hoc/student-mgmt', // lmsEccsRouting.ADMIN_KHOA_HOC_STUDENT_MGMT_PATH (lms-eccs.routing.ts:125)
  },
  // lines 119-121
  'referral-admin': {
    [RoleEnum.REFERRAL_ADMIN]: '/program/program-management', // REFERRAL_PROGRAM_MANAGEMENT (referral-admin.routing.ts:3)
  },
};

// doltech roles/index.ts lines 158-179 — 19 entry (đếm tay)
export const existEditFullTestRouteMap: Record<string, string> = {
  [RoleEnum.ONLINE_TESTS_INPUT]: '/admin/tests', // ADMIN_TEST_PATH (routing.config.ts:310)
  [RoleEnum.DATA_ENTRY_DOL_ENGLISH]: '/admin/blog-management/reading-blog', // ADMIN_IELTS_READING_BLOG
  [RoleEnum.MARKETER]: '/admin/ielts/marketer-full-test', // ADMIN_FULL_TEST_WITH_URLS (routing.config.ts:339)
  [RoleEnum.MARKETER_CHINA]: '/admin-china/ielts/marketer-practice-test-passage', // china MARKETER_READING_PRACTICE_LANDING (china-routing.config.ts:36)
  [RoleEnum.MARKETER_GLOBAL]: '/admin-global/ielts/marketer-practice-test-passage', // global MARKETER_READING_PRACTICE_LANDING (global-routing.config.ts:36)
  [RoleEnum.MARKETER_DOL_ENGLISH]: '/admin/dol-english/all-landings', // MARKETER_ALL_LANDINGS_DOL_ENGLISH
  [RoleEnum.DATA_ENTRY_DICTIONARY]: '/admin/dictionary-management', // ADMIN_DICTIONARY_MANAGEMENT
  [RoleEnum.MARKETER_DICTIONARY]: '/admin/dictionary-listing', // MAKERTER_DICTATIONARY_LISTING
  [RoleEnum.ENTRANCE_TEST_MANAGER]: '/admin/my-contact', // ADMIN_MY_CONTACT
  [RoleEnum.TA_TM]: '/test-marker/waiting-for-mark', // entranceTestMarked.ADMIN_WTF_TEST
  [RoleEnum.CDCM]: '/center-director/course-management/courses/all', // CENTER_DIRECTOR_..._ALL_COURSES_LISTING
  [RoleEnum.DATA_ENTRY_GRAMMAR]: '/data-entry/theory', // COURSE_DATA_ENTRY_GRAMMAR_THEORY_LISTING
  [RoleEnum.MARKETER_GRAMMAR]: '/marketer/theory', // COURSE_MARKETER_GRAMMAR_THEORY_LISTING
  [RoleEnum.CS]: '/admin', // lmsEccsRouting.ADMIN_PATH
  [RoleEnum.MARKETING]: '/admin/khoa-hoc/student-mgmt', // ADMIN_KHOA_HOC_STUDENT_MGMT_PATH
  [RoleEnum.POLICE]: '/police/session-check', // POLICE_SESSION_CHECK
  [RoleEnum.EC_X_UEF]: '/manage-by-company/uef/my-contact', // eccsUefRoutingUrls.MY_CONTACT
  [RoleEnum.ONLINE_TESTS_CHINA_INPUT]: '/admin-china/reading-test-sections', // china READING_TEST_SECTIONS_LISTING
  [RoleEnum.ONLINE_TESTS_GLOBAL_INPUT]: '/admin-global/reading-test-sections', // global READING_TEST_SECTIONS_LISTING
};
