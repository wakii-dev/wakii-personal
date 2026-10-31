// CalendarTab — port 1:1 doltech course-mgmt calendar (CD + PD không có trang này —
//   pages/center-director/course-management/calendar → CMCDCalendarMainContent):
//   NavbarAdminChildCDViewGV (filter Program + range) · HeaderDate (dải ngày, click
//   toggle hiện/ẩn slot) · CMCDCalendarTable (grid teacher × ngày; ngày chọn → 1 cột
//   per SCHEDULE_TIME slot, ngày không chọn → cell overlay gộp đếm số buổi —
//   CalendarItemOverlayDay) · ScheduleCell (event block course + time + room, màu theo
//   program) · SideHeaderGeneral (teacher + tổng buổi).
// View buổi → Drawer chi tiết (doltech mở new-tab route view-attendance — stand-in,
//   chưa có route đích; gap ghi ở báo cáo). KHÔNG thêm dependency mới.
import { useMemo, useState } from 'react';
import { Drawer, Descriptions, Select } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  CALENDAR_RANGE_TIME,
  CALENDAR_RANGE_TIME_OPTIONS,
  CALENDAR_TEACHER_SCHEDULES,
  SCHEDULE_TIME,
  formatHeaderDate,
  generateDateList,
  isExistingScheduleInDate,
  isExistingScheduleInTimeRange,
  scheduleCountInDate,
  schedulesForCell,
  type CalendarRangeTime,
  type CalendarSchedule,
} from '../../data/center-calendar.js';
import { UserCell, CD_SHARED_CSS } from './shared.js';

// ─── ScheduleCell — màu event theo program (tokens) ───────────────────────────

const PROGRAM_COLOR: Record<CalendarSchedule['program'], { bg: string; fg: string }> = {
  IELTS: { bg: colorsV2.blue10, fg: colorsV2.blue100 },
  TOEIC: { bg: colorsV2.yellow100, fg: colorsV2.black100 },
  'S/W': { bg: colorsV2.purple10, fg: colorsV2.purple100 },
};

export const CALENDAR_CSS = `
.cd-calendar { display: grid; gap: 16px; min-width: 0; }
.cd-calendar-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.cd-calendar-toolbar .cd-filter-select { width: 176px; }
.cd-calendar-scroll { overflow: auto; border: 1px solid ${colorsV2.gray20}; border-radius: 12px; background: ${colorsV2.white100}; max-height: 560px; }
.cd-calendar-table { border-collapse: separate; border-spacing: 0; width: 100%; min-width: max-content; }
.cd-calendar-table th, .cd-calendar-table td { border-bottom: 1px solid ${colorsV2.gray20}; border-right: 1px solid ${colorsV2.gray20}; padding: 0; text-align: left; vertical-align: top; }
.cd-calendar-table th { position: sticky; top: 0; background: ${colorsV2.neutral5}; z-index: 1; padding: 10px 12px; font-size: 12px; line-height: 16px; letter-spacing: 0.2px; text-transform: uppercase; color: ${colorsV2.gray120}; font-weight: 600; }
.cd-calendar-day-btn { border: none; background: none; cursor: pointer; padding: 0; font: inherit; color: inherit; display: inline-flex; align-items: center; gap: 6px; text-transform: none; font-size: 13px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.cd-calendar-day-btn[aria-pressed='true'] { color: ${colorsV2.primary100}; font-weight: 600; }
.cd-calendar-day-btn .cd-day-count { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.cd-calendar-teacher { padding: 12px; min-width: 172px; }
.cd-calendar-slot-time { display: block; padding: 6px 10px; font-size: 12px; line-height: 16px; color: ${colorsV2.gray120}; border-bottom: 1px dashed ${colorsV2.gray20}; }
.cd-calendar-cell { padding: 4px; min-width: 176px; min-height: 44px; }
.cd-calendar-overlay { padding: 10px 12px; display: flex; align-items: center; justify-content: center; min-height: 64px; }
.cd-event { display: grid; gap: 2px; border-radius: 8px; padding: 6px 8px; width: 100%; }
.cd-event-name { font-size: 13px; line-height: 18px; font-weight: 600; }
.cd-event-meta { font-size: 12px; line-height: 16px; opacity: 0.9; }
.cd-event-supply { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; line-height: 16px; font-weight: 600; color: ${colorsV2.primary100}; }
.cd-overlay-count { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.cd-overlay-count .cd-overlay-badge { width: 24px; height: 24px; border-radius: 50%; background: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
`;

