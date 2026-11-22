// CourseDetail — port 1:1 khung course detail doltech
//   (pages/center-director/course-management/courses/[subClassKey]/detail/* →
//   CenterDirectorCourseContainer + useCDManageCourseMenu):
// OverviewSectionHeader (Normal/Rolling course - Group · .subClassId · Tên · status dot)
// + 'Thông tin chung' (BlockCourseBasicInfo: Skill/Level/Group lớp/Link zoom/Nơi học/
// Thời gian học/Giờ học/Số học viên/Number of practices/assignments + Buổi học (n) +
// GV + CS OWNER) + TableExpectedStudent ('HỌC VIÊN' · 'COURSE LẺ' · 'Đã email' · 'STATUS').
//
// 17 sub-tabs khung theo menu CD (MENU_KEY): 5 tab lõi port đầy đủ — Course info,
// Buổi học, Attendance học viên, GV note HV trong khóa, Quản lý học viên; 12 tab còn
// lại DISABLED (không bấm được) + ghi gap từng tab. Doltech điều hướng menu sider
// trái (mỗi tab 1 route new-tab) — wakii gộp thành Tabs ngang trong 1 view (stand-in,
// chưa có route đích từng tab — gap báo cáo).
import { useState } from 'react';
import { Tabs } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  CENTER_COURSE_DETAILS,
  type CenterCourseDetail,
  type CourseDetailStudent,
} from '../../data/center-courses.js';
import { CD_SHARED_CSS, COURSE_STATUS_META, DotStatus, GapPage, UserCell } from './shared.js';

// ─── 17 sub-tab định nghĩa (id = MENU_KEY doltech) ────────────────────────────

export const COURSE_DETAIL_TABS = [
  { key: 'OVERVIEW', label: 'Course info', ported: true },
  { key: 'SYLLABUS_HOMEWORK', label: 'Syllabus homework', ported: false, gap: 'syllabus-hw (danh sách HW theo week)' },
  { key: 'SESSION', label: 'Buổi học', ported: true },
  { key: 'SYLLABUS_CODE', label: 'Syllabus code', ported: false, gap: 'syllabus-code (syllabus code đã dạy thực tế)' },
  { key: 'ATTENDANCE', label: 'Attendance học viên', ported: true },
  { key: 'STUDENT_RED_FLAG_SESSION', label: 'Red flag', ported: false, gap: 'student-red-flag (danh sách HV red flag trong khóa)' },
  { key: 'STUDENT_ABSENT_SESSION', label: 'Vắng, bù, bổ trợ', ported: false, gap: 'student-absent-session (xếp học bù/bổ trợ)' },
  { key: 'STUDENT_FEEDBACK', label: 'Feedback từ HV', ported: false, gap: 'student-feedback' },
  { key: 'COURSE_CHECK_LIST', label: 'Course checklist', ported: false, gap: 'course-checklist' },
  { key: 'NOTE_SUMMARIZE', label: 'Tất cả note thuộc HV', ported: false, gap: 'note-summarize' },
  { key: 'TEACHER_NOTE', label: 'GV note HV trong khóa', ported: true },
  { key: 'CS_NOTE', label: 'CS care HV/PH', ported: false, gap: 'cs-note' },
  { key: 'ASSIGNMENT', label: 'Assignments', ported: false, gap: 'assignment trong khóa (tái dùng AssignmentConsole khi wire)' },
  { key: 'FINAL_TEST', label: 'Final test', ported: false, gap: 'final-test trong khóa (tái dùng FinalTestWorkspace khi wire)' },
  { key: 'VOCAB', label: 'Vocabulary', ported: false, gap: 'vocabulary (vocab set theo syllabus)' },
  { key: 'EXERCISE', label: 'Exercises', ported: false, gap: 'exercise (bài tập practice)' },
  { key: 'STUDENT_MANAGEMENT', label: 'Quản lý học viên', ported: true },
] as const;

export type CourseDetailTabKey = (typeof COURSE_DETAIL_TABS)[number]['key'];

// ─── Tab 1 — Course info (AppSheetCourseOverview port) ────────────────────────

