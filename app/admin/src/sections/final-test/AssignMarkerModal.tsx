// AssignMarkerModal — port 1:1 doltech ChangeAssignedTeacherModalContent
//   (libs/ui/src/lib/final-test/modal/ChangeAssignedTeacherModalContent.tsx):
//   'Chọn teacher mới' — chọn 1 teacher cho TỪNG skill mở của bài test (danh sách
//   teacher lọc theo skill từ GET /course-appsheet/:subClassKey/skills/teachers —
//   wakii: TEACHER_SKILL_CANDIDATES mock). Special logic LISTENING+SPEAKING gộp
//   1 row điều phối giữ nguyên. Footer Cancel / Xác nhận (disabled khi thiếu).
//   Hợp đồng: modal KHÔNG tự gọi API — onAssign(recordId, mapping) do page xử lý.
import { useEffect, useMemo, useState } from 'react';
import { Modal, message } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  TEACHER_SKILL_CANDIDATES,
  type TeacherSkillCandidate,
} from '../../data/final-test-teacher-statistic.js';
import type { FinalTestSkillName, UserFinalTestRow } from '../../data/final-test-shared.js';

const modalCss = `
.ft-assign-modal .ft-assign-skill { margin-bottom: 16px; }
.ft-assign-modal .ft-assign-skill-title { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.gray120}; margin-bottom: 8px; }
.ft-assign-teacher-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 8px; cursor: pointer; border: 1px solid transparent; }
.ft-assign-teacher-row:hover { background: ${colorsV2.neutral10}; }
.ft-assign-teacher-row.active { background: ${colorsV2.green10}; border-color: ${colorsV2.green100}; }
.ft-assign-teacher-row .ft-assign-teacher-name { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.ft-assign-teacher-row .ft-assign-teacher-email { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-assign-teacher-row .ft-assign-radio { width: 16px; height: 16px; border-radius: 50%; border: 2px solid ${colorsV2.gray60}; flex: none; }
.ft-assign-teacher-row.active .ft-assign-radio { border-color: ${colorsV2.green100}; background: ${colorsV2.green100}; box-shadow: inset 0 0 0 3px ${colorsV2.white100}; }
`;

/** Skill hiển thị trong modal — LISTENING + SPEAKING cùng có → gộp 1 nhóm
 * 'Speaking & Listening' (special logic doltech). */
export function resolveAssignSkillGroups(skillNames: FinalTestSkillName[]): {
  key: string;
  label: string;
  skills: FinalTestSkillName[];
}[] {
  const isListeningSpeaking = skillNames.includes('LISTENING') && skillNames.includes('SPEAKING');
  const groups: { key: string; label: string; skills: FinalTestSkillName[] }[] = [];
  for (const skill of skillNames) {
    if (isListeningSpeaking && (skill === 'LISTENING' || skill === 'SPEAKING')) {
      if (!groups.some((g) => g.key === 'LISTENING')) {
        groups.push({ key: 'LISTENING', label: 'Speaking & Listening', skills: ['LISTENING', 'SPEAKING'] });
      }
      continue;
    }
    groups.push({ key: skill, label: skill, skills: [skill] });
  }
  return groups;
}

function TeacherRow({
  candidate,
  active,
  onSelect,
}: {
  candidate: TeacherSkillCandidate;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <div
      role="radio"
      aria-checked={active}
      tabIndex={0}
      className={`ft-assign-teacher-row${active ? ' active' : ''}`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <span aria-hidden className="ft-assign-radio" />
      <span>
        <div className="ft-assign-teacher-name">{candidate.teacherInfo.name}</div>
        <div className="ft-assign-teacher-email">{candidate.teacherInfo.email}</div>
      </span>
      <span style={{ flex: 1 }} />
      <span className="ft-cell-meta">{candidate.skillNames.join(', ')}</span>
    </div>
  );
}

interface AssignMarkerModalProps {
  row: UserFinalTestRow | null;
  onClose: () => void;
  /** Chốt phân công — page cập nhật state (mock) + toast. */
  onAssign: (recordId: string, mapping: Record<string, FinalTestSkillName[]>) => void;
}

export function AssignMarkerModal({ row, onClose, onAssign }: AssignMarkerModalProps) {
  const skillGroups = useMemo(
    () => (row ? resolveAssignSkillGroups(row.skillNames) : []),
    [row],
  );
  const [selected, setSelected] = useState<Record<string, TeacherSkillCandidate>>({});

  // Đổi row → reset selection (mở modal mới).
  useEffect(() => {
    setSelected({});
  }, [row?.id]);

  const readyToAssign = row !== null && skillGroups.every((group) => selected[group.key] !== undefined);

  return (
    <>
      <style>{modalCss}</style>
      <Modal
        className="ft-assign-modal"
        open={row !== null}
        title="Chọn teacher mới"
        okText="Xác nhận"
        cancelText="Cancel"
        onCancel={onClose}
        onOk={() => {
          if (!row || !readyToAssign) {
            return;
          }
          const mapping: Record<string, FinalTestSkillName[]> = {};
          for (const group of skillGroups) {
            mapping[selected[group.key].teacherId] = [
              ...new Set([...(mapping[selected[group.key].teacherId] ?? []), ...group.skills]),
            ];
          }
          onAssign(row.id, mapping);
          message.success(`Đã gán teacher cho ${row.student.fullName}`);
        }}
      >
        {row && (
          <div role="radiogroup" aria-label="Chọn teacher theo skill">
            {skillGroups.map((group) => {
              const candidates = TEACHER_SKILL_CANDIDATES.filter((candidate) =>
                candidate.skillNames.some((s) => group.skills.includes(s)),
              );
              return (
                <div key={group.key} className="ft-assign-skill">
                  <div className="ft-assign-skill-title">{group.label}</div>
                  {candidates.map((candidate) => (
                    <TeacherRow
                      key={candidate.teacherId}
                      candidate={candidate}
                      active={selected[group.key]?.teacherId === candidate.teacherId}
                      onSelect={() =>
                        setSelected((prev) => ({ ...prev, [group.key]: candidate }))
                      }
                    />
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </>
  );
}
