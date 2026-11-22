// store.memory.ts — InMemoryLmsStore: mock mode của server.ts + unit tests.
// Cùng CRUD semantics với PgLmsStore (validate tham chiếu, unique subClassKey,
// delete chặn khi còn con) — 1 nguồn luật, test không cần DB.
import { randomUUID } from 'node:crypto';
import { notFound, pageSlice, type LmsStore, type ListQuery } from './repo.js';
import { HttpError } from './domain/http-error.js';
import type {
  Assignment,
  AssignmentInput,
  ClassInfo,
  ClassInput,
  Course,
  CourseInput,
  ListResult,
  Memory,
  MemoryInput,
} from './domain/types.js';

const iso = (d: Date): string => d.toISOString();

function pick<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export class InMemoryLmsStore implements LmsStore {
  private courses = new Map<string, Course>();
  private classes = new Map<string, ClassInfo>();
  private assignments = new Map<string, Assignment>();
  private memories = new Map<string, Memory>();

  async ready(): Promise<void> {
    // mock mode không có dep ngoài — store sống là ready
  }

  private filter<T>(rows: T[], q: ListQuery, match: (r: T) => boolean): ListResult<T> {
    return pageSlice(rows.filter(match), q);
  }

  // ── courses ────────────────────────────────────────────────────────────────
  async listCourses(q: ListQuery): Promise<ListResult<Course>> {
    return this.filter([...this.courses.values()], q, (c) => !q.status || c.status === q.status);
  }

  async createCourse(input: CourseInput): Promise<Course> {
    if (!input.name || !input.syllabusCode) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'name và syllabusCode là bắt buộc');
    }
    const now = iso(new Date());
    const course: Course = {
      id: randomUUID(),
      name: input.name,
      syllabusCode: input.syllabusCode,
      level: input.level ?? null,
      status: input.status ?? 'UPCOMING',
      createdAt: now,
      updatedAt: now,
    };
    this.courses.set(course.id, course);
    return course;
  }

  async getCourse(id: string): Promise<Course> {
    const c = this.courses.get(id);
    if (!c) throw notFound('course', id);
    return c;
  }

  async updateCourse(id: string, patch: CourseInput): Promise<Course> {
    const c = await this.getCourse(id);
    const merged = { ...c, ...pick(patch), updatedAt: iso(new Date()) };
    this.courses.set(id, merged);
    return merged;
  }

  async deleteCourse(id: string): Promise<void> {
    await this.getCourse(id);
    if ([...this.classes.values()].some((c) => c.courseId === id)) {
      throw new HttpError(409, 'CONFLICT', 'course còn class con — xoá class trước');
    }
    this.courses.delete(id);
  }

  // ── classes ────────────────────────────────────────────────────────────────
  async listClasses(q: ListQuery): Promise<ListResult<ClassInfo>> {
    return this.filter(
      [...this.classes.values()],
      q,
      (c) =>
        (!q.courseId || c.courseId === q.courseId) && (!q.status || c.status === q.status),
    );
  }

  private requireCourse(courseId: string): void {
    if (!this.courses.has(courseId)) {
      throw new HttpError(422, 'UNPROCESSABLE', 'courseId ' + courseId + ' không tồn tại');
    }
  }

  async createClass(input: ClassInput): Promise<ClassInfo> {
    if (!input.courseId || !input.subClassKey) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'courseId và subClassKey là bắt buộc');
    }
    this.requireCourse(input.courseId);
    if ([...this.classes.values()].some((c) => c.subClassKey === input.subClassKey)) {
      throw new HttpError(409, 'CONFLICT', 'subClassKey ' + input.subClassKey + ' đã tồn tại');
    }
    const now = iso(new Date());
    const cls: ClassInfo = {
      id: randomUUID(),
      courseId: input.courseId,
      subClassKey: input.subClassKey,
      classCode: input.classCode ?? null,
      classType: input.classType ?? null,
      center: input.center ?? null,
      room: input.room ?? null,
      teacherEmail: input.teacherEmail ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      status: input.status ?? 'UPCOMING',
      createdAt: now,
      updatedAt: now,
    };
    this.classes.set(cls.id, cls);
    return cls;
  }

  async getClass(id: string): Promise<ClassInfo> {
    const c = this.classes.get(id);
    if (!c) throw notFound('class', id);
    return c;
  }

  async updateClass(id: string, patch: ClassInput): Promise<ClassInfo> {
    const c = await this.getClass(id);
    const next = pick(patch);
    if (next.courseId) this.requireCourse(next.courseId);
    if (next.subClassKey && next.subClassKey !== c.subClassKey) {
      if ([...this.classes.values()].some((x) => x.subClassKey === next.subClassKey)) {
        throw new HttpError(409, 'CONFLICT', 'subClassKey ' + next.subClassKey + ' đã tồn tại');
      }
    }
    const merged = { ...c, ...next, updatedAt: iso(new Date()) };
    this.classes.set(id, merged);
    return merged;
  }

  async deleteClass(id: string): Promise<void> {
    const c = await this.getClass(id);
    if (
      [...this.assignments.values()].some((a) => a.subClassKey === c.subClassKey) ||
      [...this.memories.values()].some((m) => m.subClassKey === c.subClassKey)
    ) {
      throw new HttpError(409, 'CONFLICT', 'class còn assignment/memory con — xoá trước');
    }
    this.classes.delete(id);
  }

  // ── assignments ────────────────────────────────────────────────────────────
  async listAssignments(q: ListQuery): Promise<ListResult<Assignment>> {
    return this.filter(
      [...this.assignments.values()],
      q,
      (a) =>
        (!q.subClassKey || a.subClassKey === q.subClassKey) &&
        (!q.type || a.type === q.type) &&
        (!q.status || a.status === q.status),
    );
  }

  private requireSubClass(subClassKey: string): void {
    if (![...this.classes.values()].some((c) => c.subClassKey === subClassKey)) {
      throw new HttpError(422, 'UNPROCESSABLE', 'subClassKey ' + subClassKey + ' không tồn tại');
    }
  }

  async createAssignment(input: AssignmentInput): Promise<Assignment> {
    if (!input.subClassKey || !input.type || !input.title) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'subClassKey, type và title là bắt buộc');
    }
    this.requireSubClass(input.subClassKey);
    const now = iso(new Date());
    const a: Assignment = {
      id: randomUUID(),
      subClassKey: input.subClassKey,
      type: input.type,
      title: input.title,
      status: input.status ?? 'UNOPENED',
      publishStatus: input.publishStatus ?? 'DRAFT',
      availableFor: input.availableFor ?? null,
      dueDate: input.dueDate ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.assignments.set(a.id, a);
    return a;
  }

  async getAssignment(id: string): Promise<Assignment> {
    const a = this.assignments.get(id);
    if (!a) throw notFound('assignment', id);
    return a;
  }

  async updateAssignment(id: string, patch: AssignmentInput): Promise<Assignment> {
    const a = await this.getAssignment(id);
    const next = pick(patch);
    if (next.subClassKey) this.requireSubClass(next.subClassKey);
    const merged = { ...a, ...next, updatedAt: iso(new Date()) };
    this.assignments.set(id, merged);
    return merged;
  }

  async deleteAssignment(id: string): Promise<void> {
    await this.getAssignment(id);
    this.assignments.delete(id);
  }

  // ── memories ───────────────────────────────────────────────────────────────
  async listMemories(q: ListQuery): Promise<ListResult<Memory>> {
    return this.filter(
      [...this.memories.values()],
      q,
      (m) =>
        (!q.courseId || m.courseId === q.courseId) &&
        (!q.subClassKey || m.subClassKey === q.subClassKey) &&
        (!q.status || m.status === q.status),
    );
  }

  async createMemory(input: MemoryInput): Promise<Memory> {
    if (!input.courseId) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'courseId là bắt buộc (mirror POST /save doltech)');
    }
    this.requireCourse(input.courseId);
    if (input.subClassKey) this.requireSubClass(input.subClassKey);
    const now = iso(new Date());
    const m: Memory = {
      id: randomUUID(),
      courseId: input.courseId,
      subClassKey: input.subClassKey ?? null,
      studentRegistrationKey: input.studentRegistrationKey ?? null,
      uploadedByUserType: input.uploadedByUserType ?? 'STUDENT',
      status: input.status ?? 'PENDING_APPROVAL',
      files: input.files ?? [],
      createdAt: now,
      updatedAt: now,
    };
    this.memories.set(m.id, m);
    return m;
  }

  async getMemory(id: string): Promise<Memory> {
    const m = this.memories.get(id);
    if (!m) throw notFound('memory', id);
    return m;
  }

  async updateMemory(id: string, patch: MemoryInput): Promise<Memory> {
    const m = await this.getMemory(id);
    const next = pick(patch);
    if (next.courseId) this.requireCourse(next.courseId);
    if (next.subClassKey) this.requireSubClass(next.subClassKey);
    const merged = { ...m, ...next, updatedAt: iso(new Date()) };
    this.memories.set(id, merged);
    return merged;
  }

  async deleteMemory(id: string): Promise<void> {
    await this.getMemory(id);
    this.memories.delete(id);
  }
}
