// repo.ts — LmsStore port: mọi api handler chỉ biết interface này.
// 2 implementation: InMemoryLmsStore (mock mode + unit tests — no DB) và
// PgLmsStore (db/repo.pg.ts — schema `lms`). Pattern content-svc ContentStore /
// exams-svc AttemptsStore.
// Tham chiếu 1:1 doltech: courseId/subClassKey — class khóa bằng subClassKey
// (khóa logic mọi API client doltech dùng); assignment gắn subClassKey;
// memories gắn courseId (+subClassKey/null khi upload cấp course).
import { HttpError } from './domain/http-error.js';
import type {
  Assignment,
  AssignmentInput,
  ClassInfo,
  ClassInput,
  Course,
  CourseInput,
  ListQuery,
  ListResult,
  Memory,
  MemoryInput,
} from './domain/types.js';

export type {
  Assignment,
  AssignmentInput,
  ClassInfo,
  ClassInput,
  Course,
  CourseInput,
  ListQuery,
  ListResult,
  Memory,
  MemoryInput,
};

/** Generic CRUD surface — 1 bộ 4 method cho mỗi entity (courses/classes/assignments/memories). */
export interface LmsStore {
  listCourses(q: ListQuery): Promise<ListResult<Course>>;
  createCourse(input: CourseInput): Promise<Course>;
  getCourse(id: string): Promise<Course>;
  updateCourse(id: string, patch: CourseInput): Promise<Course>;
  deleteCourse(id: string): Promise<void>;

  listClasses(q: ListQuery): Promise<ListResult<ClassInfo>>;
  createClass(input: ClassInput): Promise<ClassInfo>;
  getClass(id: string): Promise<ClassInfo>;
  updateClass(id: string, patch: ClassInput): Promise<ClassInfo>;
  deleteClass(id: string): Promise<void>;

  listAssignments(q: ListQuery): Promise<ListResult<Assignment>>;
  createAssignment(input: AssignmentInput): Promise<Assignment>;
  getAssignment(id: string): Promise<Assignment>;
  updateAssignment(id: string, patch: AssignmentInput): Promise<Assignment>;
  deleteAssignment(id: string): Promise<void>;

  listMemories(q: ListQuery): Promise<ListResult<Memory>>;
  createMemory(input: MemoryInput): Promise<Memory>;
  getMemory(id: string): Promise<Memory>;
  updateMemory(id: string, patch: MemoryInput): Promise<Memory>;
  deleteMemory(id: string): Promise<void>;

  /** readyz (conventions/02 rule 2): DB mode = ping thật; mock = store sống. */
  ready(): Promise<void>;
}

export function notFound(entity: string, id: string): HttpError {
  return new HttpError(404, 'NOT_FOUND', entity + ' ' + id + ' không tồn tại');
}

/** Slice paged — dùng chung in-memory + pg post-filter (corpus nhỏ, đúng luật page 1-based). */
export function pageSlice<T>(rows: T[], q: ListQuery): ListResult<T> {
  const start = (q.page - 1) * q.size;
  return { items: rows.slice(start, start + q.size), totalElements: rows.length };
}

export { HttpError };