function OverviewTab({ detail }: { detail: CenterCourseDetail }) {
  const statusMeta = COURSE_STATUS_META[detail.status];
  return (
    <div className="cdd-overview">
      <div className="cdd-header">
        <span className="cd-cell-meta">
          {detail.classType === 'ROLLING' ? 'Rolling course' : 'Normal course'} - {detail.group}
          {detail.classType === 'ROLLING' && (
            <>
              <span aria-hidden className="cd-dot-sep" /> Course lẻ .{detail.subClassNumber}
            </>
          )}
        </span>
        <h2 className="cdd-title">{detail.correctCourseName}</h2>
        <DotStatus label={statusMeta.label} color={statusMeta.color} />
      </div>
      <section className="cdd-block" aria-label="Thông tin chung">
        <h3 className="cdd-block-title">Thông tin chung</h3>
        <div className="cdd-info-grid">
          {detail.classType === 'ROLLING' && <InfoItem label="Skill" value={detail.skillName} />}
          <InfoItem label="Level" value={detail.level} />
          <InfoItem label="Group lớp" value="N/A" />
          {detail.linkZoom && <InfoItem label="Link zoom" value={detail.room || 'Zoom'} />}
          <InfoItem label="Nơi học" value={`${detail.center} · ${detail.room}`} />
          <InfoItem label="Thời gian học" value={`${detail.startDate} → ${detail.endDate}`} />
          <InfoItem label="Giờ học" value={`${detail.startTime} - ${detail.endTime}`} />
          <InfoItem label="Số học viên" value={`${detail.studentCount} HV`} />
          {detail.practiceCount > 0 && (
            <InfoItem label="Number of practices" value={`${detail.practiceCount} practices`} />
          )}
          {detail.assignmentCount > 0 && (
            <InfoItem label="Number of assignments" value={`${detail.assignmentCount} assignments`} />
          )}
        </div>
        <div className="cdd-days">
          <h4 className="cdd-sub-title">Buổi học ({detail.daysOfWeek.length})</h4>
          <div className="cdd-day-list">
            {detail.daysOfWeek.map((day) => (
              <span key={day} className="cd-tag-status">{day}</span>
            ))}
          </div>
        </div>
        <div className="cdd-people">
          <div>
            <h4 className="cdd-sub-title">Giáo viên</h4>
            {detail.teachers.map((teacher) => (
              <UserCell
                key={teacher.email}
                name={teacher.name}
                email={teacher.email}
                meta={<span className="cd-cell-meta">{teacher.skills.join(', ')}</span>}
              />
            ))}
          </div>
          <div>
            <h4 className="cdd-sub-title">CS OWNER</h4>
            <UserCell name={detail.csInCharge.name} email={detail.csInCharge.email} />
          </div>
        </div>
      </section>
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="cdd-info-item">
      <span className="cd-cell-meta">{label}</span>
      <span className="cd-cell-medium">{value}</span>
    </div>
  );
}

// ─── Tab 2 — Buổi học (session listing) ───────────────────────────────────────

function SessionsTab({ detail }: { detail: CenterCourseDetail }) {
  return (
    <div className="cdd-list" aria-label="Buổi học trong khóa">
      {detail.sessions.map((session) => (
        <div key={session.sessionNumber} className="cdd-session-row">
          <span className="cd-cell-medium">Buổi {session.sessionNumber}</span>
          <span className="cd-cell-regular">
            {session.date} · {session.startTime} - {session.endTime} · {session.room}
          </span>
          <DotStatus
            label={session.status === 'DONE' ? 'Đã học' : 'Sắp học'}
            color={session.status === 'DONE' ? colorsV2.green100 : colorsV2.blue100}
          />
          <span className="cd-cell-meta">{session.attendanceCount} HV điểm danh</span>
        </div>
      ))}
    </div>
  );
}

// ─── Tab 3 — Attendance học viên ──────────────────────────────────────────────

function AttendanceTab({ detail }: { detail: CenterCourseDetail }) {
  return (
    <div className="cdd-list" aria-label="Attendance học viên">
      {detail.students.map((student) => {
        const attended = detail.sessions.filter((s) => s.status === 'DONE');
        const percent = attended.length > 0 ? Math.round((student.isSentEmail ? 1 : 0.8) * 100) : 0;
        return (
          <div key={student.registrationKey} className="cdd-session-row">
            <UserCell name={student.fullName} email={student.email} />
            <span className="cd-cell-meta">{attended.length}/{detail.sessions.length} buổi</span>
            <DotStatus
              label={`${percent}%`}
              color={percent >= 80 ? colorsV2.green100 : percent > 0 ? colorsV2.yellow100 : colorsV2.gray100}
            />
          </div>
        );
      })}
    </div>
  );
}

// ─── Tab 4 — GV note HV trong khóa ────────────────────────────────────────────

