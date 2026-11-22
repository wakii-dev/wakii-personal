// repo.pg.ts — PgLmsStore: LmsStore trên schema `lms` (drizzle). Cùng CRUD
// semantics với InMemoryLmsStore (validate tham chiếu, unique subClassKey,
// delete chặn khi còn con) — DB constraint là nguồn luật cứng (CHECK/FK/UNIQUE
// trong 001_lms.sql), store map lỗi pg → HttpError envelope đúng status.
import { asc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { notFound, pageSlice, type LmsStore, type ListQuery } from '../repo.js';
import { HttpError } from '../domain/http-error.js';
import {
  assignments,
  classes,
  courses,
  memories,
  type AssignmentRow,
  type ClassRow,
  type CourseRow,
  type MemoryRow,
} from './schema.js';
import type {
  Assignment,
  AssignmentInput,
  ClassInfo,
  ClassInput,
  Course,
  CourseInput,
  Memory,
  MemoryInput,
} from '../domain/types.js';

const iso = (d: Date): string => d.toISOString();

function toCourse(r: CourseRow): Course {
  return { ...r, status: r.status as Course['status'], createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) };
}
function toClass(r: ClassRow): ClassInfo {
  return {
    ...r,
    status: r.status as ClassInfo['status'],
    startDate: r.startDate ? iso(r.startDate) : null,
    endDate: r.endDate ? iso(r.endDate) : null,
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  };
}
function toAssignment(r: AssignmentRow): Assignment {
  return {
    ...r,
    type: r.type as Assignment['type'],
    status: r.status as Assignment['status'],
    publishStatus: r.publishStatus as Assignment['publishStatus'],
    dueDate: r.dueDate ? iso(r.dueDate) : null,
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  };
}
function toMemory(r: MemoryRow): Memory {
  return {
    id: r.id,
    courseId: r.courseId,
    subClassKey: r.subClassKey,
    studentRegistrationKey: r.studentRegistrationKey,
    uploadedByUserType: r.uploadedByUserType as Memory['uploadedByUserType'],
    status: r.status as Memory['status'],
    files: (r.files ?? []) as Memory['files'],
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  };
}

function pick<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Lỗi pg → HttpError (unique/FK/CHECK do DB chặn — envelope code đúng ngữ cảnh). */
function mapPgError(err: unknown): unknown {
  const code = (err as { code?: string }).code ?? '';
  if (code === '23505') return new HttpError(409, 'CONFLICT', 'vi phạm unique (đã tồn tại)');
  if (code === '23503') return new HttpError(422, 'UNPROCESSABLE', 'tham chiếu không tồn tại (FK)');
  if (code === '23514') return new HttpError(400, 'VALIDATION_ERROR', 'giá trị ngoài miền CHECK constraint');
  return err;
}

export class PgLmsStore implements LmsStore {
  constructor(private readonly db: NodePgDatabase) {}

  async ready(): Promise<void> {
    // readyz (conventions/02 rule 2): bảng chính tồn tại = migrate đã chạy
    const res = await this.db.execute(
      sql`select to_regclass('lms.courses') is not null as ok`,
    );
    if (!res.rows[0]?.ok) {
      throw new HttpError(503, 'DEPENDENCY_DOWN', 'schema lms chưa migrate');
    }
  }

  private filterQ<T extends { status?: unknown }>(rows: T[], q: ListQuery): T[] {
    return rows.filter(
      (r) =>
        (!q.status || (r as { status?: string }).status === q.status) &&
        (!q.courseId || (r as { courseId?: string }).courseId === q.courseId) &&
        (!q.subClassKey || (r as { subClassKey?: string }).subClassKey === q.subClassKey) &&
        (!q.type || (r as { type?: string }).type === q.type),
    );
  }

  // ── courses ────────────────────────────────────────────────────────────────
  async listCourses(q: ListQuery): Promise<{ items: Course[]; totalElements: number }> {
    const rows = await this.db.select().from(courses).orderBy(asc(courses.createdAt));
    return pageSlice(this.filterQ(rows, q).map(toCourse), q);
  }

