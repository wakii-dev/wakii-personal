// types.ts — domain types của LMS core, mirror 1:1 doltech:
// - LmsStatus: Course.status (libs/domains/lms-student/src/lib/dashboard/request/types.ts
//   — 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED')
// - AssignmentType/AssignmentStatus: libs/domains/assignment/src/lib/shared/utils/
//   constants.ts (AssignmentTypeEnum 12 giá trị + AssignmentStatusEnum 12 giá trị)
// - MemoryStatus + UploadedByUserType: libs/domains/memories workflow
//   (approve/reject/unapprove/deleted — ec-course-memories-api; uploadedByUserType
//   EC|TEACHER|STUDENT — saveMemories/saveECMemories payloads)
// - PublishStatus: ResourceStatusEnum doltech (publishStatus filter trong listing)

export type LmsStatus = 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED';

export type AssignmentType =
  | 'WRITING_TASK_1'
  | 'WRITING_TASK_1_GENERAL'
  | 'WRITING_TASK_2'
  | 'SENTENCE_AND_PARAGRAPH_BUILDING'
  | 'JUNIOR_SENTENCE_BUILDING'
  | 'JUNIOR_PARAGRAPH_BUILDING'
  | 'SPEAKING_PART_1'
  | 'SPEAKING_PART_2'
  | 'SPEAKING_PART_3'
  | 'JUNIOR_SPEAKING_PART_1'
  | 'JUNIOR_SPEAKING_PART_2'
  | 'EXTRA_DOCS';

export type AssignmentStatus =
  | 'OPENING'
  | 'STUDENT_IN_PROGRESS'
  | 'UNOPENED'
  | 'CLOSED'
  | 'MARKING'
  | 'MARKED'
  | 'APPROVED'
  | 'STUDENT_SUBMITTED'
  | 'STUDENT_SEEN'
  | 'STUDENT_RATED'
  | 'OVERDUE'
  | 'STUDENT_NEED_RESUBMITTED';

export type PublishStatus = 'DRAFT' | 'EDITING' | 'PUBLISHED';

export type MemoryStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED' | 'DELETED';

export type UploadedByUserType = 'EC' | 'TEACHER' | 'STUDENT';

export interface Course {
  id: string;
  name: string;
  syllabusCode: string;
  level: string | null;
  status: LmsStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CourseInput {
  name?: string;
  syllabusCode?: string;
  level?: string;
  status?: LmsStatus;
}

export interface ClassInfo {
  id: string;
  courseId: string;
  subClassKey: string;
  classCode: string | null;
  classType: string | null;
  center: string | null;
  room: string | null;
  teacherEmail: string | null;
  startDate: string | null;
  endDate: string | null;
  status: LmsStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClassInput {
  courseId?: string;
  subClassKey?: string;
  classCode?: string;
  classType?: string;
  center?: string;
  room?: string;
  teacherEmail?: string;
  startDate?: string;
  endDate?: string;
  status?: LmsStatus;
}

export interface Assignment {
  id: string;
  subClassKey: string;
  type: AssignmentType;
  title: string;
  status: AssignmentStatus;
  publishStatus: PublishStatus;
  availableFor: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentInput {
  subClassKey?: string;
  type?: AssignmentType;
  title?: string;
  status?: AssignmentStatus;
  publishStatus?: PublishStatus;
  availableFor?: string;
  dueDate?: string;
}

export interface MemoryFile {
  type?: string;
  fileInfo?: Record<string, unknown>; // MediaInfo doltech — pass-through JSON
  description?: string;
}

export interface Memory {
  id: string;
  courseId: string;
  subClassKey: string | null;
  studentRegistrationKey: string | null;
  uploadedByUserType: UploadedByUserType;
  status: MemoryStatus;
  files: MemoryFile[];
  createdAt: string;
  updatedAt: string;
}

export interface MemoryInput {
  courseId?: string;
  subClassKey?: string;
  studentRegistrationKey?: string;
  uploadedByUserType?: UploadedByUserType;
  status?: MemoryStatus;
  files?: MemoryFile[];
}

export interface ListQuery {
  page: number; // 1-based (mirror doltech listing pages)
  size: number;
  courseId?: string;
  subClassKey?: string;
  status?: string;
  type?: string;
}

export interface ListResult<T> {
  items: T[];
  totalElements: number;
}
