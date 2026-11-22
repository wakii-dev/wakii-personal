// schema.ts — drizzle definition của schema `lms` (mirror contracts/db/lms-schema.sql
// — canonical DDL là nguồn sự thật; definition này giữ typed inserts + $inferSelect
// rows mapping sang domain types).
import { index, jsonb, pgSchema, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const lmsSchema = pgSchema('lms');

export const courses = lmsSchema.table(
  'courses',
  {
    id: uuid('id').primaryKey(),
    name: varchar('name', { length: 200 }).notNull(),
    syllabusCode: varchar('syllabus_code', { length: 100 }).notNull(),
    level: varchar('level', { length: 100 }),
    status: varchar('status', { length: 20 }).notNull().default('UPCOMING'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_courses_status').on(t.status)],
);

export const classes = lmsSchema.table(
  'classes',
  {
    id: uuid('id').primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id),
    subClassKey: varchar('sub_class_key', { length: 100 }).notNull().unique(),
    classCode: varchar('class_code', { length: 100 }),
    classType: varchar('class_type', { length: 100 }),
    center: varchar('center', { length: 200 }),
    room: varchar('room', { length: 100 }),
    teacherEmail: varchar('teacher_email', { length: 200 }),
    startDate: timestamp('start_date', { withTimezone: true }),
    endDate: timestamp('end_date', { withTimezone: true }),
    status: varchar('status', { length: 20 }).notNull().default('UPCOMING'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_classes_course_id').on(t.courseId), index('idx_classes_status').on(t.status)],
);

export const assignments = lmsSchema.table(
  'assignments',
  {
    id: uuid('id').primaryKey(),
    subClassKey: varchar('sub_class_key', { length: 100 })
      .notNull()
      .references(() => classes.subClassKey),
    type: varchar('type', { length: 50 }).notNull(),
    title: varchar('title', { length: 300 }).notNull(),
    status: varchar('status', { length: 40 }).notNull().default('UNOPENED'),
    publishStatus: varchar('publish_status', { length: 20 }).notNull().default('DRAFT'),
    availableFor: varchar('available_for', { length: 50 }),
    dueDate: timestamp('due_date', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_assignments_sub_class').on(t.subClassKey),
    index('idx_assignments_type').on(t.type),
    index('idx_assignments_status').on(t.status),
  ],
);

export const memories = lmsSchema.table(
  'memories',
  {
    id: uuid('id').primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id),
    subClassKey: varchar('sub_class_key', { length: 100 }),
    studentRegistrationKey: varchar('student_registration_key', { length: 100 }),
    uploadedByUserType: varchar('uploaded_by_user_type', { length: 10 }).notNull().default('STUDENT'),
    status: varchar('status', { length: 20 }).notNull().default('PENDING_APPROVAL'),
    files: jsonb('files').notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_memories_course_id').on(t.courseId),
    index('idx_memories_sub_class').on(t.subClassKey),
    index('idx_memories_status').on(t.status),
  ],
);

export type CourseRow = typeof courses.$inferSelect;
export type ClassRow = typeof classes.$inferSelect;
export type AssignmentRow = typeof assignments.$inferSelect;
export type MemoryRow = typeof memories.$inferSelect;
