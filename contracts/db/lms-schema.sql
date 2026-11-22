-- ============================================================================
-- CANONICAL DDL — schema `lms` (lms-svc, ticket HOI-99)
-- lms-svc SỞ HỮU schema này (role lms_svc, tự migrate lúc boot — pattern
-- content-svc). Mirror 1:1 domain doltech:
--   courses/classes  ← cd-course-management.api + lms-student types (subClassKey,
--                      courseName, status UPCOMING|IN_PROGRESS|COMPLETED)
--   assignments      ← libs/domains/assignment (AssignmentTypeEnum 12 giá trị +
--                      AssignmentStatusEnum 12 giá trị + ResourceStatusEnum publish)
--   memories         ← libs/domains/memories (SavePayload, uploadedByUserType
--                      EC|TEACHER|STUDENT, workflow approve/reject/unapprove/deleted)
-- Thay đổi file này = đồng bộ contracts/openapi/lms.yaml cùng commit.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS lms;

CREATE TABLE IF NOT EXISTS lms.courses (
    id            uuid PRIMARY KEY,
    name          varchar(200) NOT NULL,
    syllabus_code varchar(100) NOT NULL,
    level         varchar(100),
    status        varchar(20)  NOT NULL DEFAULT 'UPCOMING'
                  CHECK (status IN ('UPCOMING', 'IN_PROGRESS', 'COMPLETED')),
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_courses_status ON lms.courses (status);

CREATE TABLE IF NOT EXISTS lms.classes (
    id             uuid PRIMARY KEY,
    course_id      uuid NOT NULL, -- KHÔNG FK chéo bảng trong cùng schema? CÓ cùng schema — FK nội bộ được phép
    sub_class_key  varchar(100) NOT NULL UNIQUE, -- khóa chính logic của doltech (subClassKey)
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
);

CREATE INDEX IF NOT EXISTS idx_classes_course_id ON lms.classes (course_id);
CREATE INDEX IF NOT EXISTS idx_classes_status    ON lms.classes (status);

CREATE TABLE IF NOT EXISTS lms.assignments (
    id             uuid PRIMARY KEY,
    sub_class_key  varchar(100) NOT NULL, -- FK nội bộ qua classes.sub_class_key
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
);

CREATE INDEX IF NOT EXISTS idx_assignments_sub_class ON lms.assignments (sub_class_key);
CREATE INDEX IF NOT EXISTS idx_assignments_type      ON lms.assignments (type);
CREATE INDEX IF NOT EXISTS idx_assignments_status    ON lms.assignments (status);

CREATE TABLE IF NOT EXISTS lms.memories (
    id                        uuid PRIMARY KEY,
    course_id                 uuid NOT NULL,
    sub_class_key             varchar(100), -- null khi upload cấp course (EC/TEACHER)
    student_registration_key  varchar(100), -- null khi EC/TEACHER upload (doltech SavePayload)
    uploaded_by_user_type     varchar(10)  NOT NULL DEFAULT 'STUDENT'
                              CHECK (uploaded_by_user_type IN ('EC', 'TEACHER', 'STUDENT')),
    status                    varchar(20)  NOT NULL DEFAULT 'PENDING_APPROVAL'
                              CHECK (status IN ('APPROVED', 'PENDING_APPROVAL', 'REJECTED', 'DELETED')),
    files                     jsonb        NOT NULL DEFAULT '[]', -- [{type, fileInfo, description}]
    created_at                timestamptz  NOT NULL DEFAULT now(),
    updated_at                timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT fk_memories_course FOREIGN KEY (course_id) REFERENCES lms.courses (id)
);

CREATE INDEX IF NOT EXISTS idx_memories_course_id   ON lms.memories (course_id);
CREATE INDEX IF NOT EXISTS idx_memories_sub_class   ON lms.memories (sub_class_key);
CREATE INDEX IF NOT EXISTS idx_memories_status      ON lms.memories (status);

-- ----------------------------------------------------------------------------
-- Quyết định thiết kế (đừng "sửa giúp"):
-- 1. id do ứng dụng sinh (uuid v4) — không DEFAULT gen_random_uuid() (mirror
--    tasks-schema.sql quyết định 3: migration khớp DDL không cần pgcrypto).
-- 2. varchar + CHECK constraint (không PG enum) — mirror quyết định 2 của
--    tasks-schema.sql: migration đa công cụ sinh được 1:1; CHECK là nguồn
--    sự thật mirror enum trong contracts/openapi/lms.yaml.
-- 3. FK nội bộ trong cùng schema `lms` (classes→courses, assignments→classes,
--    memories→courses) được phép — khác quyết định 1 của tasks-schema.sql vốn
--    cấm FK CHÉO SCHEMA. Chỉ con trỏ chéo schema mới tạo coupling migration.
-- 4. assignments.sub_class_key tham chiếu classes.sub_class_key (KHÔNG phải id):
--    subClassKey là khóa logic mọi API client doltech dùng (course listing,
--    memories by-course, assignment filter) — giữ nguyên 1:1 tránh double-join.
-- 5. memories.files jsonb pass-through MediaInfo doltech — không normalize
--    cột fileInfo (volume/URL live ở object storage; media svc là story khác).
-- 6. status memories: transition approve/reject/unapprove qua PATCH (conventions
--    khung khởi điểm); DELETED chỉ do DELETE ghi (soft-delete mirror /ec/deleted).
-- 7. APPLY CONTEXT (mirror tasks-schema.sql quyết định 6): dòng CREATE SCHEMA
--    cần CREATE trên DATABASE — compose path chạy superuser init script nên
--    không bị ảnh hưởng; apply-as-role thì tách phần schema như tasks DDL ghi.
-- ----------------------------------------------------------------------------