function ScheduleEvent({
  schedule,
  onViewSchedule,
}: {
  schedule: CalendarSchedule;
  onViewSchedule: (schedule: CalendarSchedule) => void;
}) {
  const color = PROGRAM_COLOR[schedule.program];
  return (
    <button
      type="button"
      className="cd-event"
      style={{ background: color.bg, color: color.fg, border: 'none', cursor: 'pointer', textAlign: 'left' }}
      onClick={() => onViewSchedule(schedule)}
      aria-label={`Xem buổi ${schedule.courseName} ${schedule.startTime}-${schedule.endTime}`}
    >
      <span className="cd-event-name">{schedule.courseName}</span>
      <span className="cd-event-meta">
        {schedule.startTime}-{schedule.endTime} · Buổi {schedule.sessionNumber} · {schedule.room}
      </span>
      {schedule.supplyLesson && <span className="cd-event-supply">Dạy thay</span>}
    </button>
  );
}

export interface CalendarTabProps {
  onViewSchedule?: (schedule: CalendarSchedule) => void;
}

export function CalendarTab({ onViewSchedule }: CalendarTabProps) {
  // Doltech default range TODAY (selectedDate=[today]); mock lịch neo ngày 5..20 tháng
  // → khởi đầu THIS_MONTH để grid luôn có nội dung ở mọi ngày chạy (deviation ghi ở
  // header file — hành vi toggle/đổi range giữ nguyên).
  const [range, setRange] = useState<CalendarRangeTime>(CALENDAR_RANGE_TIME.THIS_MONTH);
  const [program, setProgram] = useState('');
  const [detail, setDetail] = useState<CalendarSchedule | null>(null);

  // Doltech default selectedDate=[today]; mock lịch neo ngày 5..20 → chọn mặc định
  // ngày đầu tiên CÓ lịch trong dải để grid có nội dung (deviation ghi comment).
  const dateList = useMemo(() => generateDateList(range), [range]);
  const filtered = useMemo(
    () =>
      program
        ? CALENDAR_TEACHER_SCHEDULES.filter((row) =>
            row.schedules.some((s) => s.program === program),
          )
        : CALENDAR_TEACHER_SCHEDULES,
    [program],
  );
  const defaultDay = useMemo(() => {
    const withSchedule = dateList.find((d) => isExistingScheduleInDate(filtered, d.getDate()));
    return withSchedule?.getDate() ?? dateList[0]?.getDate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, program]);
  const [selectedDays, setSelectedDays] = useState<number[]>([]);

  const days = useMemo(() => {
    const base = selectedDays.length > 0 ? selectedDays : defaultDay !== undefined ? [defaultDay] : [];
    return dateList.filter((d) => base.includes(d.getDate()));
  }, [selectedDays, defaultDay, dateList]);

  const toggleDay = (day: number) => {
    setSelectedDays((prev) => {
      if (prev.includes(day)) {
        const next = prev.filter((d) => d !== day);
        return next.length > 0 ? next : [day];
      }
      return [...prev, day];
    });
  };

  const handleView = (schedule: CalendarSchedule) => {
    setDetail(schedule);
    onViewSchedule?.(schedule);
  };

  return (
    <div className="cd-calendar" data-testid="cd-calendar">
      <div className="cd-calendar-toolbar">
        <Select
          ariaLabel="Chọn khoảng thời gian lịch"
          className="cd-filter-select"
          options={CALENDAR_RANGE_TIME_OPTIONS.map((o) => ({ label: o.value, value: o.key }))}
          value={range}
          onChange={(v) => {
            setRange(v as CalendarRangeTime);
            setSelectedDays([]);
          }}
        />
        <Select
          ariaLabel="Lọc chương trình"
          className="cd-filter-select"
          options={[
            { label: 'All program', value: '' },
            { label: 'IELTS', value: 'IELTS' },
            { label: 'TOEIC', value: 'TOEIC' },
            { label: 'S/W', value: 'S/W' },
          ]}
          value={program}
          onChange={(v) => {
            setProgram(String(v));
            setSelectedDays([]);
          }}
        />
      </div>
      <div className="cd-calendar-scroll">
        <table className="cd-calendar-table" aria-label="Lịch dạy theo giáo viên">
          <thead>
            <tr>
              <th scope="col" className="cd-calendar-teacher-header">Giáo viên</th>
              {dateList.map((date) => {
                const day = date.getDate();
                const selected = days.some((d) => d.getDate() === day);
                const count = filtered.reduce((acc, row) => acc + scheduleCountInDate(row, day), 0);
                return (
                  <th key={day} scope="col">
                    <button
                      type="button"
                      className="cd-calendar-day-btn"
                      aria-pressed={selected}
                      onClick={() => toggleDay(day)}
                    >
                      {formatHeaderDate(date)}
                      {count > 0 && <span className="cd-day-count">({count})</span>}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {SCHEDULE_TIME.map((slot, slotIndex) => (
              <tr key={`${slot.startTime}-${slot.endTime}`}>
                <td className="cd-calendar-teacher">
                  {slotIndex === 0 &&
                    filtered.map((row) => (
                      <div key={row.teacher.id} style={{ marginBottom: 12 }}>
                        <UserCell
                          name={row.teacher.name}
                          email={row.teacher.email}
                          meta={<span className="cd-cell-meta">{row.teacher.scheduleCount} buổi</span>}
                        />
                      </div>
                    ))}
                  <span className="cd-calendar-slot-time">
                    {slot.startTime} - {slot.endTime}
                  </span>
                </td>
                {dateList.map((date) => {
                  const day = date.getDate();
                  const selected = days.some((d) => d.getDate() === day);
                  if (!selected) {
                    if (slotIndex > 0) {
                      return null; // ngày không chọn — 1 cell overlay rowSpan toàn bảng
                    }
                    const hasSchedule = isExistingScheduleInDate(filtered, day);
                    const overlayCount = filtered.reduce(
                      (acc, row) => acc + scheduleCountInDate(row, day),
                      0,
                    );
                    return (
                      <td
                        key={`overlay-${day}`}
                        className="cd-calendar-overlay"
                        rowSpan={SCHEDULE_TIME.length}
                      >
                        {hasSchedule ? (
                          <span className="cd-overlay-count">
                            <span aria-hidden className="cd-overlay-badge">{overlayCount}</span>
                            buổi học
                          </span>
                        ) : (
                          <span className="cd-cell-meta">—</span>
                        )}
                      </td>
                    );
                  }
                  const visible = isExistingScheduleInTimeRange(
                    filtered,
                    day,
                    slot.startTime,
                    slot.endTime,
                  );
                  if (!visible) {
                    return <td key={`empty-${day}`} className="cd-calendar-cell" />;
                  }
                  return (
                    <td key={`cell-${day}`} className="cd-calendar-cell">
                      {filtered.map((row) =>
                        schedulesForCell(row, day, slot.startTime, slot.endTime).map((schedule) => (
                          <ScheduleEvent key={schedule.scheduleDataKey} schedule={schedule} onViewSchedule={handleView} />
                        )),
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Buổi ${detail.sessionNumber} — ${detail.courseName}` : ''}
        width={440}
      >
        {detail && (
          <Descriptions
            items={[
              { label: 'Course', children: `${detail.courseName} (${detail.courseKey}.${detail.subClassId})` },
              { label: 'Thời gian', children: `${detail.startTime} - ${detail.endTime}` },
              { label: 'Nơi học', children: detail.room },
              { label: 'Program', children: detail.program },
              { label: 'Dạy thay', children: detail.supplyLesson ? 'Có' : 'Không' },
            ]}
          />
        )}
      </Drawer>
    </div>
  );
}