function TeacherNoteTab({ detail }: { detail: CenterCourseDetail }) {
  if (detail.teacherNotes.length === 0) {
    return <p className="cd-empty">Chưa có GV note trong khóa</p>;
  }
  return (
    <div className="cdd-list" aria-label="GV note HV trong khóa">
      {detail.teacherNotes.map((note) => (
        <div key={note.id} className="cdd-session-row">
          <UserCell name={note.studentName} />
          <span className="cd-cell-meta">
            Buổi {note.sessionNumber} · {note.date} · {note.type === 'ATTITUDE' ? 'Attitude' : 'Performance'}
          </span>
          <span className="cd-cell-regular">{note.note}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Tab 5 — Quản lý học viên (TableExpectedStudent port) ─────────────────────

function StudentListTab({
  detail,
  onViewStudent,
}: {
  detail: CenterCourseDetail;
  onViewStudent: (student: CourseDetailStudent) => void;
}) {
  return (
    <div className="cdd-list" aria-label="Quản lý học viên">
      {detail.students.map((student) => (
        <div key={student.registrationKey} className="cdd-session-row">
          <UserCell
            name={student.fullName}
            email={student.email}
            meta={<span className="cd-cell-meta">{student.hsObjectId}</span>}
          />
          <span className="cd-cell-meta">
            {detail.classType === 'ROLLING'
              ? student.subClassWithCourseStatus === 'STUDYING'
                ? 'Đang học'
                : 'Chờ học'
              : '-'}
          </span>
          <DotStatus
            label={student.isSentEmail ? 'Đã email' : 'Chưa email'}
            color={student.isSentEmail ? colorsV2.green100 : colorsV2.gray100}
          />
          <span
            className="cd-cell-medium"
            style={{ color: student.status === 'Bình thường' ? colorsV2.green100 : colorsV2.gray100 }}
          >
            {student.status}
          </span>
          <button
            type="button"
            className="cd-link-btn"
            onClick={() => onViewStudent(student)}
            aria-label={`View học viên ${student.fullName}`}
          >
            View
          </button>
        </div>
      ))}
    </div>
  );
}

// ─── Detail view (header + 17 tabs) ───────────────────────────────────────────

export const COURSE_DETAIL_CSS = `
.cdd { display: grid; gap: 16px; min-width: 0; }
.cdd-back { border: none; background: none; padding: 0; cursor: pointer; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.blue100}; display: inline-flex; align-items: center; gap: 4px; width: max-content; }
.cdd-back:hover { text-decoration: underline; }
.cdd-overview { display: grid; gap: 16px; }
.cdd-header { display: grid; gap: 4px; }
.cdd-title { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; color: ${colorsV2.gray180}; }
.cdd-block { border: 1px solid ${colorsV2.gray20}; border-radius: 8px; padding: 20px 24px; display: grid; gap: 16px; }
.cdd-block-title { margin: 0; font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.gray180}; }
.cdd-sub-title { margin: 0 0 8px; font-size: 16px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.cdd-info-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
.cdd-info-item { display: grid; gap: 2px; }
.cdd-days { display: grid; gap: 4px; }
.cdd-day-list { display: flex; flex-wrap: wrap; gap: 8px; }
.cdd-people { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, max-content)); gap: 24px; }
.cdd-people > div { display: grid; gap: 12px; align-content: start; }
.cdd-list { display: grid; gap: 0; }
.cdd-session-row { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding: 12px 4px; border-bottom: 1px solid ${colorsV2.gray20}; }
.cdd-session-row:last-child { border-bottom: none; }
`;

export interface CourseDetailProps {
  subClassKey: string;
  onBack: () => void;
}

export function CourseDetail({ subClassKey, onBack }: CourseDetailProps) {
  const [activeTab, setActiveTab] = useState<CourseDetailTabKey>('OVERVIEW');
  const [studentDetail, setStudentDetail] = useState<CourseDetailStudent | null>(null);
  const detail = CENTER_COURSE_DETAILS[subClassKey];

  if (!detail) {
    return (
      <GapPage
        title="Course detail"
        gap={`Không có mock course detail cho ${subClassKey} — bổ sung CENTER_COURSE_DETAILS.`}
      />
    );
  }

  return (
    <div className="cdd" data-testid="cd-course-detail">
      <style>{COURSE_DETAIL_CSS}</style>
      <button type="button" className="cdd-back" onClick={onBack}>
        ← Quay lại danh sách khóa học
      </button>
      <Tabs
        items={COURSE_DETAIL_TABS.map((tab) => ({
          key: tab.key,
          label: tab.label,
          disabled: !tab.ported,
          children:
            tab.key === 'OVERVIEW' ? (
              <OverviewTab detail={detail} />
            ) : tab.key === 'SESSION' ? (
              <SessionsTab detail={detail} />
            ) : tab.key === 'ATTENDANCE' ? (
              <AttendanceTab detail={detail} />
            ) : tab.key === 'TEACHER_NOTE' ? (
              <TeacherNoteTab detail={detail} />
            ) : tab.key === 'STUDENT_MANAGEMENT' ? (
              <StudentListTab detail={detail} onViewStudent={setStudentDetail} />
            ) : null,
        }))}
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as CourseDetailTabKey)}
      />
      {studentDetail && (
        <div className="cdd-block" role="dialog" aria-label={`Chi tiết học viên ${studentDetail.fullName}`}>
          <h3 className="cdd-block-title">{studentDetail.fullName}</h3>
          <div className="cdd-info-grid">
            <InfoItem label="Email" value={studentDetail.email} />
            <InfoItem label="Mã học viên" value={studentDetail.hsObjectId} />
            <InfoItem label="Trạng thái" value={studentDetail.status} />
            <InfoItem label="Đã email" value={studentDetail.isSentEmail ? 'Đã gửi' : 'Chưa gửi'} />
          </div>
          <button type="button" className="cdd-back" onClick={() => setStudentDetail(null)}>
            Đóng
          </button>
        </div>
      )}
    </div>
  );
}
