-- 001_lms.sql — boot migration của lms-svc (schema `lms`).
-- PHẢI KHỚP 1:1 canonical DDL contracts/db/lms-schema.sql (diff = 0 là exit
-- criterion — comment/whitespace được phép khác, cấu trúc không).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS lms.courses (
    id            uuid PRIMARY KEY,
    name          varchar(200) NOT NULL,
    syllabus_code varchar(100) NOT NULL,
    level         varchar(100),
    status        varchar(20)  NOT NULL DEFAULT 'UPCOMING'
                  CHECK (status IN ('UPCOMING', 'IN_PROGRESS', 'COMPLETED')),
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now()
)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_courses_status ON lms.courses (status)
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS lms.classes (
    id             uuid PRIMARY KEY,
    course_id      uuid NOT NULL,
    sub_class_key  varchar(100) NOT NULL UNIQUE,
    class_code     varchar(100),
    class_type     varchar(100),
    center         varchar(200),
    room           varchar(100),
    teacher_email  varchar(200),
    start_date     timestamptz,
    end_date       timestamptz,
    status         varchar(20)  NOT NULL DEFAULT 'UPCOMING'
                   CHECK (status IN ('UPCOMING', 'IN_PROGRESS', 'COMPLETED')),
    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT fk_classes_course FOREIGN KEY (course_id) REFERENCES lms.courses (id)
)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_classes_course_id ON lms.classes (course_id)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_classes_status ON lms.classes (status)
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS lms.assignments (
    id             uuid PRIMARY KEY,
    sub_class_key  varchar(100) NOT NULL,
    type           varchar(50)  NOT NULL
                   CHECK (type IN (
                     'WRITING_TASK_1', 'WRITING_TASK_1_GENERAL', 'WRITING_TASK_2',
                     'SENTENCE_AND_PARAGRAPH_BUILDING', 'JUNIOR_SENTENCE_BUILDING',
                     'JUNIOR_PARAGRAPH_BUILDING', 'SPEAKING_PART_1', 'SPEAKING_PART_2',
                     'SPEAKING_PART_3', 'JUNIOR_SPEAKING_PART_1', 'JUNIOR_SPEAKING_PART_2',
                     'EXTRA_DOCS')),
    title          varchar(300) NOT NULL,
    status         varchar(40)  NOT NULL DEFAULT 'UNOPENED'
                   CHECK (status IN (
                     'OPENING', 'STUDENT_IN_PROGRESS', 'UNOPENED', 'CLOSED', 'MARKING',
                     'MARKED', 'APPROVED', 'STUDENT_SUBMITTED', 'STUDENT_SEEN',
                     'STUDENT_RATED', 'OVERDUE', 'STUDENT_NEED_RESUBMITTED')),
    publish_status varchar(20)  NOT NULL DEFAULT 'DRAFT'
                   CHECK (publish_status IN ('DRAFT', 'EDITING', 'PUBLISHED')),
    available_for  varchar(50),
    due_date       timestamptz,
    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT fk_assignments_sub_class FOREIGN KEY (sub_class_key)
      REFERENCES lms.classes (sub_class_key)
)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_assignments_sub_class ON lms.assignments (sub_class_key)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_assignments_type ON lms.assignments (type)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_assignments_status ON lms.assignments (status)
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS lms.memories (
    id                        uuid PRIMARY KEY,
    course_id                 uuid NOT NULL,
    sub_class_key             varchar(100),
    student_registration_key  varchar(100),
    uploaded_by_user_type     varchar(10)  NOT NULL DEFAULT 'STUDENT'
                              CHECK (uploaded_by_user_type IN ('EC', 'TEACHER', 'STUDENT')),
    status                    varchar(20)  NOT NULL DEFAULT 'PENDING_APPROVAL'
                              CHECK (status IN ('APPROVED', 'PENDING_APPROVAL', 'REJECTED', 'DELETED')),
    files                     jsonb        NOT NULL DEFAULT '[]',
    created_at                timestamptz  NOT NULL DEFAULT now(),
    updated_at                timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT fk_memories_course FOREIGN KEY (course_id) REFERENCES lms.courses (id)
)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_memories_course_id ON lms.memories (course_id)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_memories_sub_class ON lms.memories (sub_class_key)
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_memories_status ON lms.memories (status)