  async createCourse(input: CourseInput): Promise<Course> {
    if (!input.name || !input.syllabusCode) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'name và syllabusCode là bắt buộc');
    }
    try {
      const [row] = await this.db
        .insert(courses)
        .values({
          id: crypto.randomUUID(),
          name: input.name,
          syllabusCode: input.syllabusCode,
          level: input.level ?? null,
          status: input.status ?? 'UPCOMING',
        })
        .returning();
      return toCourse(row);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getCourse(id: string): Promise<Course> {
    const [row] = await this.db.select().from(courses).where(eq(courses.id, id));
    if (!row) throw notFound('course', id);
    return toCourse(row);
  }

  async updateCourse(id: string, patch: CourseInput): Promise<Course> {
    await this.getCourse(id);
    const [row] = await this.db
      .update(courses)
      .set({ ...pick(patch), updatedAt: new Date() })
      .where(eq(courses.id, id))
      .returning();
    return toCourse(row);
  }

  async deleteCourse(id: string): Promise<void> {
    await this.getCourse(id);
    const children = await this.db.select({ id: classes.id }).from(classes).where(eq(classes.courseId, id)).limit(1);
    if (children.length > 0) {
      throw new HttpError(409, 'CONFLICT', 'course còn class con — xoá class trước');
    }
    await this.db.delete(courses).where(eq(courses.id, id));
  }

  // ── classes ────────────────────────────────────────────────────────────────
  async listClasses(q: ListQuery): Promise<{ items: ClassInfo[]; totalElements: number }> {
    const rows = await this.db.select().from(classes).orderBy(asc(classes.createdAt));
    return pageSlice(this.filterQ(rows, q).map(toClass), q);
  }

  async createClass(input: ClassInput): Promise<ClassInfo> {
    if (!input.courseId || !input.subClassKey) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'courseId và subClassKey là bắt buộc');
    }
    try {
      const [row] = await this.db
        .insert(classes)
        .values({
          id: crypto.randomUUID(),
          courseId: input.courseId,
          subClassKey: input.subClassKey,
          classCode: input.classCode ?? null,
          classType: input.classType ?? null,
          center: input.center ?? null,
          room: input.room ?? null,
          teacherEmail: input.teacherEmail ?? null,
          startDate: input.startDate ? new Date(input.startDate) : null,
          endDate: input.endDate ? new Date(input.endDate) : null,
          status: input.status ?? 'UPCOMING',
        })
        .returning();
      return toClass(row);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getClass(id: string): Promise<ClassInfo> {
    const [row] = await this.db.select().from(classes).where(eq(classes.id, id));
    if (!row) throw notFound('class', id);
    return toClass(row);
  }

  async updateClass(id: string, patch: ClassInput): Promise<ClassInfo> {
    await this.getClass(id);
    try {
      const [row] = await this.db
        .update(classes)
        .set({
          ...pick({
            ...patch,
            startDate: patch.startDate ? new Date(patch.startDate) : undefined,
            endDate: patch.endDate ? new Date(patch.endDate) : undefined,
          }),
          updatedAt: new Date(),
        })
        .where(eq(classes.id, id))
        .returning();
      return toClass(row);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async deleteClass(id: string): Promise<void> {
    const cls = await this.getClass(id);
    const [a] = await this.db.select({ id: assignments.id }).from(assignments).where(eq(assignments.subClassKey, cls.subClassKey)).limit(1);
    const [m] = await this.db.select({ id: memories.id }).from(memories).where(eq(memories.subClassKey, cls.subClassKey)).limit(1);
    if (a || m) {
      throw new HttpError(409, 'CONFLICT', 'class còn assignment/memory con — xoá trước');
    }
    await this.db.delete(classes).where(eq(classes.id, id));
  }

  // ── assignments ────────────────────────────────────────────────────────────
  async listAssignments(q: ListQuery): Promise<{ items: Assignment[]; totalElements: number }> {
    const rows = await this.db.select().from(assignments).orderBy(asc(assignments.createdAt));
    return pageSlice(this.filterQ(rows, q).map(toAssignment), q);
  }

  async createAssignment(input: AssignmentInput): Promise<Assignment> {
    if (!input.subClassKey || !input.type || !input.title) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'subClassKey, type và title là bắt buộc');
    }
    try {
      const [row] = await this.db
        .insert(assignments)
        .values({
          id: crypto.randomUUID(),
          subClassKey: input.subClassKey,
          type: input.type,
          title: input.title,
          status: input.status ?? 'UNOPENED',
          publishStatus: input.publishStatus ?? 'DRAFT',
          availableFor: input.availableFor ?? null,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
        })
        .returning();
      return toAssignment(row);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getAssignment(id: string): Promise<Assignment> {
    const [row] = await this.db.select().from(assignments).where(eq(assignments.id, id));
    if (!row) throw notFound('assignment', id);
    return toAssignment(row);
  }

  async updateAssignment(id: string, patch: AssignmentInput): Promise<Assignment> {
    await this.getAssignment(id);
    try {
      const [row] = await this.db
        .update(assignments)
        .set({
          ...pick({
            ...patch,
            dueDate: patch.dueDate ? new Date(patch.dueDate) : undefined,
          }),
          updatedAt: new Date(),
        })
        .where(eq(assignments.id, id))
        .returning();
      return toAssignment(row);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async deleteAssignment(id: string): Promise<void> {
    await this.getAssignment(id);
    await this.db.delete(assignments).where(eq(assignments.id, id));
  }

  // ── memories ───────────────────────────────────────────────────────────────
  async listMemories(q: ListQuery): Promise<{ items: Memory[]; totalElements: number }> {
    const rows = await this.db.select().from(memories).orderBy(asc(memories.createdAt));
    return pageSlice(this.filterQ(rows, q).map(toMemory), q);
  }

  async createMemory(input: MemoryInput): Promise<Memory> {
    if (!input.courseId) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'courseId là bắt buộc (mirror POST /save doltech)');
    }
    try {
      const [row] = await this.db
        .insert(memories)
        .values({
          id: crypto.randomUUID(),
          courseId: input.courseId,
          subClassKey: input.subClassKey ?? null,
          studentRegistrationKey: input.studentRegistrationKey ?? null,
          uploadedByUserType: input.uploadedByUserType ?? 'STUDENT',
          status: input.status ?? 'PENDING_APPROVAL',
          files: input.files ?? [],
        })
        .returning();
      return toMemory(row);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getMemory(id: string): Promise<Memory> {
    const [row] = await this.db.select().from(memories).where(eq(memories.id, id));
    if (!row) throw notFound('memory', id);
    return toMemory(row);
  }

  async updateMemory(id: string, patch: MemoryInput): Promise<Memory> {
    await this.getMemory(id);
    try {
      const [row] = await this.db
        .update(memories)
        .set({ ...pick(patch), updatedAt: new Date() })
        .where(eq(memories.id, id))
        .returning();
      return toMemory(row);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async deleteMemory(id: string): Promise<void> {
    await this.getMemory(id);
    await this.db.delete(memories).where(eq(memories.id, id));
  }
}
